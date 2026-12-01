import type { User } from '../types';
import { assignedWarrantySiteIds } from './warrantyRooftops';

export function sessionSiteUser(): User | null {
  try { return JSON.parse(sessionStorage.getItem('booran-user') || 'null'); }
  catch { return null; }
}

export function filterSiteRecords<T extends { siteId?: string; siteIds?: string[] }>(records: T[], siteId?: string): T[] {
  const user = sessionSiteUser();
  const assigned = assignedWarrantySiteIds(user);
  // A record shared by several sites (e.g. a Southland hoist) belongs to each of them.
  const sitesOf = (record: T) => [record.siteId, ...(record.siteIds || [])].filter((id): id is string => !!id);
  return records.filter(record => (user?.role === 'ADMIN' || sitesOf(record).some(id => assigned.includes(id))) &&
    (!siteId || siteId === 'all' || sitesOf(record).includes(siteId)));
}

// Cache entries from an earlier permission set must not be reused after a grant
// or revocation. The server remains the authority for every online operation.
export function sitePermissionKey(): string {
  const user = sessionSiteUser();
  return `${user?.role || ''}:${assignedWarrantySiteIds(user).sort().join(',')}`;
}
