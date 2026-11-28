# NotulenAI — Google Apps Script dan PWA Vercel

Untuk integrasi GitHub, deployment Vercel, serta pemasangan di Android/iPhone, ikuti [DEPLOY-VERCEL-PWA.md](DEPLOY-VERCEL-PWA.md). Build `npm run build` menghasilkan frontend `dist/`; folder sumber `web/` berisi transport REST, manifest, service worker, dan ikon.

Implementasi berdasarkan [PRD v1.2](PRD-NotulenAI-v1.2.md). Aplikasi mengubah audio/video atau rekaman mikrofon menjadi transkrip, menyediakan review wajib, lalu menyusun notulen memakai template Google Docs.

Kode aplikasi berada dalam empat file. Tidak ada data contoh atau hasil AI palsu di aplikasi. Semua hasil transkripsi/notulen memerlukan layanan Gemini yang dikonfigurasi organisasi.

## Berkas instalasi

| Berkas | Isi |
|---|---|
| `Kode.gs` | Backend, setup, otorisasi, Drive/Sheets, worker, Gemini, template dan dokumen |
| `Index.html` | Kerangka SPA dan seluruh layar |
| `Stylesheet.html` | Desain responsif, tema terang/gelap |
| `JavaScript.html` | Recorder, IndexedDB, normalisasi, upload, review dan preview |
| `appsscript.json` | Zona waktu, runtime, dan izin OAuth |
| `PANDUAN-INSTALASI.md` | Langkah pemasangan melalui editor Apps Script |
| `VALIDASI.md` | Cakupan uji lokal dan pemeriksaan deployment |

## Fitur yang tersedia dalam kode

- Dashboard, pencarian riwayat, status job, dan tema gelap.
- Upload satu audio/video dari perangkat; drag and drop; import tautan Drive.
- Google Picker opsional melalui kredensial OAuth pengguna sendiri.
- Rekam mikrofon: pilih input, meter suara, timer, jeda/lanjut, berhenti, pratinjau dan unduh.
- Checkpoint rekaman di IndexedDB dan pemulihan bagian yang telah tersimpan.
- Decoder FFmpeg WASM single-thread untuk ekstraksi jalur audio pertama dan pemecahan bagian 10 menit. Tidak memerlukan SharedArrayBuffer.
- Upload resumable langsung browser ke Drive, jeda/lanjut dan retry. File dicocokkan dengan fingerprint SHA-256 saat melanjutkan.
- Antrean persisten melalui trigger satu menit, lease pekerjaan, retry/backoff dan checkpoint.
- Transkripsi Gemini per bagian dengan timestamp; label pembicara per bagian sengaja dibedakan agar tidak menganggap speaker antarbagian otomatis orang yang sama.
- Review editable dengan penggantian nama pembicara, cari/ganti, gabung/pisah/hapus, pulihkan segmen asli, pagination dan autosave dengan revisi.
- Persetujuan review ditegakkan di server. Pembukaan kembali review mencabut persetujuan serta menandai hasil terdahulu.
- Template placeholder, field wajib/instruksi, skema tabel berulang, versi dan visibilitas organisasi/pribadi.
- Penyusunan JSON terstruktur, map/sintesis untuk transkrip panjang, bukti segmen, verifier AI dan preview manual.
- Regenerasi per field dan penerbitan Google Docs, PDF, DOCX dengan checkpoint untuk menghindari duplikasi.
- Pengaturan pengguna/peran, retensi, penghapusan permanen terjadwal, dan pilihan mempertahankan dokumen final.

## Menjalankan pemeriksaan lokal

Memerlukan Node.js 20 atau lebih baru. Pada PowerShell yang membatasi script, gunakan `npm.cmd`.

```powershell
npm.cmd ci
npm.cmd run check
npm.cmd test
```

Pemeriksaan ini menguji sintaks, kontrak frontend/backend, DOM, logika akses/versi/antrean dan perilaku SPA menggunakan simulasi layanan GAS dan JSDOM. Ini tidak menjalankan layanan Google atau mikrofon perangkat nyata.

