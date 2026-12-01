import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  VEHICLE_INSPECTION_PHOTO_CATEGORIES,
  VEHICLE_PHOTO_CATEGORIES,
  missingVehicleInspectionPhotos,
} from '../src/services/vehiclePhotos';
import { GWM_EVIDENCE_RULES, brandPacksService } from '../src/services/brandPacks.service';

describe('GWM Dandenong & Vehicle Inspection Platform PWA requirements', () => {
  it('orders the 7 Vehicle Inspection Platform photos accurately', () => {
    expect(VEHICLE_INSPECTION_PHOTO_CATEGORIES.map((c) => c.name)).toEqual([
      'FRONT',
      'LEFT SIDE, INCLUDING WHEELS',
      'REAR',
      'RIGHT SIDE, INCLUDING WHEELS',
      'BACK SEAT',
      'FRONT SEAT',
      'ODOMETER, CLUSTER & WARNING LIGHTS',
    ]);
    const partial = VEHICLE_INSPECTION_PHOTO_CATEGORIES
      .filter((c) => c.ruleKey !== 'back_seat_photo' && c.ruleKey !== 'front_seat_photo')
      .map((c) => ({ ruleKey: c.ruleKey, mediaType: 'image', storageUrl: `/uploads/${c.ruleKey}.jpg` }));
    expect(missingVehicleInspectionPhotos(partial, true).map((c) => c.name)).toEqual([
      'BACK SEAT',
      'FRONT SEAT',
    ]);
  });

  it('orders the 8 GWM Warranty Claim photos with Modifications optional', () => {
    expect(VEHICLE_PHOTO_CATEGORIES.map((c) => ({ name: c.name, isMandatory: c.isMandatory }))).toEqual([
      { name: 'FRONT', isMandatory: true },
      { name: 'ENGINE', isMandatory: true },
      { name: 'LEFT SIDE', isMandatory: true },
      { name: 'REAR', isMandatory: true },
      { name: 'RIGHT SIDE', isMandatory: true },
      { name: 'VIN PLATE', isMandatory: true },
      { name: 'ODOMETER & CLUSTER', isMandatory: true },
      { name: 'MODIFICATIONS', isMandatory: false },
    ]);
    expect(GWM_EVIDENCE_RULES.slice(0, 8).map((r) => ({ name: r.name, isMandatory: r.isMandatory }))).toEqual([
      { name: 'Front', isMandatory: true },
      { name: 'Engine', isMandatory: true },
      { name: 'Left Side', isMandatory: true },
      { name: 'Rear', isMandatory: true },
      { name: 'Right Side', isMandatory: true },
      { name: 'VIN Plate', isMandatory: true },
      { name: 'Odometer & Cluster', isMandatory: true },
      { name: 'Modifications', isMandatory: false },
    ]);
  });

  it('evaluates GWM Brand Pack with all 10 consolidated fault categories', () => {
    const categories = [
      'Engine / Performance',
      'Leaks / Fluids / Exhaust',
      'Transmission / Driveline / 4WD',
      'Brakes',
      'Steering / Suspension / Wheels & Tyres',
      'Body / Exterior / Interior',
      'Electrical / Battery / Charging',
      'A/C / Heating / Ventilation',
      'Safety / Security / Lighting',
      'Accessories / Controls / Other',
    ];
    for (const faultCategory of categories) {
      const evaluated = brandPacksService.evaluateRules({
        brandId: 'brand_gwm',
        faultCategory: faultCategory as any,
        partReplaced: false,
        noiseFault: false,
        diagnosticsAvailable: true,
        repairStage: 'During repair',
      });
      expect(evaluated.brandPackId).toBe('brandpack_gwm_v1');
      expect(evaluated.resolvedRules.slice(0, 8).map((r) => r.ruleKey)).toEqual([
        'front_vehicle_photo',
        'engine_bay_photo',
        'passenger_side_photo',
        'rear_vehicle_photo',
        'driver_side_photo',
        'vin_photo',
        'odometer_photo',
        'modifications_photo',
      ]);
    }
  });

  it('defaults registration state to VIC in both RegoVinLookup and QuickVehicleInspectionScreen', () => {
    const regoSource = readFileSync(new URL('../src/components/evidence/RegoVinLookup.tsx', import.meta.url), 'utf8');
    const inspectionSource = readFileSync(new URL('../src/screens/inspection/QuickVehicleInspectionScreen.tsx', import.meta.url), 'utf8');
    expect(regoSource).toContain("useState<RegistrationState | ''>('VIC')");
    expect(inspectionSource).toContain('>("VIC")');
  });
});
