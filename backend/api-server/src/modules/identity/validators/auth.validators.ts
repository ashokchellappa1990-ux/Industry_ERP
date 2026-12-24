import { z } from 'zod';

export const loginSchema = z.object({
  email: z
    .string({ required_error: 'Email is required' })
    .trim()
    .min(1, 'Email is required')
    .email('A valid email address is required'),
  password: z
    .string({ required_error: 'Password is required' })
    .min(1, 'Password is required'),
  rememberMe: z.boolean().optional().default(false),
});

export type LoginRequestBody = z.infer<typeof loginSchema>;

export const strongPasswordSchema = z
  .string({ required_error: 'Password is required' })
  .min(10, 'Password must be at least 10 characters long')
  .max(128, 'Password must be at most 128 characters long')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[0-9]/, 'Password must include at least one number')
  .regex(/[^A-Za-z0-9]/, 'Password must include at least one special character');

export const usernameSchema = z
  .string({ required_error: 'Username is required' })
  .trim()
  .min(3, 'Username must be at least 3 characters long')
  .max(50, 'Username must be at most 50 characters long')
  .regex(/^[a-zA-Z0-9._-]+$/, 'Username may only contain letters, numbers, dots, underscores and hyphens');

export const registerSchema = z
  .object({
    username: usernameSchema,
    fullName: z
      .string({ required_error: 'Full name is required' })
      .trim()
      .min(1, 'Full name is required')
      .max(150, 'Full name must be at most 150 characters long'),
    email: z
      .string({ required_error: 'Email is required' })
      .trim()
      .min(1, 'Email is required')
      .max(255, 'Email must be at most 255 characters long')
      .email('A valid email address is required'),
    mobileNumber: z
      .string({ required_error: 'Mobile number is required' })
      .trim()
      .regex(/^\+?[1-9]\d{7,14}$/, 'A valid mobile number is required, e.g. +14155551234'),
    password: strongPasswordSchema,
    confirmPassword: z.string({ required_error: 'Please confirm your password' }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export type RegisterRequestBody = z.infer<typeof registerSchema>;

export const usernameAvailabilityQuerySchema = z.object({
  username: usernameSchema,
});

export type UsernameAvailabilityQuery = z.infer<typeof usernameAvailabilityQuerySchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string({ required_error: 'Current password is required' }).min(1, 'Current password is required'),
    newPassword: strongPasswordSchema,
    confirmNewPassword: z.string({ required_error: 'Please confirm your new password' }),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    message: 'Passwords do not match',
    path: ['confirmNewPassword'],
  });

export type ChangePasswordRequestBody = z.infer<typeof changePasswordSchema>;
