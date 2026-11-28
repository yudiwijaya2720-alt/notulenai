# Panduan instalasi NotulenAI

## 1. Siapkan akun operasional

Gunakan akun Google Workspace organisasi yang akan menjadi pemilik aplikasi, database, folder media dan trigger. Untuk penggunaan bersama, gunakan akun khusus operasional yang dikelola organisasi.

Versi ini menggunakan identitas Google Workspace. Jangan memilih deployment anonim/publik. Bila Apps Script tidak memberikan email pengguna yang sedang mengakses, aplikasi akan menolak masuk.

## 2. Buat proyek dan salin empat file

1. Masuk ke akun operasional dan buka https://script.google.com.
2. Buat **New project**, beri nama **NotulenAI**.
3. Ubah nama file `Code.gs` menjadi **Kode**, lalu tempel seluruh isi `Kode.gs` dari paket ini.
4. Tambahkan tiga file lewat **+ → HTML**: **Index**, **Stylesheet**, dan **JavaScript**. Nama dimasukkan tanpa ekstensi.
5. Tempel isi file yang sesuai. Tag `<style>` dan `<script>` tetap disertakan.
6. Pada **Project Settings**, aktifkan **Show appsscript.json manifest file in editor**.
7. Buka manifest dan ganti isinya dengan `appsscript.json` dari paket ini. Simpan semua file.

File Node, folder tests, package.json dan dokumentasi tidak perlu disalin ke Apps Script.

## 3. Aktifkan Google Drive API

Backend memakai REST Drive API untuk sesi upload, pemeriksaan file, ekspor DOCX/PDF dan penghapusan.

1. Periksa proyek Google Cloud yang terhubung melalui **Project Settings → Google Cloud Platform Project**.
2. Bila diperlukan, hubungkan proyek Cloud standar milik organisasi.
3. Pada proyek Cloud tersebut, aktifkan **Google Drive API** melalui **APIs & Services → Library**.
4. Konfigurasikan OAuth consent screen sesuai kebijakan domain dan izin manifest. Jika sedang memakai mode Testing, tambahkan akun penguji yang diperlukan.

Kode menggunakan DriveApp/DocumentApp/SpreadsheetApp dan REST UrlFetch; tidak memerlukan Advanced Google Services di editor.

## 4. Isi API key di server

1. Buat API key Gemini pada proyek/layanan AI yang disetujui organisasi, misalnya melalui Google AI Studio.
2. Buka Apps Script **Project Settings → Script Properties → Add script property**.
3. Tambahkan properti:

| Property | Value |
|---|---|
| `GEMINI_API_KEY` | API key asli milik organisasi |
| `GEMINI_MODEL` | Default kode: `gemini-2.5-flash`; ganti bila model tersebut tidak tersedia pada proyek Anda |
| `RETENTION_DAYS` | `90` atau jumlah hari sesuai kebijakan |

Jangan menempelkan API key ke HTML, Sheets, percakapan, screenshot, atau repositori. Key tidak disediakan dalam paket ini. Kuota dan biaya mengikuti provider/proyek Anda.

## 5. Jalankan setup satu kali

1. Pilih fungsi **setupAppEnvironment** dari dropdown editor.
2. Klik **Run** dan selesaikan persetujuan OAuth dengan akun operasional.
3. Periksa **Execution log**. Setup mencetak tautan database Sheets dan folder Drive.
4. Buka database. Pastikan terdapat sheet **Jobs**, **Templates**, **Users**, **AuditLog**.
5. Pastikan template **Notulen Rapat Standar** muncul pada Templates.
6. Buka panel **Triggers**. Pastikan terdapat satu time-driven trigger **dispatchJobs**, interval satu menit.

Setup dapat dijalankan kembali untuk melengkapi komponen yang belum dibuat. Jangan menyalin ID folder/database dari instalasi lain tanpa meninjau izin dan kepemilikannya.

## 6. Deploy ke domain organisasi

1. Klik **Deploy → New deployment**.
2. Pilih jenis **Web app**.
3. **Execute as:** akun operasional / **Me**.
4. **Who has access:** pengguna dalam organisasi Workspace Anda, sesuai pilihan yang tersedia pada akun. Untuk pengujian satu akun boleh batasi hanya diri sendiri.
5. Klik **Deploy**, lalu salin URL yang berakhiran `/exec`.
6. Buka URL tersebut menggunakan akun operasional untuk pemeriksaan awal.

Uji juga dengan akun Workspace kedua. Akun operasional yang berhasil masuk belum membuktikan email pengguna lain tersedia. Jika muncul pesan identitas tidak tersedia, periksa domain/deployment dan kebijakan admin Workspace. Jangan mengatasinya dengan menerima email dari form atau membuat akses anonim.

