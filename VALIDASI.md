# Validasi implementasi NotulenAI

Pembaruan integrasi Vercel/PWA: 67 tes otomatis lulus, termasuk REST yang dinonaktifkan secara default, login dengan bootstrap gabungan, pembatasan pemilik/peran, validasi proxy, pengulangan pembacaan tanpa mengulang aksi tulis, manifest/ikon, dan pengecualian cache API. Detail pemasangan dan pemeriksaan perangkat nyata ada di [DEPLOY-VERCEL-PWA.md](DEPLOY-VERCEL-PWA.md).

## Pemeriksaan yang dilakukan di workspace

Perintah:

```powershell
npm.cmd run check
npm.cmd test
```

- Pemeriksaan sintaks backend GAS (JavaScript V8) dan frontend.
- Manifest JSON, keunikan ID HTML, kecocokan seluruh referensi DOM dan endpoint frontend/backend.
- Helper server menggunakan suffix `_` agar tidak dapat dipanggil langsung melalui google.script.run.
- 39 pengujian otomatis: otorisasi dan kepemilikan, gerbang review, konflik revisi, validasi transkrip/preview, resume file, queue idempotensi, retry/backoff, lease kedaluwarsa, pembatalan worker, raw transcript, konfigurasi admin, redaksi error, parser template, penghapusan, pencegahan injeksi HTML, autosave, perubahan selama save, IndexedDB, pemisahan tampilan akun lokal, timer jeda, persetujuan rekam, paginasi, editor preview tabel, pemisahan tick writer/verifier, offset transkrip, serta penggantian placeholder dengan karakter khusus dan gaya.
- Aset JavaScript FFmpeg, worker dan core yang dipin diperiksa dapat diunduh dari CDN saat penyusunan.

Backend tests memakai simulasi GAS. Frontend tests memakai JSDOM/fake-indexeddb. Tidak ada panggilan API berbayar dalam pengujian lokal. Keberhasilan pemeriksaan sintaks tidak membuktikan seluruh API Apps Script berperilaku sama dengan simulator.

## Checklist deployment yang belum dijalankan

| Pemeriksaan | Status |
|---|---|
| Setup Sheets/Drive dan izin OAuth pada akun organisasi | Belum diuji langsung |
| Identitas akun operasional dan akun Workspace kedua | Belum diuji langsung |
| Akses job lintas pengguna pada deployment nyata | Belum diuji langsung |
| Preflight/PUT/status/finalize sesi resumable Drive dari HtmlService | Belum diuji langsung |
| Input file MP3, M4A, WAV, MP4, MOV, WEBM, MKV dengan variasi codec | Belum diuji langsung |
| FFmpeg WASM worker dalam sandbox HtmlService, memori/performa perangkat | Belum diuji langsung |
| Izin mikrofon, MIME audio dan pemutaran hasil pada desktop/Android/iOS | Belum diuji langsung |
| Cabut mikrofon, layar terkunci, panggilan masuk, refresh/crash dan storage penuh | Belum diuji langsung |
| Rekam 5, 30, 60, 180 menit pada perangkat representatif | Belum diuji langsung |
| Upload/polling Gemini File API, transkripsi dan waktu runtime per bagian | Belum diuji langsung |
| Akurasi bahasa Indonesia, speaker, grounding serta WER/biaya | Belum diuji langsung |
| Map/sintesis transkrip panjang dan verifier | Belum diuji langsung |
| Penggantian placeholder, gaya, tabel berulang, PDF dan DOCX pada Docs nyata | Belum diuji langsung |
| Retry setelah crash pada setiap checkpoint penerbitan | Belum diuji langsung |
| Pembersihan provider, permanen Drive, arsip dan retensi | Belum diuji langsung |
| Picker opsional dan origin OAuth browser | Belum diuji langsung |

## Kesesuaian terhadap PRD

Alur inti dan kontrolnya sudah dikodekan. Beberapa keputusan implementasi dibuat eksplisit:

- Data rinci job/lease/part disatukan dalam metadata job; bukan seluruh sheet terpisah pada rancangan PRD.
- Konversi hanya di browser. Converter Cloud Run dan worker eksternal belum disertakan.
- Pemecahan tanpa overlap dan speaker antarbagian belum otomatis disamakan. Koreksi melalui review.
- Batas input 180 menit/2 GB adalah kebijakan yang harus dibuktikan melalui pengujian perangkat, bukan capaian performa yang sudah terukur.
- Format luas mengikuti FFmpeg/provider. Tidak ada jaminan semua format/DRM/codec dapat diproses.
- Retensi aplikasi dan deletion tidak mencakup unduhan pengguna, salinan browser lain atau retensi internal provider.
- Tidak ada deployment otomatis dan tidak ada klaim bahwa seluruh acceptance criteria integrasi PRD sudah lulus.

Versi boleh diuji dalam lingkungan organisasi setelah instalasi. Sebelum dipakai untuk rapat operasional, selesaikan checklist langsung dan tetapkan batas perangkat/format/durasi berdasarkan hasilnya.
