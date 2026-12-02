import type { EvidenceAiResult } from '../components/evidence/EvidenceAiPanel';
import { MediaType } from './brandPack.types';

export type CaseStatus =
  | 'Draft'
  | 'Uploading'
  | 'Awaiting Review'
  | 'Flagged'
  | 'Submitted'
  | 'Closed'
  | 'Withdrawn';

export type PowertrainType = 'EV' | 'Hybrid' | 'ICE';

export type RepairStage = 'Pre-repair only' | 'During repair' | 'Repair complete';

export interface QualityCheckResult {
  passed: boolean;
  blurDetected?: boolean;
  tooDark?: boolean;
  tooBright?: boolean;
  resolutionWidth?: number;
  resolutionHeight?: number;
  ocrMatch?: boolean;
  score?: number;
  reasons?: string[];
}

export interface EvidenceItem {
  aiAnalysisId?: string;
  aiAnalysis?: EvidenceAiResult;
  id?: string;
  ruleKey: string;
  ruleName?: string;
  name?: string;
  mediaType: MediaType;
  uploadedByRole?: string;
  uploadedByUserId?: string;
  mimeTypeVerified?: string;
  originalFileName?: string;
  oemFileName?: string;
  fileUri?: string;
  serverUrl?: string;
  storageUrl?: string;
  thumbnailUrl?: string;
  fileSize?: number;
  mimeType?: string;
  capturedAt?: string;
  uploadedAt?: string;
  serialNumber?: string;
  ocrExtractedText?: string;
  ocrConfidence?: number;
  durationSeconds?: number;
  qualityStatus?: 'PASSED' | 'WARNING' | 'FAILED';
  qualityCheck?: QualityCheckResult;
  isMandatory?: boolean;
  tier?: 1 | 2;
  pinnedVoiceNoteIds?: string[];
  notes?: string;
  technicianNote?: string;
  isUploaded?: boolean;
  /** Server case this item was uploaded to; isUploaded only counts for that case. */
  uploadedCaseId?: string;
  isVerifiedByClerk?: boolean;
}

export interface VoiceNote {
  id: string;
  audioUri?: string;
  serverAudioUrl?: string;
  originalAudioUrl?: string;
  durationSeconds: number;
  transcript: string;
  recordedAt: string;
  technicianId?: string;
  recordedBy?: string;
  pinnedToRuleKey?: string;
  pinnedToEvidenceKey?: string;
  isEdited?: boolean;
}

export interface FlagItem {
  id: string;
  ruleKey?: string;
  reasonCode:
    | 'MISSING_SHOT'
    | 'UNREADABLE_VIN'
    | 'WRONG_ANGLE'
    | 'NO_SERIAL'
    | 'NO_DTC'
    | 'VIDEO_TOO_SHORT'
    | 'OTHER';
  instruction: string;
  flaggedAt: string;
  flaggedBy?: string;
  isResolved?: boolean;
  resolvedAt?: string;
}

export interface ChecklistSummary {
  totalMandatory: number;
  completedMandatory: number;
  totalOptional: number;
  completedOptional: number;
  isReadyForSubmission: boolean;
}

export interface TechnicianNotesThreeCs {
  concern?: string;
  cause?: string;
  correction?: string;
}

export interface WarrantyCase {
  _id?: string;
  id: string;
  idempotencyKey?: string;
  submission?: { caseId: string; apiUrl: string };
  siteId: string;
  siteName?: string;
  brandId: string;
  brandName?: string;
  brandPackId?: string;
  brandPackVersion?: number;
  roNumber: string;
  claimNumber?: string;
  submissionType?: 'CLAIM' | 'PWA';
  concernType?: 'VISUAL' | 'OPERATIONAL' | 'BOTH';
  causalPartNumber?: string;
  vin: string;
  odometer: number | null;
  make: string;
  model: string;
  year: number | null;
  powertrain: PowertrainType;
  status: CaseStatus;
  technicianId: string;
  technicianName: string;
  concernTitle: string;
  faultCategory: string;
  partReplaced: boolean;
  oldPartSerial?: string;
  newPartSerial?: string;
  noiseFault: boolean;
  diagnosticsAvailable: boolean;
  repairStage: RepairStage;
  evidenceItems: EvidenceItem[];
  voiceNotes: VoiceNote[];
  flagHistory: FlagItem[];
  checklistSummary?: ChecklistSummary;
  clerkNotes?: string;
  technicianNotes?: TechnicianNotesThreeCs;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
}

export interface CreateWarrantyCaseDto {
  idempotencyKey?: string;
  siteId: string;
  siteName: string;
  brandId: string;
  brandName: string;
  brandPackId?: string;
  brandPackVersion?: number;
  roNumber: string;
  claimNumber?: string;
  submissionType?: 'CLAIM' | 'PWA';
  concernType?: 'VISUAL' | 'OPERATIONAL' | 'BOTH';
  causalPartNumber?: string;
  vin: string;
  odometer: number;
  make: string;
  model: string;
  year: number;
  powertrain: PowertrainType;
  concernTitle: string;
  faultCategory: string;
  partReplaced: boolean;
  oldPartSerial?: string;
  newPartSerial?: string;
  noiseFault: boolean;
  diagnosticsAvailable: boolean;
  repairStage: RepairStage;
  technicianId?: string;
  technicianName?: string;
  evidenceItems?: EvidenceItem[];
  voiceNotes?: VoiceNote[];
  technicianNotes?: TechnicianNotesThreeCs;
}

export interface InfoAgentVehicleMetadata {
  rego?: string;
  state?: string;
  colour?: string;
  bodyType?: string;
  vehicleType?: string;
  engineNumber?: string;
  compliancePlate?: string | null;
  registration?: { status: string; expiryDate: string | null };
  riskFlags?: { isStolen: boolean; isWrittenOff: boolean; stolenIncidents: Record<string, unknown>[]; writtenOffIncidents: Record<string, unknown>[] };
  warnings?: string[];
  source?: string;
}

export interface DecodeVinResponse extends InfoAgentVehicleMetadata {
  vin: string;
  make: string;
  model: string;
  year: number | null;
  powertrain?: PowertrainType;
  provider: string;
  isValidCheckDigit: boolean;
  requiresManualConfirm: boolean;
}

export type RegistrationState = 'ACT' | 'NSW' | 'NT' | 'QLD' | 'SA' | 'TAS' | 'VIC' | 'WA';

export interface DecodeRegoResponse extends Partial<DecodeVinResponse> {
  rego: string;
  state: RegistrationState;
  colour?: string;
  bodyType?: string;
}
