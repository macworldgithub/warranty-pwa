import type { Site, User } from '../types';
import { HOIST_WORKSHOPS } from '../types/hoist.types';

/** Hoist workshops for the rooftops a user is registered to; admins get every workshop. */
export function workshopsForUser(user: User | null) {
  if (user?.role === 'ADMIN') return HOIST_WORKSHOPS;
  const assigned = assignedWarrantySiteIds(user);
  return HOIST_WORKSHOPS.filter(workshop => workshop.siteIds.some(siteId => assigned.includes(siteId)));
}

export function assignedWarrantySiteIds(user: User | null): string[] {
  const assigned = user?.authorizedSiteIds?.filter(Boolean) ?? [];
  return assigned.length ? assigned : user?.defaultSiteId ? [user.defaultSiteId] : [];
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
