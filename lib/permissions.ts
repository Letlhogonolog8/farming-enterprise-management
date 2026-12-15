export type AppRole =
  | 'admin'
  | 'manager'
  | 'farm_manager'
  | 'veterinarian'
  | 'field_worker'
  | 'worker'
  | 'accountant'
  | 'extension_officer'
  | 'viewer';

export function normalizeRole(role?: string | null): AppRole {
  const value = (role || '').toLowerCase().trim();
  if (value === 'admin' || value === 'administrator') return 'admin';
  if (value === 'manager' || value === 'farm_manager' || value === 'farm manager') return 'farm_manager';
  if (value === 'veterinarian' || value === 'vet') return 'veterinarian';
  if (value === 'worker' || value === 'field_worker' || value === 'field worker') return 'field_worker';
  if (value === 'accountant') return 'accountant';
  if (value === 'extension officer' || value === 'extension_officer' || value === 'extension-officer') return 'extension_officer';
  return 'viewer';
}

// Extension officers are external experts: they see escalated crop reports, not farm records.
const extensionOfficerRoutes = ['/expert-cases', '/profile'];

export function canAccessRoute(role: string | null | undefined, route: string) {
  const normalized = normalizeRole(role);
  const restrictedToManagers = ['/settings'];
  const restrictedToFinance = ['/finance'];

  if (normalized === 'extension_officer') {
    return extensionOfficerRoutes.includes(route);
  }

  if (route === '/expert-cases') {
    return false;
  }

  if (restrictedToManagers.includes(route)) {
    return normalized === 'admin' || normalized === 'farm_manager';
  }

  if (restrictedToFinance.includes(route)) {
    return normalized === 'admin' || normalized === 'accountant' || normalized === 'farm_manager';
  }

  return true;
}

/** Income, expenses and transactions. supabase_finance_access.sql enforces the same rule in the database. */
export function canSeeFinance(role: string | null | undefined) {
  return canAccessRoute(role, '/finance');
}

export function homeRouteForRole(role: string | null | undefined) {
  return normalizeRole(role) === 'extension_officer' ? '/expert-cases' : '/';
}

export function isAdminLike(role: string | null | undefined) {
  const normalized = normalizeRole(role);
  return normalized === 'admin' || normalized === 'farm_manager';
}