## Batas implementasi yang perlu dipahami

- Pengujian otomatis memakai simulasi. Konfigurasi OAuth, upload langsung, mikrofon, dan instalasi PWA perlu diverifikasi pada akun/perangkat yang digunakan.
- Pengguna masuk dengan email/password terdaftar, token HMAC, dan peran dari backend. Tidak tersedia pendaftaran publik. `Session` digunakan untuk memastikan setup dijalankan oleh akun operasional, bukan untuk menentukan identitas permintaan API pengguna.
- Media disimpan di Drive akun operasional; database dan file transkrip tidak dibagikan ke seluruh organisasi. Folder setiap job dibagikan sebagai pembaca kepada pemilik job. Dokumen final memberi pemilik akses editor.
- Akun operasional harus tetap aktif dan berhak menjalankan trigger. Pelanggan tidak menerima token OAuth akun operasional.
- Upload langsung bergantung pada perilaku CORS sesi Drive pada origin HtmlService. Jika tidak lolos uji deployment, jalur ini harus diperbaiki atau diganti dengan layanan upload terotorisasi sebelum digunakan. Tidak ada fallback tersembunyi yang mengirim token admin ke klien.
- FFmpeg dimuat dari CDN dengan versi tetap. WASM, worker, kebijakan jaringan organisasi dan memori perangkat menentukan keberhasilan konversi. Batas 2 GB adalah batas kebijakan input, bukan jaminan perangkat mampu mengonversinya.
- Import Drive langsung maksimal 10 menit/24 MB dan memerlukan akses langsung pengguna serta akun operasional. Gunakan jalur upload untuk media lebih panjang. File yang hanya dapat diakses melalui grup/domain mungkin perlu dibagikan langsung karena pemeriksaan server dibuat konservatif.
- Rekam langsung menangkap **mikrofon**, bukan audio sistem/Zoom/Meet secara otomatis. Berjalan di latar belakang atau saat layar terkunci tidak dijamin. Rekaman yang sudah dipulihkan wajib diputar dan diperiksa kelengkapannya.
- Belum ada converter Cloud Run atau worker eksternal. Jika panggilan Gemini per bagian melebihi runtime Apps Script, kurangi ukuran bagian/model atau tambahkan worker eksternal sebelum menyatakan dukungan media tersebut siap produksi.
- Pemecahan audio menggunakan batas waktu berurutan tanpa overlap; bukan identifikasi speaker lintas bagian. Koreksi nama/kalimat pada batas potongan dilakukan pada review.
- Template MVP mendukung body Google Docs, placeholder sederhana dan satu baris berulang per kelompok tabel. Header/footer berplaceholder, tabel bersarang, Docs tabs tambahan, gambar dinamis dan tanda tangan belum didukung.
- Daftar diisi sebagai butir teks `•` dalam gaya paragraf template. Belum ada editor format kaya di browser.
- Multi-file, capture video/layar, transkripsi streaming, bot meeting dan integrasi Calendar tidak termasuk versi ini.
- Retensi default 90 hari mencakup dokumen final di folder job. Dokumen yang diarsipkan melalui pilihan Pertahankan hasil berada di luar siklus retensi job tersebut dan perlu kebijakan arsip tersendiri.

## Struktur data implementasi

Sheet `Jobs` menyimpan indeks ID/pemilik/status dan JSON metadata ringkas, bukan audio/transkrip. Sheet `Templates` menyimpan skema, `Users` menyimpan role/aktif, dan `AuditLog` mencatat aksi tanpa isi percakapan. Detail potongan dan lease disimpan dalam metadata job untuk mengurangi penulisan lintas-sheet. Raw/reviewed transcript, catatan map, preview dan output disimpan sebagai file terpisah di folder job.

Template GitHub Actions tersedia di `scripts/github-actions-check.yml.example`; salin ke `.github/workflows/check.yml` melalui GitHub untuk mengaktifkannya. Vercel dapat melakukan deployment otomatis setelah repository dihubungkan. Backend Apps Script diperbarui melalui editor dan deployment versi baru sesuai panduan.
