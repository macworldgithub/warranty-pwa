import type { Site, User } from '../types';
import { HOIST_WORKSHOPS } from '../types/hoist.types';

/**
 * Hoist workshop tabs. Hoist data follows the "Current rooftop" picker, so with a rooftop selected only
 * that rooftop's workshop(s) are offered (e.g. any Southland rooftop shows the shared Southland workshop).
 * Without a rooftop selected: every workshop for admins, the user's registered rooftops otherwise.
 */
export function workshopsForUser(user: User | null, activeSiteId?: string | null) {
  const assigned = assignedWarrantySiteIds(user);
  if (activeSiteId && activeSiteId !== 'all' && (user?.role === 'ADMIN' || assigned.includes(activeSiteId))) {
    return HOIST_WORKSHOPS.filter(workshop => workshop.siteIds.includes(activeSiteId));
  }
  if (user?.role === 'ADMIN') return HOIST_WORKSHOPS;
  return HOIST_WORKSHOPS.filter(workshop => workshop.siteIds.some(siteId => assigned.includes(siteId)));
}

export function assignedWarrantySiteIds(user: User | null): string[] {
  const assigned = user?.authorizedSiteIds?.filter(Boolean) ?? [];
  return Array.isArray(user?.authorizedSiteIds) ? assigned : user?.defaultSiteId ? [user.defaultSiteId] : [];
}

export function availableWarrantySites(sites: Site[], user: User | null): Site[] {
  const assigned = assignedWarrantySiteIds(user);
  const networkView = user?.role === 'ADMIN';
  return sites.filter(site => site.isActive !== false && (networkView || assigned.includes(site.id)));
}

export function preferredWarrantySite(sites: Site[], activeSiteId: string, defaultSiteId?: string): Site | undefined {
  return sites.find(site => site.id === activeSiteId)
    ?? sites.find(site => site.id === defaultSiteId)
    ?? (sites.length === 1 ? sites[0] : undefined);
}
