import { expect, test, type Page } from '@playwright/test';
import { createRequire } from 'node:module';
import path from 'node:path';

const site = { id: 'rego-site', name: 'Booran Cranbourne', isActive: true };
const user = { id: 'rego-tech', name: 'Rego Tester', role: 'TECHNICIAN', defaultSiteId: site.id, authorizedSiteIds: [site.id] };
const vehicle = { rego: 'CCU533', state: 'VIC', make: 'BYD', model: 'Dolphin Premium', year: 2024, vin: '1HGCM82633A004352', requiresManualConfirm: false };

async function openLoan(page: Page, liveLookup?: (input: { rego: string; state: string }) => Promise<unknown>) {
  const state = { lookups: [] as any[], failStatus: 0, vehicle: { ...vehicle } };
  await page.route('**/api/v1/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace('/api/v1', '');
    let result: unknown = [];
    if (path === '/auth/me') result = user;
    else if (path === '/sites') result = [site];
    else if (path === '/vehicle/decode-rego') {
      state.lookups.push(request.postDataJSON());
      expect(request.headers().authorization).toBe('Bearer loan-rego-token');
      if (state.failStatus) return route.fulfill({ status: state.failStatus, json: { message: 'Lookup unavailable' } });
      result = liveLookup ? await liveLookup(request.postDataJSON()) : state.vehicle;
    } else if (path.includes('geofence')) result = { status: 'OFF_SITE', insideGeofence: false };
    await route.fulfill({ json: result });
  });
  await page.addInitScript(user => {
    sessionStorage.setItem('booran-user', JSON.stringify(user));
    sessionStorage.setItem('booran-token', 'loan-rego-token');
  }, user);
  await page.goto('/');
  await page.getByText('Loaners', { exact: true }).click();
  await page.getByText('New Agreement', { exact: true }).click();
  await page.getByRole('button', { name: 'Service Loan Vehicle', exact: true }).click();
  await expect(page.getByLabel('Loan vehicle registration', { exact: true })).toBeVisible();
  return state;
}

