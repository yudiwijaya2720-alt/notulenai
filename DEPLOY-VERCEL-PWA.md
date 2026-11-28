# NotulenAI: GitHub → Vercel → pasang di HP

Frontend Vercel memakai tampilan, perekam, dan alur kerja yang sama dengan versi Apps Script. Google Sheets dan Google Drive tetap menjadi penyimpanan. Login email/password, sesi HMAC 12 jam, penguncian akun, peran, dan pembatasan pemilik tetap diperiksa di backend.

Alur: browser/PWA → `/api/gas` di Vercel → `doPost()` Apps Script → API dengan autentikasi yang sudah ada.

## 1. Perbarui backend Apps Script

1. Pada **proyek Apps Script yang sama**, ganti isi `Kode.gs` dan `JavaScript.html` dari repository ini, lalu simpan. Jangan membuat database baru dan jangan mereset password admin. `Index.html` dan `Stylesheet.html` tidak perlu diganti untuk migrasi ini.
2. Buka **Project Settings → Script Properties**. Tambahkan `REST_API_ENABLED` dengan nilai `true`. Pertahankan semua properti lama, termasuk `SPREADSHEET_ID`, `ROOT_FOLDER_ID`, `SESSION_SECRET`, dan API key.
3. **Deploy → Manage deployments → Edit → New version → Deploy**. Jalankan sebagai **Me** (pemilik database), dengan akses **Anyone** agar fungsi server Vercel bisa menghubungi endpoint tanpa halaman login Google. Data tetap memerlukan token aplikasi; tidak ada pendaftaran akun terbuka.
4. Jika organisasi melarang akses Anyone, jangan mengubah kebijakan organisasi untuk memaksakannya. Proxy yang tersedia di repository ini membutuhkan endpoint yang dapat diakses server Vercel; konfigurasi akses organisasi memerlukan integrasi autentikasi terpisah.
5. Simpan URL deployment `/exec`. Untuk memeriksa versi backend, buka `<URL_EXEC>?api=health`. Respons harus JSON dengan `restEnabled: true`; endpoint kesehatan tidak berisi data pengguna.

Versi HtmlService di URL `/exec` tetap tersedia. Bila ingin menonaktifkan jalur REST, ubah `REST_API_ENABLED` ke `false`.

## 2. Hubungkan GitHub ke Vercel

Repository: https://github.com/yudiwijaya2720-alt/notulenai

1. Masuk ke https://vercel.com/new, hubungkan GitHub, dan import repository **notulenai**.
2. **Framework Preset: Other**, **Root Directory: `./`**. `vercel.json` sudah mengatur Build Command `npm run build` dan Output Directory `dist`.
3. Tambahkan environment variable server **`GAS_API_URL`**, berisi URL deployment `/exec` dari langkah pertama. Aktifkan untuk Production dan Preview jika keduanya memakai backend yang sama. Preview juga dapat mengubah data backend; untuk pengembangan terpisah, gunakan proyek Apps Script/database uji dan URL berbeda.
4. Klik **Deploy**. Setelah terhubung ke GitHub, push ke branch utama memicu deployment berikutnya.
5. Jika environment variable diubah, lakukan **Redeploy**.

Opsional: aktifkan pemeriksaan GitHub Actions dengan menyalin `scripts/github-actions-check.yml.example` ke `.github/workflows/check.yml` melalui editor GitHub. Kredensial Git lokal saat penyiapan tidak memiliki scope `workflow`, sehingga workflow disertakan sebagai template, bukan workflow aktif.

Jangan menambahkan API key AI, password admin, `SESSION_SECRET`, atau token GitHub ke file frontend, environment publik, atau repository. `GAS_API_URL` adalah konfigurasi server, bukan kredensial. OAuth client ID dan browser key Google Picker memang dipakai di browser: batasi browser key dengan HTTP referrer domain Vercel dan API Picker yang diperlukan. Rahasia AI tetap di Script Properties.

## 3. Google Picker dan mikrofon

- Tambahkan origin HTTPS Vercel/domain sendiri pada **Authorized JavaScript origins** OAuth client Google yang digunakan `PICKER_CLIENT_ID`.
- Sesuaikan pembatasan referrer browser key `PICKER_API_KEY` ke domain frontend.
- Pemilihan Drive membutuhkan persetujuan OAuth pengguna; fitur tautan Drive tetap tersedia sesuai pemeriksaan akses backend.
- Saat merekam di HP, berikan izin mikrofon. Rekaman berlangsung saat aplikasi aktif; layar terkunci atau sistem operasi dapat menghentikan perekam. PWA tidak menjamin perekaman di latar belakang.

## 4. Pasang di HP

**Android:** buka URL HTTPS Vercel di Chrome, lalu tekan **Pasang di HP/Pasang aplikasi** jika tombol tersedia, atau gunakan menu Chrome → **Instal aplikasi/Tambahkan ke layar utama**.

**iPhone/iPad:** buka URL di Safari → **Bagikan → Tambahkan ke Layar Utama → Tambah**. Nama menu mengikuti versi iOS dan bahasa perangkat.

PWA memakai ikon PNG 192/512 px dan manifest `standalone`. Tombol pemasangan hanya tampil jika browser menyediakan prompt instalasi.

## 5. Cache, jaringan, dan pembaruan

- Service worker hanya menyimpan aset tampilan dari origin sendiri. Permintaan API, kredensial, respons privat, media, dan dokumen tidak dimasukkan ke Cache Storage.
- Halaman dasar bisa dibuka tanpa koneksi setelah kunjungan pertama; login, daftar terbaru, upload, AI, dan publikasi membutuhkan internet. Font dan pustaka CDN juga membutuhkan jaringan jika belum tersedia di browser.
- IndexedDB untuk pemulihan rekaman tetap mengikuti perilaku versi lama: per browser/origin dan per akun. Rekaman lokal di URL Apps Script tidak otomatis pindah ke origin Vercel. Selesaikan atau unduh rekaman lama sebelum beralih.
- Update PWA tidak memaksa pergantian skrip saat ada rekaman/upload. Setelah pekerjaan tersimpan, tutup semua jendela/tab NotulenAI, lalu buka kembali.
- Pembacaan boleh diulang otomatis maksimal tiga percobaan. Aksi tulis dan login tidak diulang otomatis untuk mencegah data atau percobaan login ganda. Jika koneksi putus sesudah tindakan, periksa status pekerjaan sebelum mengulang.
- Login REST mengembalikan data layar awal sekaligus. Metrik durasi tanpa kredensial tersedia di `window.NotulenAPI.metrics` (30 permintaan terakhir, hanya di memori).

## 6. Pemeriksaan sebelum dipakai

```sh
npm ci
npm run check
npm run build
npm test
```

Di deployment sebenarnya, periksa: login gagal/berhasil, logout, peran non-admin, daftar pekerjaan, mikrofon, pemulihan rekaman lokal, upload/resume, Drive, review, publikasi, dan instalasi HP. Upload langsung ke Drive tetap bergantung pada CORS layanan Google dan harus dicoba dari origin Vercel. Pengujian lokal memakai mock layanan; tidak membuktikan OAuth, mikrofon perangkat, atau instalasi fisik HP.

Jangan mengunggah `setupenv.txt`, arsip ZIP, `.env`, `.clasp.json`, `.vercel`, atau data rapat. Semuanya dikecualikan dari Git. Build `dist/` dibuat otomatis di Vercel.
