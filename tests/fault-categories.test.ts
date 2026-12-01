import { expect, it } from 'vitest';
import { faultCategoryAfterBrandChange, isFaultCategoryForBrand } from '../src/services/faultCategories';

it('replaces a hidden BYD-only category with a valid GWM default when the brand changes', () => {
  expect(faultCategoryAfterBrandChange('brand_gwm', 'Battery and high-voltage (HV) components')).toBe('Engine / Performance');
});

it('retains an explicit category that is valid for both brands', () => {
  expect(faultCategoryAfterBrandChange('brand_gwm', 'Brakes')).toBe('Brakes');
  expect(faultCategoryAfterBrandChange('brand_byd', 'Brakes')).toBe('Brakes');
});

it('preserves BYD Annex categories for BYD tickets', () => {
  expect(faultCategoryAfterBrandChange('brand_byd', 'Battery and high-voltage (HV) components')).toBe('Battery and high-voltage (HV) components');
});

it('requires a category from the current brand choices instead of accepting any nonempty value', () => {
  expect(isFaultCategoryForBrand('brand_gwm', '')).toBe(false);
  expect(isFaultCategoryForBrand('brand_gwm', 'Battery and high-voltage (HV) components')).toBe(false);
  expect(isFaultCategoryForBrand('brand_gwm', 'Brakes')).toBe(true);
});
