# Panduan uji Avenra ke mahasiswa

Tujuan Avenra: membantu mahasiswa menyusun ulang rencana kuliah saat ada matkul yang gagal, tanpa mengorbankan target magang dan kariernya.

Tujuan uji: mengetahui apakah mahasiswa bisa membuat rencana pemulihan sendiri, dan apakah mereka membutuhkannya.

Peserta: minimal 3 mahasiswa satu prodi yang pernah gagal atau menunda mata kuliah. Uji satu per satu, sekitar 30 menit.

## Sebelum sesi

- [ ] Kurikulum prodi sudah diimpor dan dicocokkan dengan dokumen resmi: kode, SKS, semester, prasyarat.
- [ ] Anda sudah mencoba tugas di bawah dan hasilnya masuk akal.
- [ ] Bahasa aplikasi diatur ke ID.
- [ ] Workspace baru disiapkan untuk peserta, dengan nama samaran.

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
2. Tanya: "Terakhir kali kamu gagal atau menunda matkul, bagaimana kamu menyusun ulang rencananya?"
3. Beri tugas, lalu mulai hitung waktu:
   > "Kamu gagal matkul [X] semester ini. Pakai aplikasi ini untuk membuat rencana baru sampai lulus, lalu simpan."
4. Jangan membantu atau menunjuk layar. Kalau ditanya, jawab: "Menurutmu harus ke mana?"
5. Hentikan setelah 15 menit. Kalau Anda terpaksa membantu, catat sebagai "dibantu".

## Setelah tugas

1. Kenapa rencana barunya seperti itu? (Menguji apakah penjelasannya dipahami.)
2. Bagian mana yang paling membingungkan?
3. Apa yang akan kamu pakai untuk KRS berikutnya: Avenra, atau cara lamamu? Kenapa?
4. Selain lulus, apa yang sedang kamu kejar semester ini? Apa yang membuatnya sulit dijalankan?

## Catatan

| Peserta | Berhasil tanpa bantuan? | Waktu | Berhenti atau bingung di mana | Paham alasannya? | Mau pakai untuk KRS? |
| ------- | ----------------------- | ----- | ----------------------------- | ---------------- | -------------------- |
| P1      |                         |       |                               |                  |                      |
| P2      |                         |       |                               |                  |                      |
| P3      |                         |       |                               |                  |                      |

## Keputusan

| Hasil                                        | Langkah berikutnya                                                 |
| -------------------------------------------- | ------------------------------------------------------------------ |
| Minimal 2 dari 3 berhasil dan mau memakainya | Siapkan versi online: login dan template prodi                     |
| Mau memakai, tetapi bingung                  | Sederhanakan alurnya, uji ke 3 orang baru                          |
| Bisa memakai, tetapi tidak butuh             | Jangan lanjut ke versi online; gali masalah mereka yang sebenarnya |

Tiga orang cukup untuk menemukan masalah besar, tetapi tidak membuktikan kebutuhan pasar.
