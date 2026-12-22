import { z } from 'zod';

export const petIdSchema = z.string().cuid();
export const petFormSchema = z.object({
  name: z.string().trim().min(1, 'Enter a pet name.').max(100),
  ownerName: z.string().trim().min(1, 'Enter the owner’s name.').max(100),
  imageUrl: z
    .string()
    .trim()
    .refine(
      (value) => !value || (/^https?:\/\//i.test(value) && z.string().url().safeParse(value).success),
      'Enter a full image link beginning with https:// or http://.'
    ),
  age: z.coerce
    .number({ invalid_type_error: 'Enter an age in years.' })
    .min(0.01, 'Enter an age above zero.')
    .max(99999)
    .transform((age) => Math.round(age * 100) / 100),
  notes: z.string().trim().min(1, 'Add a care note.').max(1000),
});

export type TPetForm = z.infer<typeof petFormSchema>;

export const authSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(100),
  password: z.string().min(1, 'Enter a password.').max(100),
});

export type TAuth = z.infer<typeof authSchema>;

export const signupSchema = authSchema.extend({
  name: z.string().trim().min(1, 'Name is required').max(100, 'Name must be 100 characters or fewer'),
});

// Type inference for sign-up schema
export type TSignup = z.infer<typeof signupSchema>;
