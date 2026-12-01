export type HoistStatus = 'OPERATIONAL' | 'FAULT_IDENTIFIED' | 'OUT_OF_SERVICE';
export type HoistFacilityId =
  | 'hyundai_chery' | 'byd_kia' | 'general' | 'southland' | 'dandenong_gwm' | 'dandenong_nissan'
  | 'cranbourne_hyundai' | 'cranbourne_multi' | 'frankston_chery';
export type HoistFacility = HoistFacilityId | 'all';

/** Workshop tabs, and which site's staff open on which workshop by default. */
export const HOIST_WORKSHOPS: { id: HoistFacilityId; label: string; siteIds: string[] }[] = [
  { id: 'hyundai_chery', label: 'Hyundai/Chery', siteIds: ['site_south_morang_hyundai', 'site_south_morang_chery'] },
  { id: 'byd_kia', label: 'BYD/Kia', siteIds: ['site_south_morang_byd', 'site_south_morang_kia'] },
  { id: 'southland', label: 'Southland', siteIds: ['site_chery_southland', 'site_southland_isuzu_ute', 'site_southland_kia', 'site_southland_lepas'] },
  { id: 'cranbourne_hyundai', label: 'Cranbourne Hyundai', siteIds: ['site_cranbourne_hyundai'] },
  { id: 'cranbourne_multi', label: 'Cranbourne Multi-brand', siteIds: ['site_cranbourne_kia', 'site_cranbourne_mg', 'site_cranbourne_geely'] },
  { id: 'dandenong_nissan', label: 'Dandenong Nissan', siteIds: ['site_dandenong_nissan'] },
  { id: 'dandenong_gwm', label: 'Dandenong GWM', siteIds: ['site_dandenong_gwm'] },
  { id: 'frankston_chery', label: 'Frankston Chery', siteIds: ['site_chery_frankston'] },
];
export type InspectionStatus = 'PASS' | 'FAULT_IDENTIFIED' | 'TAGGED_OUT';
export type ChecklistItemStatus = 'PASS' | 'FAULT' | 'NA';
export type FaultSeverity = 'NONE' | 'MINOR' | 'MODERATE' | 'CRITICAL';

export interface Hoist {
  assignment?: { id: string; jobNumber?: string; vehicleRego?: string; assignedBy: string; assignedAt: string };

  id: string;
  hoistNumber: number;
  name: string;
  facility: HoistFacilityId;
  facilityName: string;
  siteId: string;
  /** Every site sharing this workshop (e.g. all four Southland rooftops). */
  siteIds?: string[];
  /** Empty until a site records it; screens hide empty details instead of showing a placeholder. */
  brand: string;
  capacityKg: number | null;
  type: string;
  status: HoistStatus;
  lastInspectionDate?: string;
  lastInspectionStatus?: InspectionStatus;
  lastInspectedBy?: string;
  lastInspectedByName?: string;
  activeFaultNotes?: string;
  lockoutTagoutActive: boolean;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface HoistChecklistItem {
  itemId: string;
  title: string;
  status: ChecklistItemStatus;
  notes?: string;
  photoUrl?: string;
}

export interface HoistInspection {
  id: string;
  hoistId: string;
  hoistNumber: number;
  facility: HoistFacilityId;
  siteId: string;
  siteIds?: string[];
  inspectorId: string;
  inspectorName: string;
  inspectorRole: string;
  shiftDate: string;
  shiftType: 'MORNING' | 'AFTERNOON' | 'NIGHT' | 'DAILY';
  status: InspectionStatus;
  checklistItems: HoistChecklistItem[];
  faultNotes?: string;
  faultSeverity: FaultSeverity;
  photos: string[];
  lockoutTagoutApplied: boolean;
  correctiveActionRequired: boolean;
  managerNotes?: string;
  signedAt: string;
  createdAt?: string;
}

export interface SubmitInspectionPayload {
  hoistId: string;
  inspectorId: string;
  inspectorName: string;
  inspectorRole?: string;
  shiftDate?: string;
  shiftType?: 'MORNING' | 'AFTERNOON' | 'NIGHT' | 'DAILY';
  status: InspectionStatus;
  checklistItems: HoistChecklistItem[];
  faultNotes?: string;
  faultSeverity?: FaultSeverity;
  photos?: string[];
  lockoutTagoutApplied?: boolean;
  correctiveActionRequired?: boolean;
  managerNotes?: string;
}

export interface HoistSummary {
  totalHoists: number;
  inspectedToday: number;
  pendingToday: number;
  operational: number;
  faultIdentified: number;
  outOfService: number;
  todayDate: string;
}

export const HOIST_CHECKLIST_TEMPLATE: Array<{ id: string; title: string }> = [
  { id: 'item_1', title: 'Operating controls & emergency stop functioning' },
  { id: 'item_2', title: 'Safety locks engaging and disengaging cleanly' },
  { id: 'item_3', title: 'Wire ropes, chains & pulleys undamaged and properly tensioned' },
  { id: 'item_4', title: 'Hydraulic lines, cylinders & fittings free of leaks' },
  { id: 'item_5', title: 'Lifting arms, rubber pads & adapters intact and secure' },
  { id: 'item_6', title: 'Overhead limit switch functioning (if equipped)' },
  { id: 'item_7', title: 'Floor area clean, dry & free of obstructions / slip hazards' },
  { id: 'item_8', title: 'Hoist structural integrity (anchors, posts, carriages) no cracks/damage' },
  { id: 'item_9', title: 'Warning labels and load capacity placards legible' },
];
