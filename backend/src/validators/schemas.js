import { z } from 'zod';

const email = z
  .string({ error: 'Enter your email address' })
  .trim()
  .toLowerCase()
  .max(254, 'Email address is too long')
  .pipe(z.email('Enter a valid email address'));

const fullName = z
  .string({ error: 'Enter your full name' })
  .trim()
  .min(2, 'Enter your full name')
  .max(100, 'Name must be 100 characters or fewer')
  .regex(/^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u, 'Name can contain letters, spaces, hyphens, apostrophes and periods');

export const newPassword = z
  .string({ error: 'Enter a password' })
  .min(10, 'Use at least 10 characters')
  // bcrypt ignores everything after 72 bytes, so longer input would be silently weakened.
  .refine((v) => Buffer.byteLength(v) <= 72, 'Use 72 characters or fewer')
  .regex(/[a-z]/, 'Add a lowercase letter')
  .regex(/[A-Z]/, 'Add an uppercase letter')
  .regex(/\d/, 'Add a number')
  .regex(/[^A-Za-z0-9]/, 'Add a symbol');

const existingPassword = z.string({ error: 'Enter your password' }).min(1, 'Enter your password').max(200);
const totpCode = z.string({ error: 'Enter the 6-digit code' }).trim().regex(/^\d{6}$/, 'Enter the 6-digit code');
const backupCode = z
  .string({ error: 'Enter a backup code' })
  .trim()
  .max(20)
  .regex(/^[A-Za-z0-9]{4}[- ]?[A-Za-z0-9]{4}[- ]?[A-Za-z0-9]{4}$/, 'Enter a backup code like ABCD-EFGH-JKMN');

const confirmed = (shape, field) =>
  z.object(shape).refine((v) => v[field] === v.confirmPassword, {
    path: ['confirmPassword'], message: 'Passwords do not match',
  });
const confirmPassword = z.string({ error: 'Confirm your password' });

const codeEntry = z.discriminatedUnion('method', [
  z.object({ method: z.literal('totp'), code: totpCode }),
  z.object({ method: z.literal('backup_code'), code: backupCode }),
]);

export const registerSchema = confirmed({ fullName, email, password: newPassword, confirmPassword }, 'password').refine(
  (v) => {
    const name = v.email.split('@')[0];
    return name.length < 4 || !v.password.toLowerCase().includes(name);
  },
  { path: ['password'], message: 'Do not include your email address in the password' },
);
export const loginSchema = z.object({ email, password: existingPassword });
export const verifySchema = codeEntry;
export const forgotSchema = z.object({ email });
export const resetSchema = confirmed(
  { token: z.string().regex(/^[\w-]{43}$/, 'This reset link is not valid'), password: newPassword, confirmPassword },
  'password',
);
export const passwordOnlySchema = z.object({ password: existingPassword });
export const enableSchema = z.object({ code: totpCode });
export const disableSchema = z.intersection(z.object({ password: existingPassword }), codeEntry);
export const regenerateSchema = z.object({ password: existingPassword, code: totpCode });
export const profileSchema = z.object({ fullName });
export const changePasswordSchema = confirmed(
  { currentPassword: existingPassword, newPassword, confirmPassword },
  'newPassword',
).refine((v) => v.currentPassword !== v.newPassword, {
  path: ['newPassword'], message: 'Choose a password you are not using now',
});
export const historyQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  result: z.enum(['all', 'success', 'failure']).default('all'),
});