Setelah mengubah kode, gunakan **Deploy → Manage deployments → Edit → New version → Deploy** agar URL `/exec` memakai versi terbaru. Menyimpan file saja tidak memperbarui deployment versi tetap.

## 7. Tambahkan pengguna

1. Masuk sebagai admin operasional.
2. Buka **Pengaturan → Akses pengguna**.
3. Tambahkan alamat email Google Workspace, pilih peran dan centang Aktif.
4. Minta pengguna tersebut membuka URL `/exec` melalui akun yang didaftarkan.

Peran:

- **Pengguna:** hanya job miliknya dan template yang tersedia.
- **Admin Template:** kemampuan pengguna ditambah pengelolaan template miliknya/organisasi.
- **Admin Sistem:** pengelolaan pengguna, model dan retensi. Peran ini tidak membuka seluruh transkrip lewat API aplikasi; pemisahan job tetap berdasarkan pemilik. Akun operasional tetap memiliki hak Drive sebagai pemilik penyimpanan.

Admin dapat mengedit akun melalui tombol Edit. Akun operasional tidak dapat dinonaktifkan melalui aplikasi.

## 8. Uji alur pendek dahulu

1. Siapkan audio berisi rapat uji selama satu sampai tiga menit tanpa data sensitif.
2. Buka **Transkripsi baru → Upload File Audio/Video**.
3. Pilih file, isi judul, tanggal/bahasa, dan persetujuan. Klik **Upload & mulai transkripsi**.
4. Pastikan upload selesai dan job masuk antrean. Jika upload berulang kali gagal, periksa request PUT dan preflight sesi resumable pada browser serta akses Drive API. Jalur CORS ini wajib dibuktikan pada deployment, belum diuji langsung dari workspace kode.
5. Tunggu trigger. Tahap upload ke AI, pemrosesan AI, transkripsi dan penyusunan dapat memerlukan beberapa tick, masing-masing sekitar satu menit atau lebih.
6. Setelah status Perlu review, muat audio, edit segmen dan tunggu indikator Tersimpan.
7. Klik **Selesai review**, lalu pilih template dan **Rapikan jadi notulen**.
8. Tunggu Preview siap. Periksa isi, penanda dan bukti timestamp. Lengkapi field wajib jika perlu.
9. Centang konfirmasi dan klik **Buat dokumen final**. Tunggu penerbitan hingga status Selesai.
10. Buka Google Docs dan uji PDF serta DOCX. Periksa isi tabel dan formatnya.

## 9. Uji rekam langsung

1. Gunakan browser terbaru dan buka URL aplikasi langsung melalui HTTPS.
2. Pilih **Rekam Langsung dari Perangkat**.
3. Centang persetujuan pada informasi rapat, lalu klik **Aktifkan mikrofon** dan izinkan akses.
4. Pilih input dan pastikan meter bergerak ketika berbicara.
5. Klik **Mulai rekam**, uji **Jeda → Lanjutkan → Hentikan**.
6. Dengarkan pratinjau dan klik **Unduh rekaman** untuk menyimpan salinan.
7. Klik **Upload & mulai transkripsi** untuk menggunakan hasil langsung, tanpa memilih ulang file di folder perangkat.

Jika izin ditolak karena iframe/browser, buka URL `/exec` langsung dan periksa pengaturan situs. Jika tetap gagal, rekam melalui aplikasi perangkat dan gunakan upload sambil admin memeriksa kompatibilitas deployment.

Checkpoint lokal disimpan di origin browser aplikasi. Berpindah browser, perangkat, mode privat, atau origin deployment dapat membuat salinan tidak terlihat. Browser dapat menghapus penyimpanan lokal. Jangan menjadikannya satu-satunya arsip rekaman.

## 10. Buat template sendiri

1. Buat atau salin Google Docs. Semua placeholder ditempatkan pada body dokumen utama.
2. Gunakan huruf kecil dan garis bawah, misalnya:

```text
{{judul_rapat}}
Tanggal: {{tanggal}}
Tempat: {{tempat}}
Peserta: {{peserta}}

RINGKASAN
{{ringkasan}}

PEMBAHASAN
{{pembahasan}}

KEPUTUSAN
{{keputusan}}
```

3. Buat tabel tindak lanjut dengan satu baris header dan satu baris placeholder:

| No | Uraian | PIC | Tenggat |
|---|---|---|---|
| `{{tindak_lanjut.no}}` | `{{tindak_lanjut.uraian}}` | `{{tindak_lanjut.pic}}` | `{{tindak_lanjut.tenggat}}` |