test('normalizes the plate, waits for the lookup button and fills loan vehicle details', async ({ page }) => {
  const state = await openLoan(page);
  await page.getByLabel('Loan vehicle registration', { exact: true }).fill('c');
  await page.getByLabel('Loan vehicle registration', { exact: true }).fill('ccu-533');
  await page.waitForTimeout(800);
  expect(state.lookups).toHaveLength(0);
  await page.getByRole('button', { name: 'Look up loan vehicle rego', exact: true }).click();
  await expect(page.getByLabel('Loan vehicle make', { exact: true })).toHaveValue('BYD');
  await expect(page.getByLabel('Loan vehicle model', { exact: true })).toHaveValue('Dolphin Premium');
  await expect(page.getByLabel('Loan vehicle year', { exact: true })).toHaveValue('2024');
  await expect(page.getByLabel('Loan vehicle VIN', { exact: true })).toHaveValue(vehicle.vin);
  expect(state.lookups).toEqual([{ rego: 'CCU533', state: 'VIC' }]);
  await page.getByLabel('Loan vehicle make', { exact: true }).fill('Verified make');
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel('Loan vehicle registration', { exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/loaner-rego-mobile.png' });
});

test('clears stale details on state changes and supports manual entry and retry after failure', async ({ page }) => {
  const state = await openLoan(page);
  await page.getByLabel('Loan vehicle registration', { exact: true }).fill('CCU533');
  await page.getByRole('button', { name: 'Look up loan vehicle rego', exact: true }).click();
  await expect(page.getByLabel('Loan vehicle make', { exact: true })).toHaveValue('BYD');
  state.failStatus = 404;
  await page.getByLabel('Loan vehicle registration state', { exact: true }).selectOption('NSW');
  await expect(page.getByLabel('Loan vehicle VIN', { exact: true })).toHaveValue('');
  await page.getByRole('button', { name: 'Look up loan vehicle rego', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('No vehicle found');
  await page.getByLabel('Loan vehicle make', { exact: true }).fill('Manual make');
  state.failStatus = 0;
  state.vehicle.state = 'NSW';
  await page.getByRole('button', { name: 'Retry loan vehicle lookup' }).click();
  await expect(page.getByLabel('Loan vehicle VIN', { exact: true })).toHaveValue(vehicle.vin);
  await expect(page.getByLabel('Loan vehicle make', { exact: true })).toHaveValue('Manual make');
  expect(state.lookups).toEqual([{ rego: 'CCU533', state: 'VIC' }, { rego: 'CCU533', state: 'NSW' }, { rego: 'CCU533', state: 'NSW' }]);
});

test('ignores delayed results from a previous plate and preserves manual edits during lookup', async ({ page }) => {
  await openLoan(page);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/vehicle/decode-rego', async route => {
    const { rego, state } = route.request().postDataJSON();
    if (rego === 'CCU533') await gate;
    await route.fulfill({ json: { ...vehicle, rego, state, make: rego === 'CCU533' ? 'STALE' : 'Toyota' } });
  });
  await page.getByLabel('Loan vehicle registration', { exact: true }).fill('CCU533');
  const started = page.waitForRequest('**/vehicle/decode-rego');
  await page.getByRole('button', { name: 'Look up loan vehicle rego', exact: true }).click();
  await started;
  await page.getByLabel('Loan vehicle registration', { exact: true }).fill('NEW123');
  await page.getByRole('button', { name: 'Look up loan vehicle rego', exact: true }).click();
  await page.getByLabel('Loan vehicle model', { exact: true }).fill('Verified model');
  await expect(page.getByLabel('Loan vehicle make', { exact: true })).toHaveValue('Toyota');
  const completed = page.waitForResponse(response => response.url().endsWith('/vehicle/decode-rego') && response.request().postDataJSON().rego === 'CCU533');
  release();
  await completed;
  await expect(page.getByLabel('Loan vehicle make', { exact: true })).toHaveValue('Toyota');
  await expect(page.getByLabel('Loan vehicle model', { exact: true })).toHaveValue('Verified model');
});

test('rejects mismatched results, handles provider outages and skips invalid plates', async ({ page }) => {
  const state = await openLoan(page);
  await page.getByLabel('Loan vehicle registration', { exact: true }).fill('OTHER123');
  await page.getByRole('button', { name: 'Look up loan vehicle rego', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Unable to look up');
  await expect(page.getByLabel('Loan vehicle VIN', { exact: true })).toHaveValue('');
  state.failStatus = 503;
  await page.getByRole('button', { name: 'Retry loan vehicle lookup' }).click();
  await expect.poll(() => state.lookups.length).toBe(2);
  await expect(page.getByRole('alert')).toContainText('Unable to look up');
  for (const rego of ['ABC$123', 'ABCDEFGHIJ', '', 'TBA']) {
    await page.getByLabel('Loan vehicle registration', { exact: true }).fill(rego);
    await expect(page.getByRole('button', { name: 'Look up loan vehicle rego', exact: true })).toBeDisabled();
  }
  expect(state.lookups).toHaveLength(2);
});

test('incomplete reports leave missing details editable without inventing a VIN or year', async ({ page }) => {
  await openLoan(page);
  await page.route('**/vehicle/decode-rego', route => route.fulfill({ json: { ...vehicle, year: null, vin: 'MASKED', requiresManualConfirm: true } }));
  await page.getByLabel('Loan vehicle registration', { exact: true }).fill('CCU533');
  await page.getByRole('button', { name: 'Look up loan vehicle rego', exact: true }).click();
  await expect(page.getByText('Vehicle details found. Check and complete any missing details below.', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Loan vehicle make', { exact: true })).toHaveValue('BYD');
  await expect(page.getByLabel('Loan vehicle year', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('Loan vehicle VIN', { exact: true })).toHaveValue('');
  await page.getByLabel('Loan vehicle VIN', { exact: true }).fill(vehicle.vin);
  await expect(page.getByLabel('Loan vehicle VIN', { exact: true })).toHaveValue(vehicle.vin);
});

test('customer rego lookup fills model and vehicle state without changing loan or licence fields', async ({ page }) => {
  const state = await openLoan(page);
  await page.getByLabel('Driver licence state', { exact: true }).fill('NSW');
  await page.getByLabel('Customer vehicle registration', { exact: true }).fill('c');
  await page.getByLabel('Customer vehicle registration', { exact: true }).fill('ccu-533');
  await page.waitForTimeout(800);
  expect(state.lookups).toHaveLength(0);
  await page.getByRole('button', { name: 'Look up customer vehicle rego', exact: true }).click();
  await expect(page.getByLabel('Customer vehicle model', { exact: true })).toHaveValue('2024 BYD Dolphin Premium');
  await expect(page.getByLabel('Customer vehicle registration state', { exact: true })).toHaveValue('VIC');
  await expect(page.getByLabel('Driver licence state', { exact: true })).toHaveValue('NSW');
  await expect(page.getByLabel('Loan vehicle registration', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('Loan vehicle make', { exact: true })).toHaveValue('');
  expect(state.lookups).toEqual([{ rego: 'CCU533', state: 'VIC' }]);
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel('Customer vehicle registration', { exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/customer-rego-mobile.png' });
});

test('customer state changes requery the API and failures allow retry and manual entry', async ({ page }) => {
  const state = await openLoan(page);
  await page.getByLabel('Customer vehicle registration', { exact: true }).fill('CCU533');
  await page.getByRole('button', { name: 'Look up customer vehicle rego', exact: true }).click();
  await expect(page.getByLabel('Customer vehicle model', { exact: true })).toHaveValue('2024 BYD Dolphin Premium');
  state.failStatus = 404;
  await page.getByLabel('Customer vehicle registration state', { exact: true }).selectOption('NSW');
  await expect(page.getByLabel('Customer vehicle model', { exact: true })).toHaveValue('');
  await page.getByRole('button', { name: 'Look up customer vehicle rego', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('No customer vehicle found');
  await page.getByLabel('Customer vehicle model', { exact: true }).fill('Manually verified model');
  state.failStatus = 0;
  state.vehicle.state = 'NSW';
  await page.getByRole('button', { name: 'Retry customer vehicle lookup' }).click();
  await expect(page.getByText('Customer vehicle found (NSW). Please verify the model below.', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Customer vehicle model', { exact: true })).toHaveValue('Manually verified model');
  expect(state.lookups).toEqual([{ rego: 'CCU533', state: 'VIC' }, { rego: 'CCU533', state: 'NSW' }, { rego: 'CCU533', state: 'NSW' }]);
});

test('customer lookup ignores a delayed previous plate and preserves model edits during lookup', async ({ page }) => {
  await openLoan(page);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/vehicle/decode-rego', async route => {
    const { rego, state } = route.request().postDataJSON();
    if (rego === 'CCU533') await gate;
    await route.fulfill({ json: { ...vehicle, rego, state, make: rego === 'CCU533' ? 'STALE' : 'Toyota', model: 'Camry' } });
  });
  await page.getByLabel('Customer vehicle registration', { exact: true }).fill('CCU533');
  const started = page.waitForRequest('**/vehicle/decode-rego');
  await page.getByRole('button', { name: 'Look up customer vehicle rego', exact: true }).click();
  await started;
  await page.getByLabel('Customer vehicle registration', { exact: true }).fill('NEW123');
  await page.getByRole('button', { name: 'Look up customer vehicle rego', exact: true }).click();
  await expect(page.getByText('Customer vehicle found (VIC). Please verify the model below.', { exact: true })).toBeVisible();
  await page.getByLabel('Customer vehicle model', { exact: true }).fill('Verified model');
  const completed = page.waitForResponse(response => response.url().endsWith('/vehicle/decode-rego') && response.request().postDataJSON().rego === 'CCU533');
  release();
  await completed;
  await expect(page.getByLabel('Customer vehicle model', { exact: true })).toHaveValue('Verified model');
});

test('customer lookup rejects mismatched results, handles outages and skips invalid plates', async ({ page }) => {
  const state = await openLoan(page);
  state.vehicle.state = 'NSW';
  await page.getByLabel('Customer vehicle registration', { exact: true }).fill('CCU533');
  await page.getByRole('button', { name: 'Look up customer vehicle rego', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Unable to look up the customer vehicle');
  await expect(page.getByLabel('Customer vehicle model', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('Customer vehicle registration state', { exact: true })).toHaveValue('VIC');
  state.failStatus = 503;
  await page.getByRole('button', { name: 'Retry customer vehicle lookup' }).click();
  await expect.poll(() => state.lookups.length).toBe(2);
  await expect(page.getByRole('alert')).toContainText('Unable to look up the customer vehicle');
  for (const rego of ['ABC$123', 'ABCDEFGHIJ', '', 'TBA']) {
    await page.getByLabel('Customer vehicle registration', { exact: true }).fill(rego);
    await expect(page.getByRole('button', { name: 'Look up customer vehicle rego', exact: true })).toBeDisabled();
  }
  expect(state.lookups).toHaveLength(2);
});

test('customer and loan lookups stay independent and incomplete customer data has no invented year', async ({ page }) => {
  await openLoan(page);
  await page.route('**/vehicle/decode-rego', async route => {
    const { rego, state } = route.request().postDataJSON();
    await route.fulfill({ json: rego === 'CUSTOM1'
      ? { rego, state, make: 'Toyota', model: 'Camry', year: null }
      : { ...vehicle, rego, state } });
  });
  await page.getByLabel('Customer vehicle registration', { exact: true }).fill('CUSTOM1');
  await page.getByRole('button', { name: 'Look up customer vehicle rego', exact: true }).click();
  await page.getByLabel('Loan vehicle registration', { exact: true }).fill('CCU533');
  await page.getByRole('button', { name: 'Look up loan vehicle rego', exact: true }).click();
  await expect(page.getByLabel('Customer vehicle model', { exact: true })).toHaveValue('Toyota Camry');
  await expect(page.getByLabel('Loan vehicle model', { exact: true })).toHaveValue('Dolphin Premium');
  await page.getByLabel('Customer vehicle registration', { exact: true }).fill('');
  await expect(page.getByLabel('Customer vehicle model', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('Loan vehicle model', { exact: true })).toHaveValue('Dolphin Premium');
});

test('live InfoAgent lookup fills the loan vehicle form', async ({ page }) => {
  test.skip(process.env.RUN_LOANER_REGO_LIVE !== '1', 'Opt in with RUN_LOANER_REGO_LIVE=1 and LOANER_TEST_REGO; contacts the configured provider.');
  test.setTimeout(60000);
  const rego = process.env.LOANER_TEST_REGO;
  expect(rego, 'Set LOANER_TEST_REGO to the plate to verify').toMatch(/^[A-Z0-9]{1,9}$/);
  const backendRoot = path.resolve('../warranty-evidence-backend');
  const backendRequire = createRequire(path.join(backendRoot, 'package.json'));
  backendRequire('dotenv').config({ path: path.join(backendRoot, '.env'), quiet: true });
  backendRequire('ts-node').register({ transpileOnly: true, project: path.join(backendRoot, 'tsconfig.json') });
  const { ConfigService } = backendRequire('@nestjs/config');
  const { InfoAgentService } = backendRequire('./src/modules/vehicle/infoagent.service.ts');
  const { RegoService } = backendRequire('./src/modules/vehicle/rego.service.ts');
  const service = new RegoService(new InfoAgentService(new ConfigService()));
  let liveVehicle: any;
  let lookupError = '';
  // Only authentication and the HTTP transport are isolated; provider lookup uses backend source and credentials.
  const state = await openLoan(page, async input => {
    try {
      liveVehicle = await service.decodeRego(input);
      return liveVehicle;
    } catch (error: any) {
      lookupError = error?.message || 'Provider lookup failed';
      return { rego: '', state: '' };
    }
  });
  await page.getByLabel('Loan vehicle registration', { exact: true }).fill(rego!);
  await page.getByRole('button', { name: 'Look up loan vehicle rego', exact: true }).click();
  await expect.poll(() => lookupError || liveVehicle?.provider, { timeout: 35000 }).toBe('InfoAgent NEVDIS');
  expect(liveVehicle.make).toBeTruthy();
  await expect(page.getByLabel('Loan vehicle make', { exact: true })).toHaveValue(liveVehicle.make);
  await expect(page.getByLabel('Loan vehicle model', { exact: true })).toHaveValue(liveVehicle.model || '');
  await expect(page.getByLabel('Loan vehicle year', { exact: true })).toHaveValue(liveVehicle.year ? String(liveVehicle.year) : '');
  await expect(page.getByLabel('Loan vehicle VIN', { exact: true })).toHaveValue(liveVehicle.vin || '');
  expect(state.lookups).toEqual([{ rego, state: 'VIC' }]);
  await page.getByLabel('Loan vehicle VIN', { exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/loaner-rego-live.png' });
});
