import { expect, test } from '@playwright/test';
import { webOrigin } from './services';
import { noSideScroll, TABLE } from './wizard';

test('a first-semester student maps courses, activities, and certificates until graduation', async ({
  context,
  page,
}) => {
  await context.addCookies([
    { name: 'avenra_locale', value: 'id', url: webOrigin },
  ]);
  await page.goto('/start');
  await page.getByLabel('Alias mahasiswa').fill('Sari');
  await page.getByLabel('Semester saat ini').fill('1');
  await page.getByRole('button', { name: 'Lanjut' }).click();
  await page.getByLabel('Atau tempel isi CSV').fill(TABLE);
  await page.getByRole('button', { name: 'Gunakan tabel ini' }).click();
  await page.getByLabel('Universitas', { exact: true }).fill('Univ Contoh');
  await page.getByLabel('Program studi').fill('Informatika');
  await page
    .getByLabel('Sumber aturan atau rujukan kurikulum')
    .fill('Pedoman 2026');
  await page.getByLabel('SKS yang dibutuhkan untuk lulus (opsional)').fill('');
  await page.getByRole('button', { name: 'Lanjut' }).click();
  await page.getByRole('button', { name: 'Lanjut' }).click();

  await page.getByLabel('Jam tersedia per minggu (opsional)').fill('60');
  const goals = [
    ['BEM', 'organisation', '1', '2', '6'],
    ['Sertifikat IT', 'certificate', '1', '6', '3'],
    ['Magang', 'internship', '5', '5', '20'],
    ['Asisten lab', 'work', '3', '4', '8'],
  ];
  for (const [index, [title, kind, start, end, hours]] of goals.entries()) {
    const n = index + 1;
    await page.getByRole('button', { name: 'Tambah tujuan' }).click();
    await page.getByLabel(`Nama tujuan, tujuan ${n}`).fill(title);
    await page.getByLabel(`Jenis, tujuan ${n}`).selectOption(kind);
    await page.getByLabel(`Semester mulai, tujuan ${n}`).fill(start);
    await page.getByLabel(`Semester selesai, tujuan ${n}`).fill(end);
    await page.getByLabel(`Jam / minggu, tujuan ${n}`).fill(hours);
  }
  await page.getByLabel('Target jumlah sertifikat, tujuan 2').fill('3');
  await page.getByRole('button', { name: 'Buat workspace saya' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText('Rencana studi saya')).toBeVisible();

  await page.getByRole('link', { name: 'Peta kuliah' }).click();
  const semester = (n: number) =>
    page.getByRole('listitem', { name: `Semester ${n}`, exact: true });
  // Courses end in semester 4; certificates run to semester 6.
  await expect(semester(6)).toBeVisible();
  await expect(semester(7)).toHaveCount(0);
  await expect(semester(1).getByText('Dasar Pemrograman')).toBeVisible();
  await expect(
    semester(1).getByText('Dibutuhkan untuk Struktur Data'),
  ).toBeVisible();
  // 8 credits = 22.7 h, plus 6 h BEM and 3 h certificates.
  await expect(semester(1).getByText('31.7 dari 60 jam/minggu')).toBeVisible();
  await expect(semester(1).getByText('0 dari 3 terkumpul')).toBeVisible();
  await expect(semester(5).getByText('Magang', { exact: true })).toBeVisible();

  await page
    .getByRole('link', { name: 'Tambah sertifikat ke Sertifikat IT' })
    .click();
  await expect(page.getByLabel('Mata kuliah atau tujuan')).toHaveValue(
    /^goal:/,
  );
  await page.getByLabel('Target spesifik').fill('Dasar Python');
  await page.getByLabel('Tanggal target (opsional)').fill('2030-01-05');
  await page.getByRole('button', { name: 'Tambah target belajar' }).click();
  await expect(page.getByText('Dasar Python')).toBeVisible();

  await page.getByRole('link', { name: 'Peta kuliah' }).click();
  await expect(semester(1).getByText('Sedang dikejar')).toBeVisible();
  await expect(semester(1).getByText('2030-01-05')).toBeVisible();

  await page.getByRole('link', { name: 'Belajar & fokus' }).click();
  await page.getByRole('checkbox', { name: /Dasar Python/ }).click();
  await page.getByRole('link', { name: 'Peta kuliah' }).click();
  await expect(semester(1).getByText('1 dari 3 terkumpul')).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(semester(1)).toBeVisible();
  expect(await noSideScroll(page)).toBe(true);
});
