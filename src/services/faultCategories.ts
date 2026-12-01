export const CONSOLIDATED_FAULT_CATEGORIES = [
  { id: 'engine_performance', label: 'Engine / Performance' },
  { id: 'leaks_fluids_exhaust', label: 'Leaks / Fluids / Exhaust' },
  { id: 'transmission_driveline_4wd', label: 'Transmission / Driveline / 4WD' },
  { id: 'brakes', label: 'Brakes' },
  { id: 'steering_suspension_wheels_tyres', label: 'Steering / Suspension / Wheels & Tyres' },
  { id: 'body_exterior_interior', label: 'Body / Exterior / Interior' },
  { id: 'electrical_battery_charging', label: 'Electrical / Battery / Charging' },
  { id: 'ac_heating_ventilation', label: 'A/C / Heating / Ventilation' },
  { id: 'safety_security_lighting', label: 'Safety / Security / Lighting' },
  { id: 'accessories_controls_other', label: 'Accessories / Controls / Other' },
];

const BYD_ANNEX_FAULT_CATEGORIES = [
  { id: 'oil_leak', label: 'Oil leaks or seepage' },
  { id: 'ecu_sensor', label: 'ECU or sensor internal faults' },
  { id: 'software', label: 'Software updates or program refreshes' },
  { id: 'hv_battery', label: 'Battery and high-voltage (HV) components' },
  { id: 'charging', label: 'Charging system faults' },
  { id: 'powertrain_chassis', label: 'Powertrain, chassis or body component faults' },
  { id: 'general', label: 'General / other (Tier 1 only)' },
];

export function faultCategoriesForBrand(brandId: string) {
  return (brandId || '').toLowerCase().includes('byd')
    ? [...BYD_ANNEX_FAULT_CATEGORIES, ...CONSOLIDATED_FAULT_CATEGORIES]
    : CONSOLIDATED_FAULT_CATEGORIES;
}

export function isFaultCategoryForBrand(brandId: string, category: string): boolean {
  return faultCategoriesForBrand(brandId).some(option => option.label === category);
}

export function faultCategoryAfterBrandChange(brandId: string, currentCategory: string): string {
  return isFaultCategoryForBrand(brandId, currentCategory)
    ? currentCategory
    : faultCategoriesForBrand(brandId)[0].label;
}
