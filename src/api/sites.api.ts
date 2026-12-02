import { apiClient } from './client';
import { Site } from '../types';
import { sessionSiteUser } from '../services/siteAccess';
import { assignedWarrantySiteIds } from '../services/warrantyRooftops';

export const sitesApi = {
  getSites: async (): Promise<Site[]> => {
    const sites = await apiClient.get<Site[]>('/sites');
    const user = sessionSiteUser();
    const assigned = new Set(assignedWarrantySiteIds(user));
    return user?.role === 'ADMIN' ? sites : sites.filter(site => assigned.has(site.id));
  },

  getSiteById: async (id: string): Promise<Site> => {
    return apiClient.get<Site>(`/sites/${id}`);
  },

  getSiteAuthorizedBrands: async (id: string): Promise<{ authorizedBrandIds: string[] }> => {
    return apiClient.get<{ authorizedBrandIds: string[] }>(`/sites/${id}/brands`);
  },
};