4. Jangan memakai penanda `#`, nested table, placeholder header/footer, atau Docs tabs tambahan.
5. Bagikan template kepada akun operasional agar server dapat membacanya. Untuk preview Google Docs langsung oleh pengguna, bagikan juga sebagai pembaca kepada pengguna/grup organisasi yang dituju.
6. Sebagai Admin Template/Sistem, buka **Template notulen**, isi nama dan tautan Docs, pilih visibilitas, lalu **Analisis & simpan**.
7. Klik Edit untuk mengubah field wajib dan instruksi tiap field; simpan kembali.

Jenis daftar dikenali untuk `agenda`, `pembahasan`, `keputusan`. Field bertitik dikenali sebagai tabel. Field lainnya berupa teks. Informasi yang tidak tersedia di transkrip/metadata tidak akan dibuat-buat; default tampil Tidak disebutkan.

## 11. Google Picker opsional

Import tautan Drive tersedia tanpa konfigurasi Picker. Tombol Pilih tambahan hanya muncul bila ketiga Script Properties berikut terisi:

| Property | Isi |
|---|---|
| `PICKER_API_KEY` | Browser API key proyek Cloud yang dibatasi untuk Google Picker |
| `PICKER_CLIENT_ID` | OAuth Web Client ID dari proyek yang sama |
| `PICKER_PROJECT_NUMBER` | Nomor numerik proyek Cloud |

Aktifkan Google Picker API dan Drive API pada proyek tersebut. Konfigurasikan JavaScript origins sesuai origin HtmlService yang benar-benar digunakan dan kebijakan OAuth organisasi. Origin iframe dapat menyulitkan konfigurasi; uji sebelum menyatakan Picker siap. Token Google Identity Services berasal dari pengguna dan scope `drive.file`; token akun operasional tidak dikirim ke browser. File tetap harus dapat dibaca akun operasional untuk import server.

## 12. Retensi dan penghapusan

- Default 90 hari dihitung dari pembuatan job. Maintenance menjadwalkan penghapusan permanen folder job dan file provider yang diketahui.
- Tombol Hapus job memungkinkan mempertahankan dokumen final pada folder **Arsip Hasil**. Arsip berada di luar retensi job dan perlu dikelola organisasi.
- Penghapusan Drive menggunakan REST DELETE permanen, bukan sekadar Trash. Periksa cakupan sebelum mengonfirmasi.
- Sisa file provider setelah crash sebelum checkpoint mungkin mengikuti masa berlaku provider. Tinjau juga kebijakan retensi internal provider; menghapus resource API tidak mengubah kebijakan internal layanannya.
- Rekaman lokal yang berhasil diunggah dibersihkan dari browser terkait. Salinan unduhan atau penyimpanan browser lain tidak dapat dihapus dari server.

## 13. Jika terjadi kendala

| Pesan/gejala | Tindakan |
|---|---|
| Jalankan setup terlebih dahulu | Jalankan setupAppEnvironment melalui editor |
| Identitas Google tidak tersedia | Periksa domain, akun aktif, Execute as, dan pembatasan deployment |
| Akun belum diberi akses | Admin menambahkan alamat tepat pada Pengaturan/Users |
| API key belum diatur | Tambahkan GEMINI_API_KEY pada Script Properties |
| Drive API gagal 403 | Periksa API aktif, izin OAuth, kepemilikan folder dan kuota |
| Upload langsung gagal | Periksa koneksi, sesi upload/preflight dan konfigurasi domain; jangan kirim token admin ke browser |
| Worker tidak bergerak | Periksa Triggers dan Executions; pastikan trigger dibuat akun operasional |
| Eksekusi berakhir sebelum checkpoint | Kurangi durasi potongan pada kode secara konsisten atau siapkan worker eksternal, lalu retry |
| Mesin konversi gagal | Periksa WASM/CDN/worker/memori; konversi manual ke audio atau gunakan perangkat desktop |
| Respons AI terpotong/diblokir | Periksa model, kuota dan durasi bagian; gunakan retry setelah penyebab diperbaiki |
| Konflik revisi | Pertahankan salinan perubahan lokal, muat ulang job, lalu gabungkan perubahan; hindari edit bersamaan dari banyak tab |
| Template berubah | Simpan ulang template, buka kembali review bila perlu, lalu susun notulen ulang |

Untuk pengoperasian, gunakan checklist pada `VALIDASI.md`. Paket ini tidak mengklaim validasi produksi sebelum semua integrasi langsung lolos.
