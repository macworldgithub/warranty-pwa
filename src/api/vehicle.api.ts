import { apiClient } from './client';
import { DecodeRegoResponse, DecodeVinResponse, RegistrationState } from '../types';

export const vehicleApi = {
  decodeVin: async (vin: string): Promise<DecodeVinResponse> => {
    return apiClient.post<DecodeVinResponse>('/vehicle/decode-vin', { vin });
  },
  decodeRego: async (rego: string, state: RegistrationState, signal?: AbortSignal): Promise<DecodeRegoResponse> => {
    return apiClient.request<DecodeRegoResponse>('/vehicle/decode-rego', { method: 'POST', body: JSON.stringify({ rego: rego.replace(/[ -]/g, '').toUpperCase(), state }), signal, timeoutMs: 12000 });
  },
};
