import { beforeEach, expect, it, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
vi.mock('../src/config/env', () => ({ ENV: { API_URL: 'https://warranty.test/api/v1' } }));
const mocks = vi.hoisted(() => ({ createCase: vi.fn(), updateCase: vi.fn(), uploadEvidenceFile: vi.fn(), addEvidence: vi.fn(), submitFromWorkshop: vi.fn(), getToken: vi.fn() }));
vi.mock('../src/api', () => ({ casesApi: mocks }));
vi.mock('../src/api/client', () => ({ apiClient: { getToken: mocks.getToken } }));
beforeEach(() => {
  vi.resetModules(); vi.resetAllMocks(); vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('sessionStorage', { getItem: () => JSON.stringify({ id: 'tech-1' }) });
  vi.stubGlobal('window', { dispatchEvent: vi.fn() }); mocks.getToken.mockReturnValue('test-token');
  mocks.updateCase.mockResolvedValue({}); mocks.createCase.mockResolvedValue({ id: 'server-case-1' }); mocks.uploadEvidenceFile.mockResolvedValue({}); mocks.submitFromWorkshop.mockResolvedValue({});
});
async function setup() {
  const storage = await import('../web/storage'); await storage.initializeStorage();
  const { offlineStorage } = await import('../src/services/offlineStorage');
  const { syncManager } = await import('../src/services/syncManager');
  const uri = await storage.saveMedia(new Blob(['image'], { type: 'image/jpeg' }));
  offlineStorage.queuePendingUpload({ id: 'local_case_1', technicianId: 'tech-1', roNumber: 'RO123', vin: 'TESTVIN', evidenceItems: [{ ruleKey: 'front_photo', fileUri: uri, mediaType: 'image' }] } as any);
  return { offlineStorage, syncManager, storage };
}
it('sends binary evidence before submitting and removes a successful queue entry', async () => {
  const { offlineStorage, syncManager } = await setup(); expect(await syncManager.syncPendingCases()).toEqual({ synced: 1, failed: 0 });
  expect(mocks.uploadEvidenceFile.mock.calls[0][1].get('file')).toBeInstanceOf(Blob);
  expect(mocks.uploadEvidenceFile.mock.invocationCallOrder[0]).toBeLessThan(mocks.submitFromWorkshop.mock.invocationCallOrder[0]);
  expect(offlineStorage.getPendingUploads()).toHaveLength(0);
});
it('retries an interrupted upload using the existing server case', async () => {
  const { offlineStorage, syncManager } = await setup(); mocks.uploadEvidenceFile.mockRejectedValueOnce(new Error('Disconnected'));
  mocks.createCase.mockResolvedValue({ id: 'CASE-RO123-1234' });
  expect(await syncManager.syncPendingCases()).toEqual({ synced: 0, failed: 1 });
  expect(offlineStorage.getPendingUploads()[0].id).toBe('CASE-RO123-1234');
  expect(await syncManager.syncPendingCases()).toEqual({ synced: 1, failed: 0 }); expect(mocks.createCase).toHaveBeenCalledTimes(1);
  expect(mocks.updateCase).toHaveBeenCalledTimes(1);
  expect(mocks.submitFromWorkshop.mock.calls[0][0]).toBe('CASE-RO123-1234');
});
it('keeps another technician’s queued case out of the current session', async () => {
  const { offlineStorage, syncManager } = await setup(); const other = { ...offlineStorage.getPendingUploads()[0], id: 'local_other', technicianId: 'tech-2' }; offlineStorage.queuePendingUpload(other);
  await syncManager.syncPendingCases(); expect(offlineStorage.getPendingUploads().map(item => item.id)).toEqual(['local_other']);
});
it('never submits queued work without a signed-in session', async () => {
  const { offlineStorage, syncManager } = await setup(); mocks.getToken.mockReturnValue(null);
  await syncManager.syncPendingCases(); expect(mocks.createCase).not.toHaveBeenCalled(); expect(offlineStorage.getPendingUploads()).toHaveLength(1);
});

it('preserves the MIME type and extension of an offline DTC report', async () => {
  const storage = await import('../web/storage');
  await storage.initializeStorage();
  const { evidenceForm } = await import('../web/replay');
  const fileUri = await storage.saveMedia(new Blob(['%PDF-1.7'], { type: 'application/pdf' }));
  const form = await evidenceForm({ ruleKey: 'diagnostic_evidence', mediaType: 'document', fileUri }, 'RO123');
  const report = form.get('file') as File;

  expect(form.get('ruleKey')).toBe('diagnostic_evidence');
  expect(report.name).toBe('RO123DiagnosticEvidence.pdf');
  expect(report.type).toBe('application/pdf');
  expect(await report.text()).toBe('%PDF-1.7');
});

it('keeps the same creation key and brand evidence fields after a lost create response', async () => {
  const { offlineStorage, syncManager } = await setup();
  const item = offlineStorage.getPendingUploads()[0];
  Object.assign(item, { idempotencyKey: 'evidence-draft-123', brandId: 'brand_chery', submissionType: 'PWA', concernType: 'BOTH', causalPartNumber: 'CHERY-123' });
  mocks.createCase.mockRejectedValueOnce(new Error('Server response lost'));
  expect(await syncManager.syncPendingCases()).toEqual({ synced: 0, failed: 1 });
  expect(offlineStorage.getPendingUploads()).toHaveLength(1);
  expect(await syncManager.syncPendingCases()).toEqual({ synced: 1, failed: 0 });
  for (const [dto] of mocks.createCase.mock.calls) {
    expect(dto).toMatchObject({ idempotencyKey: 'evidence-draft-123', brandId: 'brand_chery', submissionType: 'PWA', concernType: 'BOTH', causalPartNumber: 'CHERY-123' });
  }
});

it('persists edited evidence details before retrying a checkpointed server case', async () => {
  const { offlineStorage, syncManager } = await setup();
  const item = offlineStorage.getPendingUploads()[0];
  item.submission = { caseId: 'CASE-RO123-1234', apiUrl: 'https://warranty.test/api/v1' };
  item.id = item.submission.caseId;
  Object.assign(item, { brandId: 'brand_kia', submissionType: 'CLAIM', concernType: 'OPERATIONAL', causalPartNumber: 'KIA-456' });
  offlineStorage.removePendingUpload('local_case_1');
  offlineStorage.queuePendingUpload(item);
  expect(await syncManager.syncPendingCases()).toEqual({ synced: 1, failed: 0 });
  expect(mocks.createCase).not.toHaveBeenCalled();
  expect(mocks.updateCase).toHaveBeenCalledWith(item.id, expect.objectContaining({ submissionType: 'CLAIM', concernType: 'OPERATIONAL', causalPartNumber: 'KIA-456' }));
  expect(mocks.updateCase.mock.invocationCallOrder[0]).toBeLessThan(mocks.uploadEvidenceFile.mock.invocationCallOrder[0]);
});
