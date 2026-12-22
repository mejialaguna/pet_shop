import { z } from 'zod';

import type { Guest, PetEssentials } from '@/interfaces/Pet';

import { petFormSchema, petIdSchema } from './validations';

// Visits and changes loaded for each pet at first. The rest load on request.
export const recentHistory = 30;

const target = { id: petIdSchema, revision: z.number().int().nonnegative() };
export const changeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('create'), data: petFormSchema }),
  z.object({ kind: z.literal('edit'), ...target, data: petFormSchema }),
  z.object({ kind: z.literal('checkin'), ...target }),
  z.object({ kind: z.literal('checkout'), ...target }),
]);
export type Change = z.infer<typeof changeSchema>;
export const labels = {
  name: 'Name',
  ownerName: 'Owner',
  age: 'Age',
  notes: 'Care notes',
  imageUrl: 'Photo URL',
};
export const fields = Object.keys(labels) as (keyof PetEssentials)[];
export const isHere = (pet: Guest) => pet.visits.some((v) => !v.checkedOutAt);
export const changedFields = (pet: PetEssentials, data: PetEssentials) =>
  fields.filter((k) => pet[k] !== data[k]);
export const petData = ({ name, ownerName, age, notes, imageUrl }: PetEssentials) => ({
  name,
  ownerName,
  age,
  notes,
  imageUrl,
});
