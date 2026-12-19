import { expect, test, type Page } from '@playwright/test';

async function openDemo(page: Page) {
  await page.goto('/');
  await page
    .getByRole('button', { name: 'Open demo workspace' })
    .first()
    .click();
  await expect(
    page.getByRole('heading', { name: 'My study plan', exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/plans\/[a-zA-Z0-9-]+$/);
}

test('TC-12 shows friendly failure and recoverable retry when API is unreachable', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await openDemo(page);
  await page
    .getByRole('button', { name: 'Semester board', exact: true })
    .click();
  await page
    .getByLabel('Move IF2201 to semester', { exact: true })
    .selectOption('3');

  await page.route('**/api/v1/plans/*', (route) =>
    route.request().method() === 'PATCH'
      ? route.abort('failed')
      : route.continue(),
  );
  await page.getByRole('button', { name: 'Save & validate' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Cannot reach the API. Your changes have not been saved. Retry when the service is available.',
  );

  await page.unroute('**/api/v1/plans/*');
  await page.getByRole('button', { name: 'Save & validate' }).click();
  await expect(
    page.getByText('Plan saved and checked', { exact: false }),
  ).toBeVisible();

  await page.reload();
  await page
    .getByRole('button', { name: 'Semester board', exact: true })
    .click();
  await expect(
    page.getByLabel('Move IF2201 to semester', { exact: true }),
  ).toHaveValue('3');

  await page.goto('/plans');
  await page.route('**/api/v1/workspace', (route) => route.abort('failed'));
  await page.getByLabel('New plan name').fill('Offline retry check');
  await page.getByRole('button', { name: 'Create plan' }).click();

  await expect(page).toHaveURL(/\/plans\/[a-zA-Z0-9-]+$/);
  await expect(
    page.getByRole('heading', { name: 'Offline retry check', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Workspace unavailable')).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('Cannot reach the API');
  const retry = page.getByRole('button', { name: 'Retry connection' });
  await expect(retry).toBeVisible();

  await page.unroute('**/api/v1/workspace');
  await retry.click();
  await expect(page.getByText('Workspace connected')).toBeVisible();
  await expect(page.getByRole('alert')).toBeHidden();
  expect(errors).toEqual([]);
});
