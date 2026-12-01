import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ get: vi.fn(), mutate: vi.fn(), cache: vi.fn(), records: [] as any[], pending: [] as any[] }));
vi.mock('../src/api/client', () => ({ apiClient: { get: mocks.get } }));
vi.mock('../web/outbox', () => ({
  getLocalRecords: async () => mocks.records,
  resolveServerId: async (id: string) => id,
  mergePendingRecords: async (_collection: string, records: any[]) => [...new Map([...records, ...mocks.pending].map(row => [row.id, row])).values()],
  durableMutation: mocks.mutate, cacheRecords: mocks.cache,
}));
import { loanAgreementsApi } from '../src/api/loanAgreements.api';
let user: any;
const loan = (siteId: string) => ({ id: siteId, siteId, status: 'DRAFT', customer: {}, vehicle: {}, outbound: { issuedByStaffId: 'another-staff-member' } });
beforeEach(() => {
  user = { id: 'staff', role: 'TECHNICIAN', authorizedSiteIds: ['a'], defaultSiteId: 'old' };
  vi.stubGlobal('sessionStorage', { getItem: () => JSON.stringify(user) });
  mocks.get.mockReset(); mocks.mutate.mockReset(); mocks.cache.mockReset();
  mocks.records = [loan('a'), loan('b')]; mocks.pending = [];
});
it.each(['TECHNICIAN', 'CLERK'])('%s sees assigned-site loans from all staff, including offline and queued records', async role => {
  user.role = role;
  mocks.get.mockRejectedValue(new TypeError('offline'));
  mocks.pending = [loan('c')];
  expect((await loanAgreementsApi.findAll()).map(r => r.siteId)).toEqual(['a']);
  expect((await loanAgreementsApi.findById('a')).id).toBe('a');
  await expect(loanAgreementsApi.findById('b')).rejects.toThrow('offline');
});
it('preserves admin-wide access and applies requested site filters', async () => {
  user.role = 'ADMIN'; mocks.get.mockResolvedValue(mocks.records);
  expect(await loanAgreementsApi.findAll()).toHaveLength(2);
  expect((await loanAgreementsApi.findAll('b')).map(r => r.siteId)).toEqual(['b']);
});
it.each([401, 403, 404])('does not restore a cached loan after HTTP %s', async statusCode => {
  mocks.get.mockRejectedValue(Object.assign(new Error('Denied'), { statusCode }));
  await expect(loanAgreementsApi.findById('a')).rejects.toMatchObject({ statusCode });
  await expect(loanAgreementsApi.findAll()).rejects.toMatchObject({ statusCode });
});
it('removes revoked sites from offline lists and rejects an online detail outside current assignments', async () => {
  user.authorizedSiteIds = ['b'];
  mocks.get.mockResolvedValue(mocks.records);
  expect((await loanAgreementsApi.findAll()).map(r => r.siteId)).toEqual(['b']);
  mocks.get.mockResolvedValue(loan('a'));
  await expect(loanAgreementsApi.findById('a')).rejects.toMatchObject({ statusCode: 403 });
});
it('preserves queued loan edits after the server confirms access to a detail', async () => {
  mocks.get.mockResolvedValue(loan('a'));
  mocks.pending = [{ ...loan('a'), customer: { name: 'Offline edit' }, syncPending: true }];
  expect(await loanAgreementsApi.findById('a')).toMatchObject({ customer: { name: 'Offline edit' }, syncPending: true });
  mocks.pending = [{ ...loan('a'), siteId: 'b' }];
  await expect(loanAgreementsApi.findById('a')).rejects.toMatchObject({ statusCode: 404 });
});
it('does not queue create, edit or delete operations for an unauthorized site', async () => {
  mocks.get.mockRejectedValue(Object.assign(new Error('Denied'), { statusCode: 403 }));
  await expect(loanAgreementsApi.issueAgreement(loan('b'))).rejects.toThrow('outside');
  await expect(loanAgreementsApi.deleteAgreement('b')).rejects.toMatchObject({ statusCode: 403 });
  mocks.get.mockResolvedValue(loan('a'));
  await expect(loanAgreementsApi.updateAgreement('a', { siteId: 'b' })).rejects.toThrow('outside');
  expect(mocks.mutate).not.toHaveBeenCalled();
});
