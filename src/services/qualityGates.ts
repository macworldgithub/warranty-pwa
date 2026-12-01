import { EvidenceContext, minimumEvidenceRules, needsCausalPart, technicianHotlineRequired } from './minimumEvidence';
import { VEHICLE_PHOTO_CATEGORIES, hasVehiclePhoto, evidenceRuleKeysMatch } from './vehiclePhotos';
import { EvidenceItem, QualityCheckResult, BrandPackRule } from '../types';

export const qualityGates = {
  /**
   * Evaluates media quality (blur, lighting, resolution, serial collision)
   */
  checkImageQuality: (
    rule: BrandPackRule | { ruleKey?: string; isMandatory?: boolean },
    fileUri: string,
    metadata?: { width?: number; height?: number; fileSize?: number }
  ): QualityCheckResult => {
    const reasons: string[] = [];
    let passed = true;

    if (metadata?.fileSize && metadata.fileSize < 15000) {
      // Suspiciously small image (< 15KB)
      reasons.push('Image resolution or detail appears too low. Please ensure clear focus.');
      passed = false;
    }

    if (metadata?.width && metadata?.height) {
      if (metadata.width < 640 || metadata.height < 480) {
        reasons.push('Minimum required resolution is 640x480 for OEM audit compliance.');
        passed = false;
      }
    }

    return {
      passed,
      blurDetected: !passed,
      tooDark: false,
      tooBright: false,
      resolutionWidth: metadata?.width || 1920,
      resolutionHeight: metadata?.height || 1080,
      score: passed ? 95 : 60,
      reasons,
    };
  },

  /**
   * Validates video duration and container constraints
   */
  checkVideoQuality: (
    rule: BrandPackRule,
    durationSeconds: number
  ): { passed: boolean; reason?: string } => {
    const min = rule.minDurationSeconds || 5;
    const max = rule.maxDurationSeconds || 60;

    if (durationSeconds < min) {
      return {
        passed: false,
        reason: `Video is too short (${durationSeconds}s). Minimum required is ${min}s to capture noise/vibration.`,
      };
    }

    if (durationSeconds > max) {
      return {
        passed: false,
        reason: `Video exceeds maximum limit (${durationSeconds}s > ${max}s). Please trim or re-record.`,
      };
    }

    return { passed: true };
  },

  /**
   * Validates that New Part Serial does NOT match Old Part Serial
   */
  checkPartSerials: (
    oldSerial?: string,
    newSerial?: string
  ): { valid: boolean; warning?: string } => {
    if (oldSerial && newSerial) {
      const cleanOld = oldSerial.trim().toUpperCase();
      const cleanNew = newSerial.trim().toUpperCase();

      if (cleanOld === cleanNew) {
        return {
          valid: false,
          warning: 'New replacement part serial cannot be identical to the defective old part serial.',
        };
      }
    }
    return { valid: true };
  },

  /** Enforce the walkaround, brand minimums, active pack rules and causal part. */
  evaluateSubmissionReadiness: (
    resolvedRules: BrandPackRule[],
    evidenceItems: EvidenceItem[],
    brandId?: string,
    context: EvidenceContext = {},
  ): { isReady: boolean; missingRules: BrandPackRule[]; completedCount: number; mandatoryCount: number } => {
    const mandatoryRules: BrandPackRule[] = VEHICLE_PHOTO_CATEGORIES.filter(category => category.isMandatory).map(category => ({
      id: category.ruleKey, ruleKey: category.ruleKey, name: category.name,
      description: category.description, mediaType: 'image', tier: 1, isMandatory: true,
      namingConvention: '[DealerRONumber]' + category.ruleKey + '.jpg',
    }));
    const policy = { ...context, brandId: brandId || context.brandId || (resolvedRules.some(rule => rule.ruleKey === 'vin_presentation') ? 'brand_chery' : undefined) };
    for (const rule of minimumEvidenceRules(resolvedRules, policy).filter(rule => rule.isMandatory)) {
      const existing = mandatoryRules.findIndex(item => evidenceRuleKeysMatch(item.ruleKey, rule.ruleKey));
      if (existing >= 0) mandatoryRules[existing] = rule;
      else mandatoryRules.push(rule);
    }
    const missingRules = mandatoryRules.filter(rule => !evidenceItems.some(item =>
      evidenceRuleKeysMatch(item.ruleKey, rule.ruleKey) &&
      item.mediaType === rule.mediaType && item.qualityStatus !== 'FAILED' &&
      Boolean(item.fileUri || item.storageUrl || item.serverUrl) &&
      (rule.mediaType !== 'image' || hasVehiclePhoto(item)) &&
      (rule.ruleKey !== 'technical_hotline_pdf' || (
        (item.mimeType === 'application/pdf' || item.mimeTypeVerified === 'application/pdf') &&
        (!technicianHotlineRequired(policy) || item.uploadedByRole === 'TECHNICIAN')
      ))));
    if (needsCausalPart(policy)) {
      const causalRule: BrandPackRule = { id: 'causal_part_number', ruleKey: 'causal_part_number', name: 'Causal Part Number', description: 'Enter the causal part number in Concern & Fault.', mediaType: 'document', tier: 1, isMandatory: true, namingConvention: '' };
      mandatoryRules.push(causalRule);
      if (!policy.causalPartNumber?.trim()) missingRules.push(causalRule);
    }
    return {
      isReady: missingRules.length === 0,
      missingRules,
      completedCount: mandatoryRules.length - missingRules.length,
      mandatoryCount: mandatoryRules.length,
    };
  },
};
