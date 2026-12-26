// Test helper for Noidue routes: replaces requireAuth so that a request
// carrying `Authorization: Bearer <userId>` is authenticated as <userId>.
// Import BEFORE the route under test (vi.mock is hoisted at module level).
import { vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

vi.mock('@/lib/server/middleware', async () => {
  const actual =
    await vi.importActual<typeof import('@/lib/server/middleware')>('@/lib/server/middleware');
  return {
    ...actual,
    requireAuth: vi.fn(async (header?: string | null) => {
      if (!header?.startsWith('Bearer ')) {
        return NextResponse.json({ error: 'Missing token' }, { status: 401 });
      }
      const sub = header.slice('Bearer '.length);
      return { user: { sub, email: `${sub}@noidue.test` } };
    }),
  };
});

export function asUser(
  userId: string | null,
  method: string,
  path: string,
  body?: unknown,
): NextRequest {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-csrf-token': 'mobile',
  };
  if (userId) headers.authorization = `Bearer ${userId}`;
  return new NextRequest(`https://test${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
