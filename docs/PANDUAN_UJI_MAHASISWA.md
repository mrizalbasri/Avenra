# Panduan uji Avenra ke mahasiswa

Tujuan Avenra: membantu mahasiswa menentukan matkul yang diambil tiap semester, termasuk saat ada matkul yang gagal, tanpa mengorbankan target magang dan kariernya.

Tujuan uji: mengetahui apakah mahasiswa bisa menentukan matkul semester depan sendiri dengan Avenra, dan kelompok mana yang paling membutuhkannya.

Peserta, satu prodi:

- **Kelompok A:** bingung memilih matkul untuk semester depan, tanpa matkul gagal.
- **Kelompok B:** pernah gagal atau menunda matkul.

Mulai dengan 2 orang, satu dari tiap kelompok. Perbaiki masalah terbesarnya, lalu uji 4 orang baru, dua dari tiap kelompok. Uji satu per satu, sekitar 30 menit.

## Sebelum sesi

- [ ] Kurikulum prodi sudah diimpor dan dicocokkan dengan dokumen resmi: kode, SKS, semester, prasyarat.
- [ ] Anda sudah mencoba kedua tugas di bawah dan hasilnya masuk akal.
- [ ] Bahasa aplikasi diatur ke ID.
- [ ] Workspace baru disiapkan untuk peserta, dengan nama samaran, semester sekarang, dan matkul yang sudah lulus.

Menjalankan aplikasi tanpa Docker (PowerShell, dari folder proyek):

```powershell
# Terminal 1
$env:AVENRA_LOCAL = "1"
uv --directory backend run python -c "from app.database import migrate; migrate()"
pnpm dev:backend

# Terminal 2
pnpm dev:frontend
```

Buka http://127.0.0.1:5173. Mode ini memakai database SQLite sendiri, terpisah dari data PostgreSQL.

## Saat sesi

1. Minta izin mencatat. Jelaskan bahwa yang diuji aplikasinya, bukan orangnya.
2. Tanya sesuai kelompoknya:
   - A: "Terakhir kali isi KRS, bagaimana kamu menentukan matkulnya?"
   - B: "Terakhir kali kamu gagal atau menunda matkul, bagaimana kamu menyusun ulang rencananya?"
3. Beri tugas sesuai kelompoknya, lalu mulai hitung waktu:
   - A: "Pakai aplikasi ini untuk menentukan matkul yang akan kamu ambil semester depan, lalu sebutkan pilihanmu."
   - B: "Kamu gagal matkul [X] semester ini. Pakai aplikasi ini untuk menentukan matkul semester depan dan membuat rencana baru sampai lulus, lalu simpan."
4. Jangan membantu atau menunjuk layar. Kalau ditanya, jawab: "Menurutmu harus ke mana?"
5. Hentikan setelah 15 menit. Kalau Anda terpaksa membantu, catat sebagai "dibantu".

## Setelah tugas

1. Kenapa matkul itu yang diambil semester depan? (Menguji apakah penjelasannya dipahami.)
2. Seberapa percaya kamu dengan hasilnya? Apa yang masih ingin kamu cek ke dosen wali?
3. Bagian mana yang paling membingungkan?
4. Apa yang akan kamu pakai untuk KRS berikutnya: Avenra, atau cara lamamu? Kenapa?
5. Selain lulus, apa yang sedang kamu kejar semester ini? Apa yang membuatnya sulit dijalankan?

## Catatan

| Peserta | Kelompok | Berhasil tanpa bantuan? | Waktu | Berhenti atau bingung di mana | Paham alasannya? | Percaya hasilnya? | Mau pakai untuk KRS? |
| ------- | -------- | ----------------------- | ----- | ----------------------------- | ---------------- | ----------------- | -------------------- |
| P1      | A        |                         |       |                               |                  |                   |                      |
| P2      | B        |                         |       |                               |                  |                   |                      |
| P3      | A        |                         |       |                               |                  |                   |                      |
| P4      | A        |                         |       |                               |                  |                   |                      |
| P5      | B        |                         |       |                               |                  |                   |                      |
| P6      | B        |                         |       |                               |                  |                   |                      |

## Keputusan

Putuskan dari 4 peserta terakhir (P3 sampai P6).

| Hasil                                        | Langkah berikutnya                                                 |
| -------------------------------------------- | ------------------------------------------------------------------ |
| Minimal 3 dari 4 berhasil dan mau memakainya | Siapkan versi online: login dan template prodi                     |
| Mau memakai, tetapi bingung                  | Sederhanakan alurnya, uji ke 4 orang baru                          |
| Bisa memakai, tetapi tidak butuh             | Jangan lanjut ke versi online; gali masalah mereka yang sebenarnya |

Jika kelompok A jelas lebih terbantu, jadikan "pilih matkul semester depan" pesan utama Avenra dan matkul gagal salah satu fiturnya. Jika kelompok B yang lebih terbantu, pertahankan pesan sekarang.

Enam orang cukup untuk menemukan masalah besar, tetapi tidak membuktikan kebutuhan pasar.
