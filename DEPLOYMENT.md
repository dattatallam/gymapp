# Stillroom on Vercel

Import the repository in Vercel with the project root set to `./`. Keep the Next.js preset and automatic install and output settings. The repository pins Node 24 and pnpm 10.34.3. The build command in `vercel.json` runs `pnpm run build:vercel`.

For a local check, run `pnpm install --frozen-lockfile` followed by `pnpm run build:vercel`. In PowerShell, preview with `$env:VERCEL='1'; pnpm exec next start` in a separate terminal. On macOS or Linux use `VERCEL=1 pnpm exec next start`.

The public app lives at `/`. Vercel builds only the `*.vercel.tsx` route entries under `src/app/(frontend)`. Add a matching entry for each future public route. The normal Figma build keeps its managed Payload admin and API. Lotus uses a Next.js Server Action, so keep the Next.js runtime enabled.

The browser uses the existing Supabase public configuration in `utils/supabase/info.tsx`. Confirm the intended project has the `make-server-4fee075c` function for username sign-in and the `stillroom_workouts` table with its row-level security policies. Vercel does not deploy the Supabase function or apply migrations. No service-role key or Figma backend secrets are needed on Vercel.

After deployment, open the preview, check sign-in with a test account, load workout history and ask Lotus for a routine. Set `NEXT_PUBLIC_SITE_URL` to the full HTTPS production origin if using a custom domain, then redeploy. It defaults to the Vercel deployment URL.
