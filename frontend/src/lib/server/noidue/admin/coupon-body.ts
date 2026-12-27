// Ce qu'on accepte pour un coupon, à la création comme à la modification.
import { z } from 'zod';
import { MAX_PERCENT, MIN_PERCENT } from '@/lib/admin/coupon-rules';

export const couponTerms = {
  percent: z.number().int().min(MIN_PERCENT).max(MAX_PERCENT),
  plan: z.enum(['MONTHLY', 'YEARLY', 'BOTH']),
  months: z.union([z.literal(1), z.literal(3)]),
  /** From today. */
  days: z.number().int().min(1).max(366),
  /** null = as many as wanted. */
  maxUses: z.number().int().min(1).max(100_000).nullable(),
};
