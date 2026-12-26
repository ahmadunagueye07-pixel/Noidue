// Petites aides partagées par les routes Noidue.
import 'server-only';
import { NextResponse } from 'next/server';
import type { ZodType } from 'zod';

export function apiError(
  code: string,
  status: number,
  headers?: Record<string, string>,
): NextResponse {
  return NextResponse.json({ error: code }, { status, ...(headers ? { headers } : {}) });
}

/** Parse a JSON body with a zod schema; `null` means 400 INVALID_INPUT. */
export async function readBody<T>(req: Request, schema: ZodType<T>): Promise<T | null> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return null;
  }
  const parsed = schema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}
