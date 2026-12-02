import type { EvidenceItem } from '../types';

export const getEvidenceFileUri = (evidence?: EvidenceItem) =>
  evidence?.fileUri || evidence?.storageUrl || evidence?.serverUrl;

export const allowsMultipleEvidencePhotos = (ruleKey: string) =>
  ruleKey === 'fault_closeup' || ruleKey === 'fault_location';

/**
 * True only when this evidence is already stored on the given server case.
 * Evidence reused from another case (for example a previous inspection of the
 * same VIN) carries isUploaded from that other case and must be sent again.
 * Items marked uploaded before uploadedCaseId existed are trusted only on a
 * case that already existed on the server (not one created from a local draft).
 */
export const isEvidenceOnCase = (evidence: EvidenceItem, caseId: string, caseExistedOnServer: boolean) =>
  Boolean(evidence.isUploaded) &&
  (evidence.uploadedCaseId ? evidence.uploadedCaseId === caseId : caseExistedOnServer);

/** Copy evidence captured for another case so the next submission uploads it again. */
export const reuseEvidenceForNewCase = (evidence: EvidenceItem): EvidenceItem => {
  const { uploadedCaseId: _uploadedCaseId, ...rest } = evidence;
  return { ...rest, isUploaded: false };
};

const evidenceFormats = {
  image: { mime: 'image/jpeg', ext: 'jpg' },
  video: { mime: 'video/mp4', ext: 'mp4' },
  document: { mime: 'application/pdf', ext: 'pdf' },
};

export const getEvidenceFormat = (mediaType: EvidenceItem['mediaType']) => mediaType === 'audio' ? evidenceFormats.image : evidenceFormats[mediaType];
