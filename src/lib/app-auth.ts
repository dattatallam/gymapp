import 'server-only'
import { cookies } from 'next/headers'
import { getPayloadClient } from './payload'

const cookieName = 'app-session'
export function createAppAuth(collection: 'users') {
  return {
    async currentUser() {
      const token = (await cookies()).get(cookieName)?.value
      if (!token) return null
      const payload = await getPayloadClient()
      const { user } = await payload.auth({ headers: new Headers({ Authorization: `JWT ${token}` }) })
      return user?.collection === collection ? user : null
    },
    async login(email: string, password: string, secure: boolean, remember = true) {
      const payload = await getPayloadClient()
      const { token, exp, user } = await payload.login({ collection, data: { email, password }, overrideAccess: false })
      if (!token) throw Error('Missing auth token')
      // Without "Remember me" the cookie ends with the browser session.
      ;(await cookies()).set(cookieName, token, {
        httpOnly: true, secure, path: '/', sameSite: secure ? 'none' : 'lax', partitioned: secure,
        expires: remember && exp ? new Date(exp * 1000) : undefined,
      })
      return user
    },
    async logout(secure: boolean) {
      ;(await cookies()).set(cookieName, '', {
        httpOnly: true, secure, path: '/', sameSite: secure ? 'none' : 'lax', partitioned: secure, maxAge: 0,
      })
    },
  }
}
export const appAuth = createAppAuth('users')
