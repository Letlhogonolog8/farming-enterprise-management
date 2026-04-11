export type AppRole = 'admin' | 'manager' | 'farm_manager' | 'veterinarian' | 'field_worker' | 'worker' | 'accountant' | 'viewer';

export function normalizeRole(role?: string | null): AppRole {
  const value = (role || '').toLowerCase().trim();
  if (value === 'admin' || value === 'administrator') return 'admin';
  if (value === 'manager' || value === 'farm_manager' || value === 'farm manager') return 'farm_manager';
  if (value === 'veterinarian' || value === 'vet') return 'veterinarian';
  if (value === 'worker' || value === 'field_worker' || value === 'field worker') return 'field_worker';
  if (value === 'accountant') return 'accountant';
  return 'viewer';
}

export function canAccessRoute(role: string | null | undefined, route: string) {
  const normalized = normalizeRole(role);
  const restrictedToManagers = ['/settings'];
  const restrictedToFinance = ['/finance'];

  if (restrictedToManagers.includes(route)) {
    return normalized === 'admin' || normalized === 'farm_manager';
  }

  if (restrictedToFinance.includes(route)) {
    return normalized === 'admin' || normalized === 'accountant' || normalized === 'farm_manager';
  }

  return true;
}

export function isAdminLike(role: string | null | undefined) {
  const normalized = normalizeRole(role);
  return normalized === 'admin' || normalized === 'farm_manager';
}
