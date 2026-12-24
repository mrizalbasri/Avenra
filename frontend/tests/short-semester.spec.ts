import { expect, test } from '@playwright/test';
import { aboutYou, next, pasteTable, programRules, row } from './wizard';

// A package program with a short semester after semester 2.
const TABLE = [
  row('Kode MK', 'Nama Mata Kuliah', 'SKS', 'Smt', 'Prasyarat', 'Ditawarkan'),
  row('IF101', 'Dasar Pemrograman', '4', '1', '-', ''),
  row('IF102', 'Struktur Data', '4', '2', 'IF101', 'genap dan pendek'),
  row('UM101', 'Pancasila', '2', 'SP1', '-', ''),
  row('IF201', 'Basis Data', '4', '3', 'IF102', 'ganjil'),
  row('IF301', 'Proyek Akhir', '4', '4', 'IF201', 'genap'),
].join('\n');

test('a package program with a short semester is planned by its real names', async ({
  page,
}) => {
  await aboutYou(page, 'Sari', '2');
  await pasteTable(page, TABLE);
  await programRules(page);
  // Read from the table, so the student only has to confirm it.
  const after = page.getByLabel('Short semester after semester (optional)');
  await expect(after).toHaveValue('2');
  await after.fill('4, 2');
  await expect(page.locator('#shortAfter-error')).toBeVisible();
  await after.fill('2');
  await expect(page.locator('#shortAfter-error')).toHaveCount(0);
  await page.getByLabel('How courses are taken').selectOption('package');
  await page.getByLabel('Maximum credits in a short semester').fill('6');
  await next(page).click();

  await expect(
    page.getByRole('group', { name: 'Short semester 1' }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Mark semesters 1 to 1 as passed' })
    .click();
  await next(page).click();
  await page.getByRole('button', { name: 'Create my workspace' }).click();
  await expect(page).toHaveURL('/');

  await page.goto('/map');
  const names = page.locator('main li.panel h2');
  await expect(names.filter({ hasText: 'Short semester 1' })).toHaveCount(1);
  expect(
    (await names.allTextContents()).slice(0, 4).map((name) => name.trim()),
  ).toEqual(['Semester 2', 'Short semester 1', 'Semester 3', 'Semester 4']);

  // The calendar survives in the profile, where semesters are picked by name.
  await page.goto('/profile');
  await expect(page.getByLabel('Current semester')).toHaveValue('2');
  await expect(
    page.getByLabel('Short semester after semester (optional)'),
  ).toHaveValue('2');
});
