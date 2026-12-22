import { APIError, type CollectionConfig } from 'payload'
import { workoutInput } from '@/lib/workout-record'

export const Workouts: CollectionConfig = {
  slug: 'workouts',
  admin: { hidden: true },
  access: {
    create: ({ req }) => req.user?.collection === 'users',
    read: ({ req }) => req.user?.collection === 'users' ? { owner: { equals: req.user.id } } : false,
    update: () => false,
    delete: () => false,
  },
  hooks: {
    beforeValidate: [({ data, req }) => {
      const workout = workoutInput(data)
      if (!workout || req.user?.collection !== 'users') throw new APIError('Enter valid sets before logging a workout.', 400)
      return workout
    }],
    beforeChange: [({ data, req }) => ({ ...data, owner: req.user?.id })],
  },
  fields: [
    { name: 'owner', type: 'relationship', relationTo: 'users', index: true, access: { create: () => false, update: () => false } },
    { name: 'date', type: 'text', index: true, required: true, maxLength: 10 },
    { name: 'title', type: 'text', required: true, maxLength: 80 },
    { name: 'exercises', type: 'array', required: true, minRows: 1, maxRows: 60, fields: [
      { name: 'name', type: 'text', required: true, maxLength: 100 },
      { name: 'exerciseKey', type: 'text', required: true },
      { name: 'note', type: 'textarea', maxLength: 500 },
      { name: 'sets', type: 'array', required: true, minRows: 1, maxRows: 100, fields: [
        { name: 'kg', type: 'number', min: 0, max: 999 },
        { name: 'reps', type: 'text', required: true, maxLength: 9 },
      ] },
    ] },
  ],
}
