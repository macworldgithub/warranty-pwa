import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ get: vi.fn(), records: [] as any[] }));
vi.mock('../src/api/client', () => ({ apiClient: { get: mocks.get } }));
vi.mock('../web/outbox', () => ({
  getSyncSession: async () => ({ userId: 'staff', apiUrl: 'https://backend.test' }),
  getOutboxJobs: async () => [],
  getLocalRecords: async () => mocks.records,
  mergePendingRecords: async (_collection: string, records: any[]) => records,
}));
import { hoistApi } from '../src/api/hoist.api';
import { filterSiteRecords, sitePermissionKey } from '../src/services/siteAccess';
import { availableWarrantySites, workshopsForUser } from '../src/services/warrantyRooftops';

let user: any;
const hoist = (siteId: string) => ({ id: siteId, siteId, name: 'Hoist', facility: 'southland', facilityName: 'Workshop', hoistNumber: 1, status: 'OPERATIONAL' });
beforeEach(() => {
  user = { id: 'staff', role: 'TECHNICIAN', authorizedSiteIds: ['a'], defaultSiteId: 'old' };
  vi.stubGlobal('sessionStorage', { getItem: () => JSON.stringify(user) });
  mocks.get.mockReset(); mocks.records = [hoist('a'), hoist('b')];
});
it.each(['TECHNICIAN', 'CLERK', 'SERVICE_ADVISOR', 'SERVICE_MANAGER'])('%s sees assigned sites only, including cached hoists', async role => {
  user.role = role;
  expect(filterSiteRecords(mocks.records).map(x => x.siteId)).toEqual(['a']);
  mocks.get.mockRejectedValue(new TypeError('offline'));
  expect((await hoistApi.getHoists()).map(x => x.siteId)).toEqual(['a']);
  expect((await hoistApi.getInspections()).map(x => x.siteId)).toEqual(['a']);
});
it('preserves admin access and supports explicit site selection', async () => {
  user.role = 'ADMIN';
  expect(filterSiteRecords(mocks.records)).toHaveLength(2);
  expect(filterSiteRecords(mocks.records, 'b').map(x => x.siteId)).toEqual(['b']);
  mocks.get.mockResolvedValue(mocks.records);
  expect((await hoistApi.getHoists(undefined, 'b')).map(x => x.siteId)).toEqual(['b']);
});
it('removes revoked sites from cached results and changes the cache permission key', async () => {
  user.authorizedSiteIds = ['a', 'b'];
  const before = sitePermissionKey();
  mocks.get.mockRejectedValue(new TypeError('offline'));
  expect(await hoistApi.getHoists()).toHaveLength(2);
  user.authorizedSiteIds = ['b'];
  expect(sitePermissionKey()).not.toBe(before);
  expect((await hoistApi.getHoists()).map(x => x.siteId)).toEqual(['b']);
  await expect(hoistApi.getHoistById('a')).rejects.toThrow('not found');
});
it.each([401, 403])('never restores cached hoists or inspection history after an HTTP %s', async statusCode => {
  mocks.get.mockRejectedValue(Object.assign(new Error('Denied'), { statusCode }));
  await expect(hoistApi.getHoists()).rejects.toMatchObject({ statusCode });
  await expect(hoistApi.getSummary()).rejects.toMatchObject({ statusCode });
  await expect(hoistApi.getInspections()).rejects.toMatchObject({ statusCode });
  await expect(hoistApi.getHoistById('a')).rejects.toMatchObject({ statusCode });
});
it('does not grant service managers a network-wide site picker', () => {
  user.role = 'SERVICE_MANAGER';
  expect(availableWarrantySites([{ id: 'a' }, { id: 'b' }] as any, user).map(x => x.id)).toEqual(['a']);
});
it('shows a shared workshop hoist to every sharing site, online or offline', async () => {
  const shared = { ...hoist('b'), id: 'shared', siteIds: ['b', 'a'], facility: 'cranbourne_multi', hoistNumber: 12 };
  mocks.records = [hoist('a'), hoist('b'), shared];
  expect(filterSiteRecords(mocks.records).map(x => x.id)).toEqual(['a', 'shared']);
  expect(filterSiteRecords(mocks.records, 'a').map(x => x.id)).toEqual(['a', 'shared']);
  mocks.get.mockRejectedValue(new TypeError('offline'));
  // Bays past 11 are no longer dropped.
  expect((await hoistApi.getHoists()).map(x => x.id)).toEqual(['shared', 'a']);
});
it('offers hoist workshop tabs only for the rooftops a user is registered to', () => {
  const ids = (u: any) => workshopsForUser(u).map(w => w.id);
  expect(ids({ role: 'TECHNICIAN', authorizedSiteIds: ['site_southland_kia'] })).toEqual(['southland']);
  expect(ids({ role: 'CLERK', authorizedSiteIds: ['site_cranbourne_mg', 'site_dandenong_nissan'] })).toEqual(['cranbourne_multi', 'dandenong_nissan']);
  expect(ids({ role: 'TECHNICIAN', defaultSiteId: 'site_dandenong_gwm' })).toEqual(['dandenong_gwm']);
  expect(ids({ role: 'TECHNICIAN', authorizedSiteIds: [], defaultSiteId: 'site_dandenong_gwm' })).toEqual([]);
  expect(ids({ role: 'TECHNICIAN', authorizedSiteIds: [] })).toEqual([]);
  expect(ids({ role: 'ADMIN', authorizedSiteIds: [] })).toHaveLength(8);
});
it('limits hoist workshop tabs to the rooftop chosen in the picker', () => {
  const clerk: any = { role: 'CLERK', authorizedSiteIds: ['site_dandenong_gwm', 'site_southland_kia'] };
  const ids = (siteId?: string, u: any = clerk) => workshopsForUser(u, siteId).map(w => w.id);
  expect(ids('site_dandenong_gwm')).toEqual(['dandenong_gwm']);
  expect(ids('site_southland_kia')).toEqual(['southland']);
  expect(ids('all')).toEqual(['southland', 'dandenong_gwm']);
  // An unassigned rooftop never widens access.
  expect(ids('site_cranbourne_mg')).toEqual(['southland', 'dandenong_gwm']);
  expect(ids('site_cranbourne_mg', { role: 'ADMIN', authorizedSiteIds: [] })).toEqual(['cranbourne_multi']);
});
it('fails closed when signed out or assigned to no sites', () => {
  user = null; expect(filterSiteRecords(mocks.records)).toEqual([]);
  user = { role: 'TECHNICIAN', authorizedSiteIds: [] }; expect(filterSiteRecords(mocks.records)).toEqual([]);
});
