import type { User } from '../types';
import { assignedWarrantySiteIds } from './warrantyRooftops';

export function sessionSiteUser(): User | null {
  try { return JSON.parse(sessionStorage.getItem('booran-user') || 'null'); }
  catch { return null; }
}

export function filterSiteRecords<T extends { siteId?: string }>(records: T[], siteId?: string): T[] {
  const user = sessionSiteUser();
  const assigned = assignedWarrantySiteIds(user);
  return records.filter(record => (user?.role === 'ADMIN' || (!!record.siteId && assigned.includes(record.siteId))) &&
    (!siteId || siteId === 'all' || record.siteId === siteId));
}

// Cache entries from an earlier permission set must not be reused after a grant
// or revocation. The server remains the authority for every online operation.
export function sitePermissionKey(): string {
  const user = sessionSiteUser();
  return `${user?.role || ''}:${assignedWarrantySiteIds(user).sort().join(',')}`;
}
