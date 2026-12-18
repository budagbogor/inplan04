import type { User } from '@supabase/supabase-js';

export type UserRole = 'super_admin' | 'admin' | 'user';

export const SUPER_ADMIN_EMAIL = 'budagbogor@gmail.com';

type RoleAwareUser = Pick<User, 'email' | 'app_metadata' | 'user_metadata'> | null | undefined;

function normalizeRoleValue(val: unknown): UserRole | null {
  if (typeof val !== 'string') return null;
  const norm = val.toLowerCase().trim();
  if (norm === 'super_admin' || norm === 'superadmin') return 'super_admin';
  if (norm === 'admin') return 'admin';
  if (norm === 'user') return 'user';
  return null;
}

export function getUserRole(user: RoleAwareUser): UserRole {
  const email = (user?.email ?? '').toLowerCase().trim();
  if (email === SUPER_ADMIN_EMAIL) {
    return 'super_admin';
  }

  const appRole = normalizeRoleValue(user?.app_metadata?.role);
  if (appRole === 'super_admin' || appRole === 'admin') {
    return appRole;
  }

  const metaRole = normalizeRoleValue(user?.user_metadata?.role);
  if (metaRole === 'super_admin' || metaRole === 'admin') {
    return metaRole;
  }

  return 'user';
}

export function isSuperAdmin(user: RoleAwareUser): boolean {
  return getUserRole(user) === 'super_admin';
}

export function isAdmin(user: RoleAwareUser): boolean {
  const role = getUserRole(user);
  return role === 'super_admin' || role === 'admin';
}

export function getRoleLabel(role: UserRole): string {
  if (role === 'super_admin') return 'Super Admin';
  if (role === 'admin') return 'Admin';
  return 'User';
}
