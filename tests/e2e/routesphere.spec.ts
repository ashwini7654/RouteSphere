import { expect, test } from '@playwright/test';

test.describe('RouteSphere End-to-End Journeys', () => {
  test('requires authentication before accessing dispatcher console', async ({ page }) => {
    await page.goto('/dispatch');
    await expect(page.getByRole('heading', { name: /Sign in required/i })).toBeVisible();
    await page.getByRole('link', { name: /Go to Sign In/i }).click();
    await expect(page).toHaveURL(/\/login/);

    await page.getByRole('button', { name: /^Dispatcher$/i }).click();
    await page.getByRole('button', { name: /Sign In/i }).click();
    await expect(page).toHaveURL(/\/dispatch/);

    await expect(page.getByRole('heading', { name: /Dispatcher Console/i })).toBeVisible();
    await expect(page.getByText('SHP-1042').first()).toBeVisible();

    await page.getByLabel(/Search shipments/i).fill('Northstar');
    await expect(page.getByText('SHP-1042').first()).toBeVisible();
    await expect(page.getByText('SHP-1045')).not.toBeVisible();
  });

  test('validates and executes customer tracking lookup', async ({ page }) => {
    await page.goto('/track');
    await expect(page.getByRole('heading', { name: /Customer Shipment Tracking/i })).toBeVisible();

    const input = page.getByLabel(/Tracking ID/i);
    await input.fill('BAD');
    await page.getByRole('button', { name: /Track Shipment/i }).click();
    await expect(page.getByRole('alert')).toBeVisible();

    await input.fill('TRK-90425');
    await page.getByRole('button', { name: /Track Shipment/i }).click();
    await expect(page.getByText(/DELAYED/i).first()).toBeVisible();
  });

  test('supports sign-in validation on /login', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/Email Address/i).fill('invalid');
    await page.getByLabel(/Password/i).fill('123');
    await page.getByRole('button', { name: /Sign In/i }).click();

    await expect(page.getByText(/Enter a valid work or customer email address/i)).toBeVisible();
  });
});
