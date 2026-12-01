import { apiClient } from './client';
import { durableMutation, getLocalRecords, mergePendingRecords, resolveServerId } from '../../web/outbox';
import type { LoanAgreement, LoanAgreementKpis } from '../types/loanAgreement.types';
import { filterSiteRecords, sessionSiteUser } from '../services/siteAccess';
async function stored(id: string): Promise<any> {
  const resolved = await resolveServerId(id);
  const local = filterSiteRecords(await getLocalRecords('loans')).find(item => item.id === id || item.id === resolved);
  if (id.startsWith('local_loan_') && resolved === id && local) return local;
  try {
    const item = await apiClient.get<LoanAgreement>('/loan-agreements/' + resolved);
    if (!filterSiteRecords([item]).length) throw Object.assign(new Error('Loan record is outside your assigned sites.'), { statusCode: 403 });
    // Validate access online before restoring pending offline edits. Do not
    // replace queued handover changes with an older server copy.
    const merged = filterSiteRecords(await mergePendingRecords('loans', [item])).find(row => row.id === resolved || row.id === id);
    if (!merged) throw Object.assign(new Error('Loan record is not available.'), { statusCode: 404 });
    return merged;
  } catch (error: any) {
    if (error.statusCode || !local) throw error;
    return local;
  }
}
async function change(id: string, action: string, method: string, dto: any, patch: any): Promise<LoanAgreement> {
  const base = await stored(id);
  if (patch.siteId && !filterSiteRecords([patch]).length) throw new Error('Loan record is outside your assigned sites.');
  const optimistic = { ...base, ...patch, customer: { ...base.customer, ...patch.customer }, vehicle: { ...base.vehicle, ...patch.vehicle }, outbound: { ...base.outbound, ...patch.outbound } };
  return durableMutation({ method, endpoint: '/loan-agreements/' + id + action, body: dto, collection: 'loans', optimistic });
}
export const loanAgreementsApi = {
  getKpis: async (siteId?: string): Promise<LoanAgreementKpis> => apiClient.get('/loan-agreements/kpis' + (siteId && siteId !== 'all' ? '?siteId=' + encodeURIComponent(siteId) : '')),
  findAll: async (siteId?: string, status?: string): Promise<LoanAgreement[]> => {
    const params = new URLSearchParams();
    if (siteId && siteId !== 'all') params.set('siteId', siteId);
    if (status && status !== 'all') params.set('status', status);
    let data: LoanAgreement[];
    try { data = await apiClient.get('/loan-agreements?' + params); }
    catch (error: any) { if (error.statusCode) throw error; data = await getLocalRecords('loans'); }
    return filterSiteRecords(await mergePendingRecords('loans', Array.isArray(data) ? data : []), siteId)
      .filter(item => !status || status === 'all' || item.status === status);
  },
  findById: stored,
  issueAgreement: async (dto: any): Promise<LoanAgreement> => {
    if (!filterSiteRecords([dto]).length) throw new Error('Loan record is outside your assigned sites.');
    if (dto.reservationId) return apiClient.post<LoanAgreement>('/loan-agreements/issue', dto);
    const id = 'local_loan_' + crypto.randomUUID();
    const optimistic = { ...dto, id, agreementNumber: 'Pending sync', status: 'DRAFT', outbound: { ...dto.outbound, issuedByStaffId: sessionSiteUser()?.id, issuedByStaffName: sessionSiteUser()?.name }, loanStartDateTime: new Date().toISOString(), templateVersion: 'v2026.1', createdAt: new Date().toISOString() };
    return durableMutation({ method: 'POST', endpoint: '/loan-agreements/issue', body: dto, localId: id, collection: 'loans', optimistic });
  },
  signAgreement: (id: string, dto: any): Promise<LoanAgreement> => change(id, '/sign', 'POST', dto, { status: 'ACTIVE', signatures: { ...dto, borrowerSignedAt: new Date().toISOString() } }),
  returnAgreement: (id: string, dto: any): Promise<LoanAgreement> => change(id, '/return', 'POST', dto, { status: 'RETURNED', inbound: { ...dto, returnedAt: new Date().toISOString() } }),
  updateAgreement: (id: string, dto: any): Promise<LoanAgreement> => change(id, '', 'PATCH', dto, dto),
  deleteAgreement: async (id: string): Promise<{ success: boolean; message: string; syncPending?: boolean }> => {
    await stored(id);
    return durableMutation({ method: 'DELETE', endpoint: '/loan-agreements/' + id, collection: 'loans', deletedId: id, optimistic: { success: true, message: 'Deletion saved for synchronization.' } });
  },
};
