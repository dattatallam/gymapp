import { Hono } from "npm:hono";
import { cors } from "npm:hono/cors";
import { logger } from "npm:hono/logger";
import { createClient } from "npm:@supabase/supabase-js@2";
import * as kv from "./kv_store.tsx";
const app = new Hono();

// Enable logger
app.use('*', logger(console.log));

// Enable CORS for all routes and methods
app.use(
  "/*",
  cors({
    origin: "*",
    allowHeaders: ["Content-Type", "Authorization", "apikey", "x-client-info"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    exposeHeaders: ["Content-Length"],
    maxAge: 600,
  }),
);

// Health check endpoint
app.get("/make-server-4fee075c/health", (c) => {
  return c.json({ status: "ok" });
});

// Username accounts: usernames live in stillroom_profiles and are resolved to the
// account email here with the service role, so emails never reach the browser.
const prefix = "/make-server-4fee075c";
const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const clientOptions = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = () => createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, clientOptions);
const anon = () => createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, clientOptions);
const USERNAME = /^[a-z0-9_.]{3,30}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const badLogin = "Could not log in. Check your username and password.";

type Body = Record<string, unknown>;
async function readBody(c: { req: { json: () => Promise<unknown> } }): Promise<Body | null> {
  try {
    const value = await c.req.json();
    return value && typeof value === "object" && !Array.isArray(value) ? value as Body : null;
  } catch {
    return null;
  }
}
const validPassword = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0 && value.length >= 8 && value.length <= 128;
const missingTable = (code?: string) => code === "PGRST205" || code === "42P01";
const tokens = (session: { access_token: string; refresh_token: string } | null) =>
  session ? { access_token: session.access_token, refresh_token: session.refresh_token } : null;

app.post(`${prefix}/signup`, async (c) => {
  const body = await readBody(c);
  if (!body) return c.json({ error: "Invalid sign-up request." }, 400);
  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!USERNAME.test(username)) {
    return c.json({ error: "Use 3–30 letters, numbers, dots, or underscores for your username." }, 400);
  }
  if (email.length > 254 || !EMAIL.test(email)) return c.json({ error: "Enter a valid email address." }, 400);
  if (!validPassword(body.password)) return c.json({ error: "Enter a password of 8–128 characters." }, 400);

  const db = admin();
  const taken = await db.from("stillroom_profiles").select("user_id").eq("username", username).maybeSingle();
  if (missingTable(taken.error?.code)) return c.json({ error: "Run the Stillroom SQL setup in Supabase first." }, 503);
  if (taken.error) return c.json({ error: "Could not check that username. Try again." }, 500);
  if (taken.data) return c.json({ error: "That username is taken. Choose another." }, 409);

  const { data, error } = await anon().auth.signUp({
    email,
    password: body.password,
    options: { data: { display_name: username, username } },
  });
  if (error?.status === 429) return c.json({ error: "Too many sign-up attempts. Wait a while, then try again." }, 429);
  if (error?.code === "user_already_exists" || (data.user && !data.user.identities?.length)) {
    return c.json({ error: "An account with this email already exists. Log in instead." }, 409);
  }
  if (error?.code === "weak_password") return c.json({ error: "Choose a stronger password." }, 400);
  if (error || !data.user) {
    return c.json({ error: error?.message || "Could not create your account." }, error?.status && error.status < 500 ? 400 : 502);
  }

  const profile = await db.from("stillroom_profiles").insert({ user_id: data.user.id, username });
  if (profile.error) {
    const existing = await db.from("stillroom_profiles").select("username").eq("user_id", data.user.id).maybeSingle();
    if (existing.data) return c.json({ error: "An account with this email already exists. Log in instead." }, 409);
    // Only roll back an account this request just created, never an older one.
    const isNew = Date.now() - new Date(data.user.created_at).getTime() < 60_000 && !data.user.email_confirmed_at;
    if (isNew) await db.auth.admin.deleteUser(data.user.id);
    return profile.error.code === "23505"
      ? c.json({ error: "That username is taken. Choose another." }, 409)
      : c.json({ error: "Could not save your username. Try again." }, 500);
  }
  return c.json({ ok: true, session: tokens(data.session) });
});

app.post(`${prefix}/login`, async (c) => {
  const body = await readBody(c);
  const id = typeof body?.username === "string" ? body.username.trim().toLowerCase() : "";
  if (!body || !id || id.length > 254 || !validPassword(body.password)) {
    return c.json({ error: "Enter your username and password." }, 400);
  }
  let email = id;
  if (!id.includes("@")) {
    if (!USERNAME.test(id)) return c.json({ error: badLogin }, 401);
    const db = admin();
    const profile = await db.from("stillroom_profiles").select("user_id").eq("username", id).maybeSingle();
    if (missingTable(profile.error?.code)) return c.json({ error: "Run the Stillroom SQL setup in Supabase first." }, 503);
    if (profile.error) return c.json({ error: "Could not log in right now. Try again." }, 500);
    if (!profile.data) return c.json({ error: badLogin }, 401);
    const account = await db.auth.admin.getUserById(profile.data.user_id);
    if (account.error || !account.data.user?.email) return c.json({ error: badLogin }, 401);
    email = account.data.user.email;
  }
  const { data, error } = await anon().auth.signInWithPassword({ email, password: body.password });
  if (error?.code === "email_not_confirmed") return c.json({ error: "Confirm your email first, then log in." }, 403);
  if (error?.status === 429) return c.json({ error: "Too many attempts. Try again later." }, 429);
  if (error || !data.session) return c.json({ error: badLogin }, 401);
  return c.json({ ok: true, session: tokens(data.session) });
});

Deno.serve(app.fetch);
