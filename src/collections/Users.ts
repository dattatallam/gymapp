import type { Access, CollectionConfig } from 'payload'

const ownAccount: Access = ({ req }) => req.user?.collection === 'users'
  ? { id: { equals: req.user.id } }
  : false

export const Users: CollectionConfig = {
  slug: 'users',
  admin: { hidden: true },
  // Remembered sign-ins last a year so people are not asked again until they sign out.
  auth: {
    tokenExpiration: 60 * 60 * 24 * 365,
    maxLoginAttempts: 5,
    lockTime: 10 * 60 * 1000,
    loginWithUsername: { allowEmailLogin: false, requireEmail: true, requireUsername: true },
  },
  access: {
    admin: () => false,
    create: ({ req }) => req.context?.appRegistration === true,
    read: ownAccount,
    update: () => false,
    delete: () => false,
  },
  fields: [
    { name: 'name', label: 'Display name', type: 'text', maxLength: 40 },
  ],
}
