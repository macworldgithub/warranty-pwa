import { expect, test, Page } from '@playwright/test';

async function setup(page: Page, role: string) {
  const state = { user: { id: 'staff', name: 'TDL Staff', role, defaultSiteId: 'a', authorizedSiteIds: ['a'] }, failed: false, calls: [] as string[] };
  await page.route('**/api/v1/**', async route => {
    const url = new URL(route.request().url()), path = url.pathname.replace('/api/v1', '');
    let json: unknown = [];
    if (path === '/auth/me') json = state.user;
    else if (path === '/sites') json = [{ id: 'a', name: 'Site A', isActive: true }, { id: 'b', name: 'Site B', isActive: true }];
    else if (path.startsWith('/tdl/')) {
      state.calls.push(url.searchParams.get('siteId') || '');
      expect(route.request().headers().authorization).toBe('Bearer tdl-test');
      if (state.failed) return route.fulfill({ status: 503, json: { message: 'TDL temporarily unavailable' } });
      const siteId = url.searchParams.get('siteId');
      const sites = (role === 'ADMIN' ? ['a', 'b'] : state.user.authorizedSiteIds).filter(id => siteId === 'all' || id === siteId);
      json = { kind: path.split('/').pop(), columns: ['rego', 'customer_name'], total: sites.length, page: 1, pages: 1, sourceAsOf: '2026-12-01', sourceTotal: 2, unmapped: 0,
        items: sites.map(id => ({ id, siteId: id, data: { rego: `REGO-${id}`, customer_name: `Customer ${id.toUpperCase()}` } })) };
    } else if (path.includes('geofence')) json = { status: 'OFF_SITE', insideGeofence: false };
    await route.fulfill({ json });
  });
  await page.addInitScript(user => { sessionStorage.setItem('booran-user', JSON.stringify(user)); sessionStorage.setItem('booran-token', 'tdl-test'); }, state.user);
  await page.goto('/');
  await page.getByText('Loaners', { exact: true }).click();
  await page.getByRole('button', { name: 'Show TDL loan records', exact: true }).click();
  return state;
}

for (const role of ['TECHNICIAN', 'CLERK']) test(`${role} reads assigned-site TDL snapshots and can retry errors`, async ({ page }) => {
  const state = await setup(page, role);
  await expect(page.getByText('Customer A', { exact: true })).toBeVisible();
  await expect(page.getByText('Customer B', { exact: true })).toHaveCount(0);
  expect(state.calls.at(-1)).toBe('a');
  await page.getByRole('button', { name: 'Future bookings at export', exact: true }).click();
  await expect(page.getByText('Customer A', { exact: true })).toBeVisible();
  state.failed = true;
  await page.getByRole('button', { name: 'Refresh TDL records', exact: true }).click();
  await expect(page.getByText('TDL temporarily unavailable', { exact: true })).toBeVisible();
  await expect(page.getByText('Customer A', { exact: true })).toHaveCount(0);
  state.failed = false;
  await page.getByRole('button', { name: 'Retry TDL records', exact: true }).click();
  await expect(page.getByText('Customer A', { exact: true })).toBeVisible();
  await expect(page.getByText('Import and map CSV files in the Warranty Portal.')).toHaveCount(0);
});

test('admin reads all sites in TDL snapshots', async ({ page }) => {
  const state = await setup(page, 'ADMIN');
  await expect(page.getByText('Customer A', { exact: true })).toBeVisible();
  await expect(page.getByText('Customer B', { exact: true })).toBeVisible();
  expect(state.calls.at(-1)).toBe('all');
  await expect(page.getByText('Import and map CSV files in the Warranty Portal.')).toBeVisible();
});

test('TDL rows disappear when a site assignment is revoked while the screen is open', async ({ page }) => {
  const state = await setup(page, 'TECHNICIAN');
  await expect(page.getByText('Customer A', { exact: true })).toBeVisible();
  state.user.authorizedSiteIds = ['b'];
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByText('Customer A', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Customer B', { exact: true })).toBeVisible();
});
