import { AuthenticationError, LockedAuth, ValidationError } from 'payload'
import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'

export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin || request.headers.get('sec-fetch-site') !== 'same-origin') {
    return Response.json({ error: 'Open the app directly and try again.' }, { status: 403 })
  }
  const secure = origin.startsWith('https://')
  const body: unknown = await request.json().catch(() => null)
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return Response.json({ error: 'Invalid account request.' }, { status: 400 })
  }
  const { action, email, password, username: submittedUsername, remember } = body as Record<string, unknown>
  let accountCreated = false
  try {
    if (action === 'logout') {
      await appAuth.logout(secure)
      return Response.json({ ok: true })
    }
    if ((action !== 'signup' && action !== 'login') ||
      typeof password !== 'string' || !password.trim() || password.length < 8 || password.length > 128) {
      return Response.json({ error: 'Enter a password of 8–128 characters.' }, { status: 400 })
    }
    const name = typeof submittedUsername === 'string' ? submittedUsername.trim() : ''
    if (!name || name.length > 40) {
      return Response.json({ error: 'Enter a username of up to 40 characters.' }, { status: 400 })
    }
    const username = name.toLowerCase()
    if (action === 'signup') {
      const address = typeof email === 'string' ? email.trim().toLowerCase() : ''
      if (address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
        return Response.json({ error: 'Enter a valid email address.' }, { status: 400 })
      }
      const payload = await getPayloadClient()
      await payload.create({
        collection: 'users', data: { email: address, password, username, name }, overrideAccess: false,
        context: { appRegistration: true },
      })
      accountCreated = true
    }
    const user = await appAuth.login(username, password, secure, remember !== false)
    return Response.json({ ok: true, account: { name: user.name ?? username, email: user.email } })
  } catch (error) {
    if (accountCreated) {
      return Response.json({ error: 'Your account was created, but automatic sign-in failed. Try logging in.' }, { status: 503 })
    }
    if (action === 'signup' && error instanceof ValidationError) {
      return Response.json({ error: 'Could not create your account. Check your details, or log in if you already have an account.' }, { status: 400 })
    }
    if (action === 'login' && (error instanceof AuthenticationError || error instanceof LockedAuth)) {
      return Response.json({ error: 'Could not log in. Check your username and password, or try again later.' }, { status: 401 })
    }
    return Response.json({ error: 'Account services are temporarily unavailable. Please try again later.' }, { status: 503 })
  }
}
