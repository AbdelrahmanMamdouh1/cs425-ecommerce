// BASE FILE — do not modify. SERVER components only.
import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { decodeToken, TOKEN_COOKIE } from './auth';
import type { SessionUser } from './types';

export async function getServerUser(): Promise<SessionUser | null> {
  return decodeToken((await cookies()).get(TOKEN_COOKIE)?.value);
}

/** Use at the top of a page that needs login: const user = await requireUser(); (admin: requireUser({ admin: true })) */
export async function requireUser(options: { admin?: boolean } = {}): Promise<SessionUser> {
  const user = await getServerUser();
  if (!user) redirect('/login');
  if (options.admin && user.role !== 'admin') redirect('/');
  return user;
}
