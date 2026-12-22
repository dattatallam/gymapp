import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'

export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin || request.headers.get('sec-fetch-site') !== 'same-origin') {
    return Response.json({ error: 'Open the app directly and try again.' }, { status: 403 })
  }
  const secure = origin.startsWith('https://')
  try {
    const { action, email, password, name, remember } = await request.json()
    if (action === 'logout') {
      await appAuth.logout(secure)
      return Response.json({ ok: true })
    }
    if ((action !== 'signup' && action !== 'login') ||
      typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof password !== 'string' || password.length < 8 || password.length > 128) {
      return Response.json({ error: 'Enter a valid email and a password of 8–128 characters.' }, { status: 400 })
    }
    const username = typeof name === 'string' ? name.trim() : ''
    if (action === 'signup' && (!username || username.length > 40)) {
      return Response.json({ error: 'Enter a username of up to 40 characters.' }, { status: 400 })
    }
    const address = email.toLowerCase()
    if (action === 'signup') {
      const payload = await getPayloadClient()
      await payload.create({
        collection: 'users', data: { email: address, password, name: username }, overrideAccess: false,
        context: { appRegistration: true },
      })
    }
    const user = await appAuth.login(address, password, secure, remember !== false)
    return Response.json({ ok: true, account: { name: user?.name ?? '', email: address } })
  } catch {
    return Response.json({ error: 'Could not sign in. Check your details, or sign in if you already have an account.' }, { status: 400 })
  }
}
