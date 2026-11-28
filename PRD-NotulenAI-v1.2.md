# PRD NotulenAI

**Versi:** 1.2 — Revisi Pasca-Implementasi (kode acuan `v1.2.0`)  
**Tanggal:** 28 November 2026  
**Status:** Spesifikasi produk aktual setelah revisi implementasi  
**Platform:** Web App Google Apps Script (`HtmlService`, runtime V8), Google Sheets, Google Drive, Google Docs, dan layanan AI multi-provider (`Router BangunWeb / OpenAI-compatible`, `Google Gemini`, `Groq`)  
**Bahasa antarmuka:** Indonesia

---

## 1. Ringkasan produk

**NotulenAI** adalah aplikasi web internal organisasi berbasis Google Apps Script (GAS) yang mengubah rekaman audio/video maupun rekaman mikrofon langsung dari browser menjadi transkrip bertimestamp yang wajib diperiksa manusia, lalu menyusunnya menjadi notulen resmi sesuai template Google Docs serta menyediakan ekspor PDF dan DOCX.

Pengguna memiliki dua jalur input utama pada halaman **Transkripsi baru**:

1. **Upload File Audio/Video** dari perangkat (drag and drop atau file picker), ditambah opsi impor langsung dari **tautan Google Drive** atau **Google Picker** (opsional jika dikonfigurasi).
2. **Rekam Langsung dari Perangkat** melalui mikrofon browser dengan timer aktif, meter level suara, jeda/lanjut, perlindungan checkpoint lokal di IndexedDB, pemutar pratinjau, dan unduhan salinan sebelum diunggah.

**Prinsip inti yang ditegakkan di server dan UI:**
- **Review manusia wajib sebelum penyusunan notulen:** fungsi penyusunan notulen (`formatJob`) ditolak server apabila revisi transkrip terbaru belum berstatus `REVIEWED`.
- **Tanpa fabrikasi fakta:** AI hanya mengolah fakta dari transkrip terverifikasi serta metadata rapat yang dikonfirmasi, menyertakan bukti `segmentIds`, menandai field tanpa sumber sebagai `null` (ditampilkan `Tidak disebutkan`), dan menjalankan tahap verifikasi terpisah (`VERIFY`) sebelum dokumen diterbitkan.
- **Satu pintu autentikasi & kontrol akses penuh:** setelah revisi pasca-v1.2, aplikasi tidak lagi bergantung pada `Session.getActiveUser()` bagi pengunjung web app. Setiap akses API (selain `login`/`logout`) wajib membawa token sesi HMAC-SHA256 yang diverifikasi server.

### 1.1 Ringkasan revisi dari draf perencanaan v1.2 ke kondisi aplikasi sekarang

Tabel berikut mencatat perbedaan utama antara draf perencanaan `PRD v1.2` (26 November 2026) dan kondisi aplikasi aktual pada kode sumber saat ini (`28 November 2026`):

| Area | Draf Perencanaan v1.2 (26 Nov 2026) | Kondisi Aplikasi Sekarang (Pasca-Revisi) |
|---|---|---|
| Autentikasi & sesi pengguna | Mengandalkan identitas Google Workspace dari `Session.getActiveUser()` pada web app | **Login mandiri Email + Password** (`#loginScreen`), hashing 200 iterasi HMAC-SHA256 + salt per akun di Script Properties, token sesi HMAC-SHA256 berlaku 12 jam di `sessionStorage`, lockout 5x gagal/15 menit, dan revokasi sesi instan (`REV_<email>`) |
| UI navigasi & profil | Langsung masuk ke workspace; menu Pengaturan tampil untuk semua pengguna (panel admin saja yang disembunyikan) | Layar login terpisah; Topbar menampilkan status koneksi, avatar, email, label peran, dan tombol **Logout**; sidebar menampilkan tombol **Keluar**; menu **Pengaturan** (`#navSettings`) disembunyikan dan diblokir navigasinya untuk selain `ADMIN` |
| Manajemen akun oleh Admin | Tambah/edit email, peran, dan status aktif | Khusus `ADMIN`: tambah akun, ubah peran/status aktif, atur/reset password (8–128 karakter), generator password acak 12 karakter, toggle lihat password, serta badge `Password aktif` / `Belum ada password` |
| Penyedia AI (LLM & Transkripsi) | Gemini sebagai provider tunggal awal | **Orkestrasi 3 provider + failover otomatis + smart cooldown**: prioritas `ROUTER` (BangunWeb / OpenAI-compatible) → `GEMINI` → `GROQ`. Berlaku untuk transkripsi audio dan seluruh tahap LLM JSON (`map`, `write`, `regenerate`, `verify`) |
| Ketahanan izin Google Drive | Pemanggilan `addViewer`/`addEditor`/`getAccess` langsung tanpa penangkap khusus | Ditambah `shareSafe_()`, `hasDriveAccess_()`, dan deteksi error permission di `db_()`/`root_()` dengan pesan instruktif `Execute as: Me`; kegagalan share dicatat di `AuditLog` (`DRIVE_SHARE_SKIPPED`) tanpa menggagalkan job |
| Normalisasi media (FFmpeg WASM) | Rencana opsi FFmpeg WASM atau Cloud Run Converter; target profil 16–24 kHz, 32–64 kbps | Implementasi **FFmpeg WASM single-thread di browser** menggunakan `@ffmpeg/ffmpeg@0.12.10` UMD + `@ffmpeg/core@0.12.6` **ESM** (tanpa `SharedArrayBuffer`), ekstraksi `0:a:0` ke OGG Opus mono 24 kHz 48 kbps; Cloud Run Converter belum disertakan |
| Pemecahan audio & speaker | Rencana pemotongan dengan overlap dan pembersihan overlap | Pemotongan berurutan per 10 menit (600 dtk) **tanpa overlap**; label pembicara diberi prefiks per bagian (`Bagian {n} · {speaker}`) tanpa penyamaan speaker otomatis lintas bagian |
| Model data Google Sheets | Dirancang 9 sheet (`Users`, `Jobs`, `MediaFiles`, `RecordingSessions`, `WorkItems`, `Templates`, `Outputs`, `AuditLog`, `Settings`) | Disederhanakan menjadi **4 sheet** (`Jobs`, `Templates`, `Users`, `AuditLog`); detail parts, lease, attempts, schema snapshot, dan riwayat output disimpan dalam `payload` JSON kolom `Jobs` |
| Status & tahap job | Status memasukkan `PREPARING`, `CONVERTING`, `TRANSCRIBED`; penerbitan berada di `FORMATTED_PREVIEW` → `COMPLETED` | Status job aktual: `DRAFT → UPLOADING → QUEUED → TRANSCRIBING → IN_REVIEW → REVIEWED → FORMATTING → FORMATTED_PREVIEW → PUBLISHING → COMPLETED` (plus `NEEDS_ATTENTION`, `CANCELED`, `DELETE_PENDING`, `DELETED`) |
| Visualisasi & tema UI | Terang minimalis formal | Bootstrap 5.3.3 + **Chart.js 4.4.8** (grafik donat status pekerjaan), **mode terang & gelap** (`notulenai-theme`), modal pratinjau dokumen (`#documentDialog`), paginasi review 40 segmen/halaman |
| Pengujian otomatis lokal | Rencana gerbang rilis | `npm.cmd run check` (`scripts/check.cjs`) + **58/58 unit test otomatis lulus** (42 backend test + 16 frontend JSDOM/fake-indexeddb test) |

---

## 2. Masalah, tujuan, dan ukuran keberhasilan

Pembuatan notulen manual memakan waktu, transkrip mentah sering keliru pada istilah teknis atau nama peserta, format dokumen berbeda-beda antarunit, dan notulis membutuhkan perekam terintegrasi tanpa aplikasi tambahan.

### 2.1 Tujuan produk

- Menyediakan input media fleksibel melalui upload file, tautan/Picker Drive, maupun rekam mikrofon langsung di browser.
- Memproses audio/video besar di sisi klien melalui ekstraksi audio dan pemecahan bagian sebelum diunggah secara resumable langsung ke Drive.
- Menghasilkan transkrip bertimestamp dengan ketahanan multi-provider AI (failover otomatis dan cooldown) agar antrean tidak macet akibat limit atau gangguan salah satu penyedia.
- Memastikan seluruh transkrip diperiksa dan disetujui manusia terlebih dahulu sebelum AI menyusun draft notulen terstruktur.
- Mengisi template Google Docs secara aman sambil mempertahankan gaya dokumen, memvalidasi kelengkapan/bukti segmen, dan mengekspor PDF serta DOCX.
- Menjaga kerahasiaan data melalui autentikasi berbasis password & token HMAC-SHA256, pemisahan akses job per pemilik, redaksi log/error, dan siklus retensi/penghapusan permanen.

### 2.2 Ukuran keberhasilan (target pengujian UAT & operasional)

| Metrik | Target dan cara ukur | Status verifikasi saat ini |
|---|---|---|
| Penghematan waktu | Minimal 60% lebih cepat dibanding pencatatan manual pada UAT | Menunggu UAT pada deployment live |
| Akurasi transkrip | WER maksimal 15% pada kumpulan uji audio bahasa Indonesia jernih beracuan | Menunggu benchmark live terhadap Router/Gemini/Groq |
| Waktu transkripsi | Rata-rata maksimal 0,5x durasi media (di luar upload dan antrean) | Menunggu benchmark live (dibatasi runtime trigger GAS) |
| Keterisian template | Minimal 80% field yang informasinya tersedia di transkrip dapat dipakai tanpa koreksi isi | Menunggu UAT dengan template organisasi |
| Keandalan job | Kurang dari 3% job gagal tanpa jalur pemulihan | Logika retry/backoff/checkpoint & failover teruji di 42 tes backend; perlu uji live |
| Keberhasilan rekam | Minimal 95% sesi uji perangkat terdukung menghasilkan audio dapat diputar dan diunggah | Timer, persetujuan, dan IndexedDB teruji di JSDOM; perlu uji perangkat nyata |
| Kepuasan pengguna | CSAT minimal 4 dari 5 pada UAT | Menunggu UAT minimal 5 notulis |

> [!NOTE]
> Target kualitas AI, WER, dan kecepatan merupakan sasaran evaluasi operasional pada deployment nyata, bukan jaminan untuk semua kualitas rekaman, mikrofon, atau kondisi jaringan.

---

## 3. Pengguna, autentikasi, dan hak akses

### 3.1 Mekanisme autentikasi dan manajemen sesi

Aplikasi memakai **autentikasi mandiri berbasis email + password** yang dijalankan di atas Google Apps Script Web App (`Execute as: Me`):

- **Layar Login (`#loginScreen`):** Pengguna yang belum memiliki token valid di `sessionStorage` (`notulenai-token`) hanya melihat layar login (email, password dengan toggle lihat/sembunyi, serta tombol tema terang/gelap). Workspace (`#appLayout`) tersembunyi.
- **Endpoint publik terbatas:** Fungsi `api(action, input)` hanya membuka `login` dan `logout` tanpa token; 25 aksi lainnya wajib melewati `actor_(token)` → `verifyToken_(token)`.
- **Penyimpanan password aman:** Password di-hash menggunakan **200 iterasi HMAC-SHA256** dengan **salt UUID unik** per pengguna (`hashPassword_`) dan dibandingkan dengan fungsi waktu-konstan (`safeEquals_`). Hash dan salt disimpan di `ScriptProperties` (`PWD_<email>`), **tidak pernah** disimpan di sheet `Users` atau dikirim ke browser.
- **Token sesi HMAC-SHA256:** Token berformat `<base64url(payload)>.<base64url(signature)>` ditandatangani menggunakan `SESSION_SECRET` (64 karakter acak yang dibuat otomatis saat setup). Payload memuat `{e: email, r: role, i: issuedAt, x: expiresAt}` dengan masa berlaku **12 jam** (`12 * 3600000` ms).
- **Perlindungan brute-force:** Lima kali percobaan login gagal mengunci akun selama **15 menit** (`LOCK_<email>` di `ScriptProperties`) dan dicatat ke `AuditLog` (`LOGIN_FAILED`: `BAD_CREDENTIALS` atau `LOCKED`). Penguncian terhapus otomatis saat login berhasil atau password direset oleh Admin Sistem.
- **Revokasi sesi instan:** Logout (`logout_`), perubahan password, perubahan peran, atau penonaktifan akun oleh Admin mencatat timestamp revokasi pada `REV_<email>` (`ScriptProperties`) dan `rev_<email>` (`CacheService`, TTL 6 jam / 21.600 detik). Token dengan `issuedAt < rev` langsung ditolak oleh `verifyToken_()`. Jika Admin Sistem mengubah password miliknya sendiri, backend mengembalikan token baru agar sesinya tidak terputus.
- **Bootstrap admin awal:** Fungsi `setupAppEnvironment()` hanya dapat dijalankan dari editor Apps Script oleh akun operasional (`Session.getActiveUser().getEmail() === Session.getEffectiveUser().getEmail()`). Jika admin operasional belum memiliki password, dibuatkan password acak 12 karakter (kombinasi huruf kapital, huruf kecil, dan angka) yang tampil **sekali saja** pada Execution log.

### 3.2 Peran dan matriks kewenangan

| Peran | Label Antarmuka | Kewenangan & Batasan Aktual |
|---|---|---|
| `USER` | Pengguna | Membuat dan mengelola job miliknya sendiri (upload, impor Drive, rekam, review, pilih template, preview, publish, hapus job); melihat template `ORG` dan template `PRIVATE` miliknya; **tidak** dapat membuat/mengubah template maupun membuka halaman Pengaturan |
| `TEMPLATE_ADMIN` | Admin Template | Seluruh hak `USER`, ditambah mendaftarkan/mengedit/menghapus template miliknya sendiri (serta melihat skema placeholder dan mengatur visibilitas `PRIVATE`/`ORG`, status wajib, dan instruksi field); **tidak** dapat mengedit/menghapus template milik pengguna lain dan **tidak** dapat mengakses menu Pengaturan |
| `ADMIN` | Admin Sistem | Seluruh hak `TEMPLATE_ADMIN` (termasuk mengedit/menghapus template siapa saja), ditambah akses penuh menu **Pengaturan**: mengatur model Gemini & retensi, serta membuat/mengedit akun, hak akses, status aktif, dan password seluruh pengguna. **Tetap tidak** dapat membaca transkrip/job milik pengguna lain lewat API aplikasi |
| Pembaca hasil (Google Drive) | — | Pengguna eksternal aplikasi yang menerima izin berbagi dokumen final secara eksplisit di Google Docs/Drive; tidak memperoleh akses ke dashboard aplikasi, media mentah, atau transkrip |

**Perlindungan akses di server & ketahanan Drive:**
- Setiap pembacaan/mutasi job (`readJob_`, `getJob_`, `mutate_`, `getMedia_`, `getRawSegment_`) memeriksa `r.owner === actor.email`. Mengetahui `job_id` tidak memberikan akses ke job orang lain.
- `ADMIN_EMAIL` (akun operasional) tidak dapat dinonaktifkan atau diturunkan perannya dari `ADMIN` melalui `saveUser_`.
- Jika pembagian folder/dokumen Drive kepada pemilik job (`shareSafe_`) ditolak kebijakan domain/Drive, proses job **tidak gagal**; sistem mencatat `DRIVE_SHARE_SKIPPED` di `AuditLog` sementara akun operasional tetap menyimpan berkas dengan aman.

---

## 4. Ruang lingkup dan asumsi aktual

### 4.1 Sudah diimplementasikan (versi 1.2.0 saat ini)

- **Autentikasi & manajemen pengguna:** Login/logout email+password, token HMAC-SHA256 12 jam, lockout 5x/15 mnt, revokasi sesi, manajemen pengguna & password acak oleh Admin Sistem.
- **Input media:** Upload file audio/video (drag and drop & file picker), impor tautan Google Drive (maks 10 menit / 24 MB), Google Picker opsional (OAuth GIS scope `drive.file`), dan rekam langsung melalui mikrofon browser (`getUserMedia` + `MediaRecorder`).
- **Ketahanan rekaman lokal:** Checkpoint per 5 detik ke IndexedDB (`notulenai-private-v1`) terisolasi per email akun, deteksi suara sangat pelan (> 10 dtk), Screen Wake Lock (jika didukung browser), pemutar pratinjau, unduh salinan, dan pemulihan sesi terputus.
- **Normalisasi & upload:** Native pass-through untuk audio pendek yang kompatibel (≤ 10 mnt & ≤ 24 MB) serta konversi + pemecahan audio otomatis 10 menit di browser via FFmpeg WASM single-thread ESM; upload resumable langsung ke Drive per chunk 8 MB dengan verifikasi SHA-256 dan jeda/lanjut/batal.
- **Antrean & orkestrasi AI:** Worker `dispatchJobs` via trigger 1 menit, lease 8 menit, retry maksimal 3 kali dengan backoff eksponensial, checkpoint persisten, serta orkestrasi 3 provider AI (`ROUTER` → `GEMINI` → `GROQ`) dengan failover otomatis dan smart cooldown.
- **Review transkrip:** Editor segmen berpaginasi 40 segmen/halaman, edit teks & pembicara, ganti nama pembicara global, cari/ganti semua, gabung/pisah/hapus segmen, pulihkan teks asli (`getRawSegment`), lompat ke `[tidak jelas]`, pemutar audio per bagian (`getMedia`), ekspor `.txt`, autosave debounce 3,5 detik dengan revisi optimistis & deteksi konflik antartab, serta gerbang persetujuan `REVIEWED` dan pencabutan `reopenReview`.
- **Template & penyusunan notulen:** Registry template Google Docs berplaceholder (`{{field}}` dan baris tabel berulang `{{grup.kolom}}`), validasi skema & versi, penyusunan map-reduce untuk > 250 segmen, verifier AI pada tick terpisah, editor preview terstruktur (teks, daftar baris, tabel tambah/hapus baris), tautan bukti `↗ MM:SS`, regenerasi per field, pratinjau dokumen dalam dialog, serta penerbitan Google Docs, PDF, dan DOCX ber-checkpoint.
- **Operasional & retensi:** Dashboard ringkasan dengan grafik Chart.js, riwayat dengan pencarian & filter status, mode terang/gelap, retensi terjadwal (default 90 hari), penghapusan permanen Drive, opsi mempertahankan hasil di `Arsip Hasil`, serta pembersihan file provider AI.

### 4.2 Di luar cakupan versi saat ini (pasca-MVP)

- Penggabungan banyak file media dalam satu job dan offset timestamp kumulatif lintas file.
- Pemecahan audio dengan **overlap** waktu dan penyamaan otomatis identitas pembicara (*cross-chunk speaker diarization*).
- Converter Service eksternal berbasis Cloud Run atau worker eksternal di luar Google Apps Script.
- Template tanpa placeholder, placeholder pada header/footer Google Docs, tabel bersarang (*nested table*), Google Docs multi-tab, serta penyisipan gambar/tanda tangan dinamis.
- Sinkronisasi penuh highlight karaoke antara pemutar audio dan transkrip, serta ekspor format `.srt`/`.vtt`.
- Perekaman kamera/video, perekaman audio sistem/tab rapat daring (Zoom/Meet), transkripsi streaming real-time, bot rapat, dan integrasi Google Calendar/Meet/Tasks/email notifikasi.
- Fitur "Lupa password / reset mandiri via email" oleh pengguna (saat ini reset password dilakukan oleh Admin Sistem).

### 4.3 Asumsi deployment dan operasional aktual

- **Satu deployment untuk satu organisasi/instansi:** Database Sheets dan folder Drive dimiliki dan dikelola oleh satu akun operasional (`ADMIN_EMAIL`).
- **Mode deployment Web App wajib `"Execute as: Me"`:** Agar backend dapat mengakses Sheets, Drive, Script Properties, dan melakukan panggilan AI lintas pengguna yang login melalui autentikasi aplikasi.
- **Identitas pengguna berasal dari akun terdaftar di `Users` + password di `ScriptProperties`:** Pengunjung web app tidak lagi wajib memakai `Session.getActiveUser()`, sehingga akses dapat diatur eksplisit oleh Admin Sistem.
- **Minimal satu provider AI terkonfigurasi:** Setidaknya satu dari `ROUTER_API_KEY`, `GEMINI_API_KEY`, atau `GROQ_API_KEY` harus diisi di `ScriptProperties`. (Catatan antarmuka: pesan toast/bantuan di UI masih menyebut `GEMINI_API_KEY` sebagai contoh utama, tetapi validasi server dan `bootstrap` menerima salah satu dari ketiganya).
- **Keterbatasan klien & jaringan:** Browser modern berbasis HTTPS dengan akses CDN (`cdn.jsdelivr.net` untuk Bootstrap, Chart.js, dan FFmpeg WASM; ditambah `accounts.google.com`/`apis.google.com` jika Google Picker diaktifkan) serta kebijakan CORS yang mengizinkan `PUT` langsung ke sesi resumable Drive dari origin `HtmlService`.

---

## 5. Alur pengguna

### 5.1 Alur autentikasi dan akses

1. Pengguna membuka URL deployment `/exec`. Jika belum memiliki token di `sessionStorage`, layar **Login** tampil.
2. Pengguna memasukkan **Email** dan **Password** (dapat memeriksa isi password dengan tombol **Lihat** atau mengganti tema terang/gelap).
3. Server memverifikasi status aktif di sheet `Users`, status penguncian (`LOCK_<email>`), dan kecocokan hash password (`PWD_<email>`).
4. Jika valid, server menerbitkan token HMAC-SHA256 berumur 12 jam; klien menyimpan token di `sessionStorage` dan memuat `bootstrap` (daftar job milik sendiri, template yang berhak diakses, pengaturan publik, serta daftar user jika `ADMIN`).
5. Untuk keluar, pengguna menekan **Logout** di topbar atau **Keluar** di sidebar; token dicabut di server (`REV_<email>`) dan dibersihkan dari browser.

### 5.2 Alur upload file dan impor Google Drive

1. Pengguna memilih **Transkripsi baru** → **Upload File Audio/Video**.
2. Pengguna memilih satu file dari perangkat (klik atau drag and drop), menempel tautan Google Drive, atau menekan **Pilih** (jika Google Picker aktif).
3. Untuk file lokal: sistem memeriksa ukuran (≤ 2 GB), membaca durasi/audio secara native atau melalui probe FFmpeg WASM, lalu menampilkan pemutar pratinjau. Untuk impor Drive: pengguna memasukkan perkiraan durasi (maksimal 10 menit / 24 MB), dan akses serta MIME diverifikasi server.
4. Pengguna mengisi metadata: **Judul rapat** (wajib), **Tanggal rapat**, **Bahasa**, **Nama peserta** (opsional), **Istilah khusus/glosarium** (opsional), dan mencentang persetujuan hak rekam serta pemrosesan AI.
5. Saat **Upload & mulai transkripsi** ditekan:
   - Untuk file lokal: jika audio kompatibel ≤ 10 menit dan ≤ 24 MB, diunggah langsung; selain itu diekstrak dan dipecah oleh FFmpeg WASM menjadi bagian OGG Opus maksimal 10 menit. Setiap bagian dihitung fingerprint SHA-256 dan diunggah langsung per chunk 8 MB ke URI resumable Drive dengan dukungan jeda/lanjut/batal dan retry otomatis.
   - Untuk Drive: server menyalin file ke folder job setelah verifikasi akses dan batas.
6. Setelah seluruh bagian terverifikasi (`finishUpload`), `queueJob` memindahkan status job ke `QUEUED`. Pengguna boleh menutup tab.

### 5.3 Alur rekam langsung dari perangkat

1. Pengguna memilih **Transkripsi baru** → **Rekam Langsung dari Perangkat**.
2. Pengguna meninjau peringatan menjaga halaman tetap terbuka/tidak mengunci layar (rekaman hanya menangkap mikrofon, bukan audio sistem rapat), lalu mencentang persetujuan pada panel Informasi Rapat.
3. Pengguna menekan **Aktifkan mikrofon** dan memberi izin browser. Daftar input audio dan meter level suara (`levelMeter`) aktif; jika suara sangat pelan > 10 detik muncul petunjuk memeriksa mikrofon.
4. Pengguna menekan **Mulai rekam**. Sistem memilih MIME runtime terbaik (`audio/webm;codecs=opus`, `audio/mp4`, `audio/ogg;codecs=opus`, atau `audio/webm`), membuat sesi di IndexedDB (`notulenai-private-v1`) bila tersedia, dan menyimpan potongan setiap 5 detik.
5. Selama merekam, timer hanya menghitung durasi aktif; pengguna dapat menekan **Jeda**, **Lanjutkan**, atau **Hentikan**. (Perekaman otomatis berhenti jika mencapai 180 menit, mikrofon terputus, atau penyimpanan lokal penuh/gagal).
6. Setelah berhenti, mikrofon dilepaskan, dan file tampil di kartu **Media terpilih** lengkap dengan pemutar, durasi, ukuran, serta tombol **Unduh rekaman**.
7. Bila terjadi refresh/crash saat rekaman, saat aplikasi dibuka kembali oleh akun yang sama, panel **Rekaman lokal ditemukan** menawarkan **Pulihkan** (dirakit berurutan setelah validasi urutan chunk) atau **Hapus lokal**.
8. Pengguna melengkapi metadata dan menekan **Upload & mulai transkripsi**; setelah upload terverifikasi, rekaman lokal untuk sesi tersebut otomatis dibersihkan.

### 5.4 Alur pemrosesan, review, penyusunan notulen, dan penerbitan

1. **Antrean & Transkripsi (`QUEUED` → `TRANSCRIBING`):** Trigger 1 menit menjalankan `dispatchJobs`, mengklaim 1 job/tick dengan lease 8 menit, memanggil `ROUTER` → `GEMINI` → `GROQ` (dengan fallback & cooldown), dan menyimpan transkrip per bagian (`part_*.json`). Setelah semua bagian selesai, `assemble_()` menggabungkan segmen dengan offset waktu dan memindahkan status ke `IN_REVIEW`.
2. **Review Wajib (`IN_REVIEW` → `REVIEWED`):** Pengguna memutar audio per bagian atau klik timestamp segmen, mengoreksi teks dan nama pembicara, menggunakan cari/ganti atau gabung/pisah/hapus/pulihkan teks asli. Autosave berjalan dengan debounce 3,5 detik dan revisi optimistis. Setelah selesai, pengguna menekan **Selesai review** untuk mengunci versi (`REVIEWED`).
3. **Penyusunan & Verifikasi AI (`REVIEWED` → `FORMATTING` → `FORMATTED_PREVIEW`):** Pengguna memilih template, gaya (`Formal`/`Semi-formal`), dan tingkat detail (`standar`/`ringkas`/`rinci`), lalu menekan **Rapikan jadi notulen**. Bila > 250 segmen, worker memetakan catatan per 250 segmen (`SUMMARIZE`), menyusun JSON (`WRITE`), lalu memverifikasi fakta pada tick terpisah (`VERIFY`) sebelum masuk `FORMATTED_PREVIEW`.
4. **Preview, Koreksi & Penerbitan (`FORMATTED_PREVIEW` → `PUBLISHING` → `COMPLETED`):** Pengguna memeriksa isi tiap field/list/tabel, meninjau penanda `⚠`, mengeklik bukti `↗ MM:SS`, mengedit manual atau meregenerasi per field (`REGENERATE` + `VERIFY`), mencentang konfirmasi pemeriksaan, lalu menekan **Buat dokumen final**. Worker menyalin template, mengisi placeholder/tabel ber-checkpoint, mengekspor PDF dan DOCX, dan membagikannya kepada pemilik job.
5. **Revisi Ulang:** Membuka kembali review (`reopenReview`) mengembalikan job ke `IN_REVIEW`, mencabut persetujuan, menghapus pointer preview aktif, dan menandai output terdahulu sebagai `Versi terdahulu` (`stale: true`).

---

## 6. Persyaratan fungsional (Status aktual)

Prioritas: `Must` = wajib MVP; `Should` = nilai tambah prioritas kedua. Status: **Terimplementasi** (ada di kode dan lolos uji unit/sintaks lokal) atau **Belum / Pasca-MVP**.

### 6.1 Autentikasi dan kontrol akses

| ID | Kebutuhan | Prioritas | Status Aktual |
|---|---|---|---|
| AUTH-01 | Layar login email & password sebelum mengakses workspace; seluruh endpoint kecuali `login`/`logout` wajib terautentikasi token | Must | **Terimplementasi** |
| AUTH-02 | Hashing password HMAC-SHA256 beriterasi (200x) dengan salt unik di `ScriptProperties`; tidak disimpan di sheet `Users` | Must | **Terimplementasi** |
| AUTH-03 | Token sesi HMAC-SHA256 bertanda tangan `SESSION_SECRET`, kedaluwarsa 12 jam, disimpan di `sessionStorage` | Must | **Terimplementasi** |
| AUTH-04 | Penguncian akun otomatis selama 15 menit setelah 5 kali gagal login berturut-turut dan pencatatan di `AuditLog` | Must | **Terimplementasi** |
| AUTH-05 | Revokasi token instan saat logout, ganti password, ganti peran, atau penonaktifan akun | Must | **Terimplementasi** |
| AUTH-06 | Bootstrap admin operasional aman lewat `setupAppEnvironment()` dengan password awal sekali tampil di log | Must | **Terimplementasi** |
| AUTH-07 | Menu Pengaturan & manajemen akun/password dibatasi khusus peran `ADMIN` di UI dan server | Must | **Terimplementasi** |
| AUTH-08 | Pemeriksaan kepemilikan job (`r.owner === actor.email`) pada seluruh pembacaan/mutasi/unduhan/penghapusan | Must | **Terimplementasi** |
| AUTH-09 | Ketahanan terhadap penolakan share Drive (`shareSafe_`) dan pesan deployment `Execute as: Me` | Must | **Terimplementasi** |

### 6.2 Input dan upload

| ID | Kebutuhan | Prioritas | Status Aktual |
|---|---|---|---|
| IN-01 | Pilihan setara **Upload File Audio/Video** dan **Rekam Langsung dari Perangkat** di halaman Transkripsi baru | Must | **Terimplementasi** |
| IN-02 | Dropzone drag and drop & input file menerima `audio/*`, `video/*`, dan ekstensi media tambahan (`.mkv`, `.avi`, `.wmv`, `.mts`, dll.) | Must | **Terimplementasi** |
| IN-03 | Impor tautan Google Drive (validasi akses pengguna & operasional, maks 10 mnt / 24 MB) serta Google Picker opsional | Must | **Terimplementasi** |
| IN-04 | Validasi ukuran (≤ 2 GB), durasi (≤ 180 mnt), dan jalur audio via native probe atau FFmpeg WASM probe | Must | **Terimplementasi** |
| IN-05 | Input metadata rapat: judul wajib (≤ 160), tanggal, bahasa, peserta (≤ 4000), glosarium (≤ 4000), dan persetujuan | Must | **Terimplementasi** |
| IN-06 | Tampilan progres konversi/upload, kecepatan, estimasi sisa waktu, tombol jeda, lanjut, dan batal | Must | **Terimplementasi** |
| IN-07 | Upload resumable langsung browser ke URI Google Drive per chunk 8 MB (tanpa kirim biner via `google.script.run` dan tanpa kirim token OAuth admin ke klien) | Must | **Terimplementasi** (CORS perlu uji live) |
| IN-08 | Verifikasi ukuran, folder, dan MIME di `finishUpload_`; idempotensi `queueJob_` mencegah duplikasi job | Must | **Terimplementasi** |
| IN-09 | Resume upload setelah gangguan/refresh dengan pengecekan `uploadOffset_` dan verifikasi fingerprint SHA-256 saat memilih ulang file | Must | **Terimplementasi** |
| IN-10 | Multi-file dalam satu job dengan pengaturan urutan serta offset kumulatif | Should | **Pasca-MVP** |

### 6.3 Rekam langsung dari perangkat

| ID | Kebutuhan | Prioritas | Status Aktual |
|---|---|---|---|
| REC-01 | Rekam audio via `getUserMedia` (`echoCancellation`, `noiseSuppression`) dan `MediaRecorder` | Must | **Terimplementasi** |
| REC-02 | Izin mikrofon hanya diminta setelah aksi tombol **Aktifkan mikrofon**; tidak otomatis merekam | Must | **Terimplementasi** |
| REC-03 | Wajib mencentang persetujuan hak merekam dan pemrosesan AI sebelum `MediaRecorder` dapat dimulai | Must | **Terimplementasi** |
| REC-04 | Pemilihan perangkat input mikrofon, status aktif, dan meter level suara (`AnalyserNode`) | Must | **Terimplementasi** |
| REC-05 | Kontrol **Mulai rekam**, **Jeda/Lanjutkan**, dan **Hentikan** mengikuti state `MediaRecorder` | Must | **Terimplementasi** |
| REC-06 | Timer hanya menghitung durasi audio aktif, tidak menjumlahkan waktu jeda | Must | **Terimplementasi** |
| REC-07 | Deteksi MIME runtime: `audio/webm;codecs=opus`, `audio/mp4`, `audio/ogg;codecs=opus`, `audio/webm` (64 kbps) | Must | **Terimplementasi** |
| REC-08 | Pemutar pratinjau hasil rekam dan tombol **Unduh rekaman** dengan ekstensi sesuai MIME aktual | Must | **Terimplementasi** |
| REC-09 | Integrasi langsung hasil rekam ke pipeline upload/transkripsi tanpa unggah ulang dari folder perangkat | Must | **Terimplementasi** |
| REC-10 | Konfirmasi sebelum mengganti media pilihan atau menghapus salinan lokal yang belum diunggah | Must | **Terimplementasi** |
| REC-11 | Checkpoint bagian rekaman tiap ~5 detik ke IndexedDB (`notulenai-private-v1`) terisolasi per email akun | Must | **Terimplementasi** |
| REC-12 | Penawaran pemulihan saat aplikasi dibuka kembali beserta validasi urutan chunk beruntun dan badge hasil pemulihan | Must | **Terimplementasi** |
| REC-13 | Deteksi penyimpanan lokal tidak tersedia (konfirmasi rekam di memori) atau penuh/gagal (hentikan rekam terkontrol agar bisa diunduh) | Must | **Terimplementasi** |
| REC-14 | Pesan error spesifik untuk `NotAllowedError`, `NotFoundError`, `NotReadableError`, `OverconstrainedError`, `track.onended`, dan `recorder.onerror` | Must | **Terimplementasi** |
| REC-15 | Pesan panduan saat API rekam tidak didukung browser sambil tetap menyediakan jalur upload | Must | **Terimplementasi** |
| REC-16 | Pelepasan seluruh track mikrofon, animasi meter, dan `AudioContext` setelah berhenti atau berpindah halaman | Must | **Terimplementasi** |
| REC-17 | Deteksi koneksi offline (`window` `offline`/`online`) selama rekaman berjalan; upload menunggu koneksi | Should | **Terimplementasi** (rekam offline bergantung cache/halaman aktif) |
| REC-18 | Peringatan suara sangat pelan jika level ≤ 3 selama > 10 detik tanpa memblokir rekaman | Should | **Terimplementasi** |
| REC-19 | Permintaan `navigator.wakeLock.request('screen')` dengan catatan perubahan visibilitas tab | Should | **Terimplementasi** |

### 6.4 Dukungan format dan normalisasi media

- **Jalur native langsung (bypass FFmpeg):** Hanya untuk file audio (`mpeg`, `mp3`, `wav`, `x-wav`, `mp4`, `aac`, `ogg`, `flac`, `webm`) berdurasi ≤ 10 menit (600 dtk) dan berukuran ≤ 24 MB.
- **Konversi & ekstraksi audio di browser:** Seluruh file video dan media > 10 menit atau > 24 MB diproses dengan `@ffmpeg/ffmpeg@0.12.10` UMD + `@ffmpeg/core@0.12.6` **ESM** (single-thread, tanpa `SharedArrayBuffer`) menggunakan argumen `-map 0:a:0 -vn -ac 1 -ar 24000 -c:a libopus -b:a 48k` menjadi potongan `.ogg` maksimal 10 menit per bagian (maksimal 20 bagian).
- **Keterbatasan aktual:** Kemampuan decoding bergantung pada build FFmpeg WASM dan memori browser perangkat; layanan konversi sisi server (Cloud Run) belum tersedia pada versi ini.

### 6.5 Transkripsi dan orkestrasi multi-provider AI

| ID | Kebutuhan | Prioritas | Status Aktual |
|---|---|---|---|
| TR-01 | Transkrip tersusun atas segmen ber-`id`, `start`, `end`, `speaker`, dan `text` | Must | **Terimplementasi** |
| TR-02 | Media panjang dipecah berurutan per 10 menit; `assemble_()` memetakan timestamp ke waktu media asli (`+ p.offset`) | Must | **Terimplementasi** (tanpa overlap) |
| TR-03 | Pembersihan overlap antarpotongan transkrip | Should | **Belum / Pasca-MVP** (potongan tepat batas waktu tanpa overlap) |
| TR-04 | Antrean persisten, checkpoint per bagian, lease 8 mnt, retry maks 3x dengan backoff `2^attempts` menit, dan tombol **Coba lagi** manual | Must | **Terimplementasi** |
| TR-05 | Injeksi glosarium dan nama peserta sebagai konteks prompt (Gemini: JSON string; Whisper: hint prompt maks 400 karakter) tanpa menganggapnya fakta | Must | **Terimplementasi** |
| TR-06 | Penandaan `[tidak jelas]` pada ucapan tidak jelas serta filter pencarian isu pada review | Must | **Terimplementasi** (skor keyakinan per kata tidak ditampilkan) |
| TR-07 | Pelabelan pembicara best effort di Gemini dan default `Pembicara` di Whisper; prefiks `Bagian {n} · {speaker}` saat penggabungan agar tidak salah menyamakan orang antarbagian | Must | **Terimplementasi** |
| TR-08 | Failover otomatis lintas provider AI (`ROUTER` → `GEMINI` → `GROQ`) untuk transkripsi audio dan seluruh operasi LLM JSON | Must | **Terimplementasi** |
| TR-09 | Smart cooldown berbasis `CacheService` (`ai_cool_<id>`) berdasarkan kode HTTP (429/401-403/5xx) dengan pemulihan otomatis saat seluruh provider cooldown | Must | **Terimplementasi** |

### 6.6 Review transkrip

| ID | Kebutuhan | Prioritas | Status Aktual |
|---|---|---|---|
| RV-01 | Edit teks per segmen, edit nama pembicara per segmen, dan **Nama pembicara** (ganti nama global) | Must | **Terimplementasi** |
| RV-02 | Cari/ganti semua (`replaceAll`), gabung berikutnya (`merge`), pisah di posisi kursor (`split`), hapus (`delete`), pulihkan teks asli (`getRawSegment`), lompat ke `[tidak jelas]`, dan ekspor `.txt` | Must | **Terimplementasi** |
| RV-03 | Penyimpanan `transcript_raw.json` terpisah dari `transcript_reviewed.json`; autosave dengan debounce 3,5 detik | Must | **Terimplementasi** |
| RV-04 | Status simpan (`Perubahan belum tersimpan`, `Menyimpan…`, `Tersimpan · revisi N`, `Gagal menyimpan`) hanya menyatakan tersimpan setelah konfirmasi server | Must | **Terimplementasi** |
| RV-05 | Pemutar audio per bagian (`getMedia` base64, tanpa URL publik) dan klik timestamp/bukti untuk melompat & memutar | Must | **Terimplementasi** |
| RV-06 | Tombol **Selesai review** mem-flush edit tertunda, meminta konfirmasi, dan menetapkan `REVIEWED` pada revisi aktif | Must | **Terimplementasi** |
| RV-07 | **Buka kembali review** mencabut `reviewedRevision` dan menandai preview serta output terdahulu `stale: true` | Must | **Terimplementasi** |
| RV-08 | Deteksi konflik revisi antartab di server (`Number(q.revision) !== j.revision`) dan antrean ulang edit lokal (`editSequence`) selama penyimpanan berjalan | Must | **Terimplementasi** |
| RV-09 | Paginasi 40 segmen per halaman pada editor review agar transkrip panjang (hingga 6.000 segmen) tetap responsif | Must | **Terimplementasi** |

### 6.7 Template dan penyusunan notulen

| ID | Kebutuhan | Prioritas | Status Aktual |
|---|---|---|---|
| TP-01 | Pendaftaran template Google Docs berplaceholder; penyimpanan skema & kenaikan versi otomatis tiap pembaruan | Must | **Terimplementasi** |
| TP-02 | Ekstraksi otomatis field placeholder (1–40 field), tipe (`text`/`list`/`table`), kolom tabel, plus pengaturan `Wajib` dan `Instruksi` per field | Must | **Terimplementasi** |
| TP-03 | Dukungan teks, daftar (`agenda`, `pembahasan`, `keputusan`), dan baris tabel berulang (`{{grup.kolom}}`) pada body dokumen | Must | **Terimplementasi** |
| TP-04 | Validasi sintaks placeholder (menolak `#`, `/`, prototype keys, placeholder di header/footer, dan tabel ganda/bersarang) sebelum simpan & terbit | Must | **Terimplementasi** |
| TP-05 | Template bawaan `Notulen Rapat Standar` dibuat otomatis oleh `setupAppEnvironment()` | Must | **Terimplementasi** |
| NT-01 | `formatJob` menegakkan di server bahwa job berstatus `REVIEWED` pada revisi terbaru dan memakai template valid | Must | **Terimplementasi** |
| NT-02 | Sumber fakta hanya transkrip reviewed & metadata terkonfirmasi; pilihan gaya (`formal`/`semi-formal`) dan detail (`ringkas`/`standar`/`rinci`) | Must | **Terimplementasi** |
| NT-03 | Map-reduce otomatis tiap 250 segmen (`notes_*.json`) untuk transkrip panjang agar konteks tidak terpotong | Must | **Terimplementasi** |
| NT-04 | Output JSON terstruktur sesuai skema disertai array `evidence` (`segmentIds`) dan `missing_fields` | Must | **Terimplementasi** |
| NT-05 | Field tanpa sumber bernilai `null` (dirender `Tidak disebutkan` di Docs); penanda `⚠` otomatis untuk field kosong dan butir keputusan/tabel tanpa bukti segmen | Must | **Terimplementasi** |
| NT-06 | Tahap `VERIFY` oleh AI dijalankan pada tick terpisah setelah `WRITE`/`REGENERATE` untuk mendeteksi klaim tak berbukti | Must | **Terimplementasi** |
| NT-07 | Preview terstruktur per field (textarea teks/list & tabel dinamis tambah/hapus baris), tombol **Regenerasi field** dengan instruksi gaya, dan penanda otomatis saat diedit manual | Must | **Terimplementasi** |
| NT-08 | `publish` memvalidasi revisi review, versi preview, konfirmasi manusia, kelengkapan field wajib, dan versi template | Must | **Terimplementasi** |
| NT-09 | Penerbitan dokumen ber-checkpoint (`outputDraftId` → `fillStarted` → `documentFilled` → `pdfId` → `docxId`), mempertahankan gaya teks & aman terhadap karakter `$`/`\` (`literalReplace_`) | Must | **Terimplementasi** |
| NT-10 | Dialog pratinjau langsung Docs/PDF/DOCX (`#documentDialog`) serta penyimpanan riwayat multi-versi `outputs[]` | Must | **Terimplementasi** |

---

## 7. Status dan aturan transisi

### 7.1 Siklus hidup sesi rekaman lokal (klien)

Kontrol sesi rekaman berjalan di sisi browser (`R` di `JavaScript.html`) terpisah dari status job server:
- Keadaan UI perekam: `Belum aktif` → `Mikrofon siap` → `Sedang merekam` ↔ `Dijeda` → `Menyelesaikan rekaman…` → `Rekaman selesai` / `Rekaman terputus`.
- Setelah rekaman selesai dan lolos validasi durasi & ukuran, file masuk ke kartu **Media terpilih** (`S.media`) dengan `recordingId` dan flag `recovered` (bila berasal dari gangguan atau pemulihan IndexedDB), siap diunggah menjadi job baru atau diunduh secara lokal.

### 7.2 Siklus hidup job persisten (server)

**Alur utama:**
`DRAFT` → `UPLOADING` → `QUEUED` → `TRANSCRIBING` → `IN_REVIEW` → `REVIEWED` → `FORMATTING` → `FORMATTED_PREVIEW` → `PUBLISHING` → `COMPLETED`

**Status cabang & pembersihan:**
- `NEEDS_ATTENTION`: terjadi ketika eksekusi gagal 3 kali (`maxAttempts = 3`) atau lease worker kedaluwarsa berulang kali; menyimpan `failedStatus` agar tombol **Coba lagi** (`retryJob`) kembali ke status aman terakhir.
- `CANCELED`: pembatalan eksplisit oleh pemilik (diizinkan selama belum `COMPLETED`, `DELETED`, atau `DELETE_PENDING`); commit worker yang sedang berjalan tidak menimpa status `CANCELED`.
- `DELETE_PENDING` → `DELETED`: antrean penghapusan permanen (manual oleh pemilik dengan opsi `keepOutputs`, atau otomatis oleh `maintenance_()` setelah melewati `RETENTION_DAYS`).

**Stage internal worker (`j.stage`):**
`TRANSCRIBE`, `AI_UPLOAD`, `AI_PROCESSING`, `SUMMARIZE`, `WRITE`, `REGENERATE`, `VERIFY`, `BUILD`.

**Aturan transisi kritis:**
- Impor Google Drive langsung mengubah `DRAFT` → `UPLOADING` lalu setelah `queueJob` menjadi `QUEUED`.
- Maksimal **2 job aktif** (`QUEUED`, `TRANSCRIBING`, `FORMATTING`, `PUBLISHING`) per pengguna ditegakkan pada `createJob_` dan `queueJob_`.
- Kunci idempotensi diterapkan pada `queueJob_` (tidak menggandakan antrean jika sudah `QUEUED`/`TRANSCRIBING`), `publish_` (mengembalikan job tanpa membuat ulang jika sudah `COMPLETED` dan `output` tersedia), serta checkpoint `outputDraftId`/`documentFilled`/`pdfId`/`docxId` pada `buildStep_`.

---

## 8. Spesifikasi antarmuka aktual

Aplikasi memakai **Bootstrap 5.3.3**, **Chart.js 4.4.8**, dan CSS kustom (`Stylesheet.html`) dengan dua tema (**Terang** default dan **Gelap** disimpan di `localStorage` `notulenai-theme`), tata letak responsif (desktop sidebar tetap 246px, tablet 210px, mobile ≤ 650px navigasi horizontal atas).

| Layar / Komponen | Elemen ID / Selector Utama | Fungsi dan Elemen Utama |
|---|---|---|
| **Layar Login** | `#loginScreen`, `#loginForm` | Hero branding, tombol ubah tema (`#loginThemeButton`), input Email & Password, tombol Lihat/Sembunyi password, alert error login, dan catatan kontak Admin Sistem |
| **Topbar & Navigasi** | `.sidebar`, `.topbar`, `#navSettings` | Menu `Ringkasan`, `Riwayat transkripsi`, `Template notulen`, `Pengaturan` (khusus `ADMIN`), tombol `+ Transkripsi baru`, `Ubah tema`, `Keluar` / `Logout`, status koneksi (`#networkDot`, `#networkText`), avatar, email & label peran pengguna aktif |
| **Ringkasan (Beranda)** | `#page-home`, `#stats`, `#statusChart`, `#recentJobs` | Banner sambutan & CTA, 4 kartu statistik (Total transkripsi, Perlu review, Notulen selesai, Durasi media), 4 aktivitas terbaru, grafik donat status pekerjaan (Chart.js), dan ringkasan wawasan status |
| **Transkripsi Baru** | `#page-new`, `#uploadPanel`, `#recordPanel`, `#selectedMedia`, `#recoveryPanel`, `#uploadProgressPanel` | Dua tab setara (Upload vs Rekam), dropzone & input file, tautan Drive & Picker opsional, Studio Rekaman (pilih mikrofon, meter level suara, timer `HH:MM:SS`, status perlindungan lokal, Mulai/Jeda/Hentikan), pemutar pratinjau & unduh rekaman, panel pemulihan IndexedDB, progres konversi/upload (Jeda/Batal), dan panel Metadata + Checkbox Persetujuan |
| **Riwayat Transkripsi** | `#page-history`, `#jobSearch`, `#jobFilter`, `#historyJobs` | Pencarian judul, filter status (`Perlu review`, `Selesai`, `Perlu tindakan`, `Antrean`, `Upload tertunda`), muat ulang, daftar job dengan ikon sumber, tanggal, durasi, dan chip status |
| **Ruang Kerja Notulen** | `#page-job`, `#jobProgress`, `#reviewPanel`, `#formatPanel`, `#previewPanel`, `#outputPanel` | Header & tombol aksi job (Retry/Resume/Reopen/Cancel/Delete), bar progres bagian, toolbar & editor review (pemutar bagian, cari/ganti, ganti nama pembicara, isu berikutnya, ekspor TXT, autosave status, paginasi 40 segmen, aksi segmen), pemilih template/gaya/detail, editor preview terstruktur (teks/list/tabel, penanda `⚠`, bukti `↗ MM:SS`, regenerasi field), dan panel output Docs/PDF/DOCX |
| **Template Notulen** | `#page-templates`, `#templateList`, `#templateForm`, `#schemaEditor` | Daftar template organisasi/pribadi, preview Google Docs, tambah/edit/hapus (khusus `ADMIN`/`TEMPLATE_ADMIN`), analisis placeholder otomatis, pengaturan status Wajib dan Instruksi per field |
| **Pengaturan (Khusus Admin)** | `#page-settings`, `#installationStatus`, `#settingsForm`, `#userList`, `#userForm` | Status instalasi (akun, peran, status AI, model, batas durasi, retensi, lokasi penyimpanan), form pengaturan Model Gemini & Retensi (1–3650 hari), daftar pengguna dengan badge peran/aktif/status password, serta form tambah/edit akun & password dengan generator password acak |
| **Dialog & Umpan Balik** | `#confirmDialog`, `#documentDialog`, `#toast`, `#busy` | Modal konfirmasi aksi sensitif, modal pratinjau iframe Google Docs/Drive PDF/DOCX + tombol unduh, toast notifikasi error/sukses, dan indikator loading server |

**Aksesibilitas & keamanan UI:**
- Seluruh teks pengguna di-render melalui fungsi `esc()` (mencegah XSS pada judul rapat, pembicara, isi transkrip, maupun isi preview).
- Kontrol keyboard didukung penuh pada dropzone (`Enter`/`Space`), form, dan fokus outline terlihat (`outline: 3px solid var(--accent)`).
- Indikator status menggunakan chip berwarna sekaligus label teks eksplisit; elemen dinamis memakai `role="status"`, `aria-live="polite"`, dan `role="meter"`.
- Perlindungan `beforeunload` dan blokir perpindahan halaman mencegah pengguna kehilangan rekaman aktif atau edit yang belum tersimpan.

---

## 9. Arsitektur teknis aktual

### 9.1 Berkas aplikasi dan pembagian komponen

Aplikasi dikemas dalam 4 berkas kode GAS plus manifest, script cek, dan rangkaian uji:

| Berkas | Tanggung Jawab |
|---|---|
| `Kode.gs` (834 baris) | Setup environment, satu pintu `api()`, autentikasi/hashing/token/lockout, akses Sheets/Drive dengan `LockService`, manajemen job & upload resumable, worker `dispatchJobs`, orkestrasi multi-provider AI, parser & pengisian Google Docs template, ekspor PDF/DOCX, dan maintenance retensi |
| `Index.html` (128 baris) | Kerangka HTML5 SPA dengan Bootstrap 5.3.3, Chart.js 4.4.8, layar login, 6 halaman aplikasi, dan dialog modal |
| `Stylesheet.html` (11 baris CSS terkompresi) | Sistem token warna CSS terang/gelap, komponen login, kartu, studio rekam, editor review, dan aturan responsif desktop/tablet/mobile |
| `JavaScript.html` (509 baris) | Manajemen state `S`/`R`/`U`, komunikasi `google.script.run` dengan injeksi `_token`, IndexedDB (`localDb`), `MediaRecorder` + meter audio + Wake Lock, FFmpeg WASM ESM loader & normalizer, uploader chunk 8 MB SHA-256, editor review/preview, dan delegasi event |
| `appsscript.json` | Zona waktu `Asia/Jakarta`, runtime `V8`, `exceptionLogging: NONE`, dan 6 scope OAuth (`drive`, `documents`, `spreadsheets`, `script.external_request`, `script.scriptapp`, `userinfo.email`) |
| `scripts/check.cjs` | Verifikasi statis sintaks V8, manifest, keunikan ID HTML, kecocokan selector DOM, allowlist endpoint, dan konvensi helper privat akhiran `_` |

**Daftar lengkap endpoint `api(action, input)` (27 endpoint):**
- **Publik (2):** `login`, `logout`.
- **Terlindungi token (25):** `bootstrap`, `createJob`, `getJob`, `listJobs`, `beginUpload`, `uploadOffset`, `finishUpload`, `queueJob`, `importDrive`, `saveReview`, `approveReview`, `reopenReview`, `formatJob`, `savePreview`, `regenerateField`, `publish`, `retryJob`, `cancelJob`, `deleteJob`, `saveTemplate`, `deleteTemplate`, `saveUser`, `saveSettings`, `getMedia`, `getRawSegment`.
- Seluruh fungsi helper internal di `Kode.gs` memakai akhiran `_` dan divalidasi oleh `scripts/check.cjs` agar hanya `doGet`, `include`, `api`, `setupAppEnvironment`, dan `dispatchJobs` yang dapat dipanggil dari luar/pemicu GAS.

### 9.2 Upload langsung, Drive, dan Google Picker

- Server (`beginUpload_`) memesan `fileId` via Drive API v3 (`files/generateIds`) dan membuat sesi upload resumable (`uploadType=resumable`) ke folder job. Browser tidak pernah menerima `ScriptApp.getOAuthToken()` akun operasional.
- Browser menghitung fingerprint `size:sha256hex` tiap bagian dan mengunggah chunk **8 MB** (`PUT` dengan header `Content-Range`) langsung ke URL sesi Drive; retry maksimal 3 kali per chunk menggunakan `uploadOffset_`.
- `finishUpload_` memverifikasi ulang `size`, `parents`, dan `mimeType` dari Drive API v3 sebelum menandai bagian siap (`ready: true`).
- **Google Picker (opsional):** Hanya tampil jika `PICKER_API_KEY`, `PICKER_CLIENT_ID`, dan `PICKER_PROJECT_NUMBER` terisi; memakai token Google Identity Services milik pengguna dengan scope `https://www.googleapis.com/auth/drive.file`, lalu file tetap diverifikasi aksesnya oleh server.

### 9.3 Orkestrasi multi-provider AI dan smart cooldown

`Kode.gs` mengabstraksikan 3 penyedia AI melalui `activeProviders_()`, `aiJson_()`, `workStep_()`, dan `openAiTranscribe_()`/`transcribeGemini_()`:

| Prioritas | ID Provider | Properti Konfigurasi | Transkripsi Audio | LLM JSON (Map, Write, Regenerate, Verify) |
|---|---|---|---|---|
| **1** | `ROUTER` (BangunWeb / OpenAI-compatible) | `ROUTER_API_KEY`, `ROUTER_BASE_URL` (default `https://router.bangunweb.com/v1`, wajib HTTPS), `ROUTER_MODEL` (default `gpt-4o-mini`), `ROUTER_WHISPER_MODEL` (default `whisper-large-v3-turbo`) | `POST /audio/transcriptions` (`verbose_json`, `temperature: 0`, bahasa `id`/`en`/auto, prompt hint maks 400 char); speaker default `Pembicara` | `POST /chat/completions` (`json_object`, `temperature: 0.1`, `max_tokens: 8192`) |
| **2** | `GEMINI` (Google AI) | `GEMINI_API_KEY`, `GEMINI_MODEL` (default `gemini-2.5-flash`, dapat diedit Admin di UI) | Resumable upload ke `upload/v1beta/files` + polling state `PROCESSING`/`ACTIVE` + `generateContent` dengan `responseSchema` | `POST v1beta/models/{model}:generateContent` (`responseMimeType: application/json`, `responseSchema` opsional, `maxOutputTokens: 16384`, memfilter part `thought`) |
| **3** | `GROQ` | `GROQ_API_KEY`, base fixed `https://api.groq.com/openai/v1`, `GROQ_MODEL` (default `llama-3.3-70b-versatile`), `GROQ_WHISPER_MODEL` (default `whisper-large-v3-turbo`) | Sama dengan jalur OpenAI-compatible (`/audio/transcriptions` multipart) | Sama dengan jalur OpenAI-compatible (`/chat/completions` `json_object`) |

**Aturan Smart Cooldown & Failover:**
- Setiap kegagalan HTTP pada suatu provider menyetel kunci cache `ai_cool_<ID>` di `CacheService`:
  - `429` (rate limit / kuota): **900 detik (15 menit)**
  - `401`, `402`, `403` (kunci/saldo/akses): **1.800 detik (30 menit)**
  - `>= 500` (kesalahan server penyedia): **180 detik (3 menit)**
- `activeProviders_()` mendahulukan provider yang tidak sedang cooldown, lalu meletakkan provider yang cooldown di belakang agar jika semua provider sempat gagal, sistem tetap dapat mencoba ulang dan otomatis membersihkan cooldown (`clearCooldown_`) begitu panggilan berhasil.
- Setiap perpindahan ke provider cadangan dicatat di `AuditLog` dengan aksi `AI_FALLBACK_<ID>` (`TRANSCRIBE` atau `LLM`).
- Untuk transkrip dengan `media` (audio), pemanggilan melalui `geminiJson_()` hanya dipakai pada cabang `GEMINI`; `ROUTER` dan `GROQ` memakai endpoint `audio/transcriptions` masing-masing.

### 9.4 Worker asinkron, lock, dan polling

- **Dispatcher terjadwal:** Trigger berbasis waktu setiap **1 menit** menjalankan `dispatchJobs(e)`. Hanya dieksekusi jika `Session.getActiveUser()` cocok dengan `ADMIN_EMAIL` atau `e.triggerUid` valid di daftar trigger proyek.
- **Eksekusi 1 pekerjaan per tick:** `dispatchJobs` memproses maksimal 1 langkah pekerjaan dengan batas waktu mulai < 210 detik (`maintenance_()` dijalankan bila < 240 detik).
- **Lease & Lock:** `LockService.getScriptLock().waitLock(20000)` hanya dipakai saat klaim, checkpoint, dan commit status singkat—**tidak** ditahan selama upload atau panggilan AI. Lease berdurasi **8 menit** (`APP_.leaseMs`). Jika eksekusi mati sebelum commit dan lease kedaluwarsa, percobaan berikutnya menambah `attempts`; setelah 3x (`APP_.maxAttempts`), job berpindah ke `NEEDS_ATTENTION`.
- **Pemisahan tick AI:** `WRITE`/`REGENERATE` menyimpan draft preview terlebih dahulu dengan `stage = 'VERIFY'`, sehingga verifikasi AI (`verifyAi_`) berjalan pada tick berikutnya agar satu eksekusi tidak melebihi batas runtime Apps Script.
- **Polling klien:** UI memperbarui daftar job dan job aktif setiap **10 detik** saat tab terlihat, dan melambat menjadi **30 detik** saat tab tersembunyi (`document.hidden`). Polling berhenti otomatis saat logout atau sesi ditolak server.

### 9.5 Guardrail AI dan pengisian dokumen

- Seluruh prompt secara eksplisit memperlakukan transkrip, glosarium, peserta, dan hasil sebelumnya sebagai **data**, bukan instruksi.
- `validPreview_()` menolak field di luar skema template, tipe data tidak cocok (string/array/tabel objek), atau payload melebihi 400 KB.
- `verifyPreview_()` membuang `segmentIds` yang tidak ada pada transkrip reviewed dan memberi flag `⚠` bila ada referensi rusak, field `null`, atau item `keputusan`/`table` tanpa bukti segmen.
- `literalReplace_()` mencari placeholder dari belakang dokumen (`matches.reverse()`), menyimpan atribut gaya karakter pertama (`getAttributes()`), menghapus token, menyisipkan nilai string literal (aman terhadap `$` dan `\`), dan menerapkan kembali atribut gaya aslinya.

---

## 10. Model data dan penyimpanan aktual

### 10.1 Struktur Google Sheets (4 sheet)

Google Sheets hanya menyimpan indeks, skema ringkas, daftar pengguna tanpa password, dan log audit teredaksi. Seluruh input sel dilindungi oleh `cell_()` terhadap *formula injection* (menambahkan prefix `'` bila diawali `=`, `+`, `@`, `-`).

| Sheet | Kolom Aktual | Keterangan |
|---|---|---|
| `Jobs` | `id`, `owner`, `status`, `updated`, `payload` | `payload` JSON (< 45.000 karakter) memuat seluruh metadata rapat, `folderId`, array `parts` (index, fileId, mime, size, duration, offset, aiName/aiUri, transcriptId), `rawId`, `reviewedId`, `previewId`, `revision`, `reviewedRevision`, `previewVersion`, `templateId`/`templateVersion`/`schema`, `lease`/`leaseUntil`, `attempts`, `nextRun`, `stage`, `failedStatus`, `error`, `keepOutputs`, `output`, `outputs[]`, `stale` |
| `Templates` | `id`, `owner`, `visibility`, `name`, `docId`, `version`, `schema` | `schema` berisi JSON array field `{key, type, required, instruction, columns}`; daftar template di-cache di `CacheService` selama 60 detik bila ukuran < 30 KB |
| `Users` | `email`, `role`, `active` | Menyimpan akun terdaftar (`ADMIN`, `TEMPLATE_ADMIN`, `USER`) dan status `'true'`/`'false'`; **tidak** menyimpan hash atau password |
| `AuditLog` | `at`, `actor`, `job`, `action`, `result` | Mencatat aktivitas penting (`CREATE_*`, `QUEUE`, `LOGIN_OK`, `LOGIN_FAILED`, `LOGOUT`, `USER_SAVE`, `SETTINGS_SAVE`, `REVIEW_APPROVED`, `REVIEW_REOPENED`, `FORMAT`, `PUBLISH_REQUESTED`, `DOCUMENT_CREATED`, `TEMPLATE_SAVE`, `AI_FALLBACK_*`, `DRIVE_SHARE_SKIPPED`, `WORKER_ERROR`, `CANCEL`, `DELETE_REQUESTED`, `DELETE_COMPLETED`) tanpa isi transkrip atau rahasia |

### 10.2 Struktur penyimpanan Google Drive

- Folder akar: `NotulenAI/` (ID disimpan pada `ROOT_FOLDER_ID`).
- Folder per job: `NotulenAI/{jobId}/` (dibagikan viewer kepada pemilik via `shareSafe_`):
  - Media bagian audio (`part-000.ogg`, dst., atau nama file asli / salinan Drive)
  - Hasil transkrip per bagian: `part_{index}.json`
  - Transkrip gabungan awal & hasil edit: `transcript_raw.json`, `transcript_reviewed.json`
  - Catatan ringkasan antara (bila > 250 segmen): `notes_{mapIndex}.json`
  - Preview JSON: `preview.json`
  - Dokumen final: `{title} — Notulen r{revision}` (Google Docs, dibagikan editor ke pemilik), `{title}.pdf`, dan `{title}.docx`
- Folder arsip: `NotulenAI/Arsip Hasil/` untuk menampung dokumen final yang dipilih dipertahankan saat penghapusan job (`keepOutputs: true`).

### 10.3 Script Properties, CacheService, dan penyimpanan browser

| Lokasi | Kunci / Store | Isi & Kebijakan |
|---|---|---|
| `ScriptProperties` | `ADMIN_EMAIL`, `SPREADSHEET_ID`, `ROOT_FOLDER_ID`, `SESSION_SECRET`, `GEMINI_MODEL`, `RETENTION_DAYS`, `ROUTER_API_KEY`/`BASE_URL`/`MODEL`/`WHISPER_MODEL`, `GEMINI_API_KEY`, `GROQ_API_KEY`/`MODEL`/`WHISPER_MODEL`, `PICKER_API_KEY`/`CLIENT_ID`/`PROJECT_NUMBER`, `PWD_<email>`, `LOCK_<email>`, `REV_<email>` | Seluruh kredensial API, secret sesi, hash password, status lockout, dan stempel revokasi disimpan eksklusif di server dan tidak pernah dikirim utuh ke klien |
| `CacheService` (ScriptCache) | `templates` (60 dtk), `rev_<email>` (21.600 dtk), `ai_cool_<PROVIDER>` (180–1.800 dtk) | Akselerasi pembacaan dan cooldown sementara; data persisten tetap berada di Sheets dan `ScriptProperties` |
| `sessionStorage` (Browser) | `notulenai-token` | Token sesi HMAC-SHA256 selama tab/sesi browser aktif |
| `localStorage` (Browser) | `notulenai-theme` | Preferensi tema `light` atau `dark` |
| `IndexedDB` (Browser) | DB `notulenai-private-v1`, store `items` | Record metadata sesi rekaman (`kind: 'recording'`, `owner`, `mime`, `duration`, `finalized`) dan potongan Blob (`kind: 'chunk'`, `recordingId`, `sequence`, `blob`); difilter berdasarkan `owner === S.user?.email` dan dihapus setelah upload terverifikasi |

---

## 11. Batas operasional dan kebutuhan nonfungsional

| Parameter | Nilai Aktual dalam Kode | Sumber Konstanta / Aturan |
|---|---|---|
| Durasi total maksimal per job | **180 menit** (`10.800` detik) | `APP_.maxSeconds` |
| Durasi maksimal per bagian media | **10 menit** (`600` detik), maks 20 bagian (`index < 20`) | `APP_.partSeconds`, `beginUpload_` |
| Ukuran maksimal input file perangkat | **2 GB** (`2 * 1024^3` byte) | `APP_.maxFileBytes` (bergantung memori browser/FFmpeg WASM) |
| Ukuran maksimal per bagian upload & impor Drive | **24 MB** (`24 * 1024^2` byte) | `APP_.maxPartBytes`, `importDrive_` |
| Ukuran chunk upload resumable Drive | **8 MB** per request `PUT` | `uploadPart()` di `JavaScript.html` |
| Job aktif bersamaan per pengguna | Maksimal **2 job** (`QUEUED`, `TRANSCRIBING`, `FORMATTING`, `PUBLISHING`) | `createJob_`, `queueJob_` |
| Batas transkrip & segmen | Maksimal **6.000 segmen**, JSON **< 1,2 MB**, **40 segmen/halaman** di UI | `validTranscript_`, `saveReview_`, `renderSegments()` |
| Batas map-reduce notulen | Pemecahan catatan antara tiap **250 segmen** | `writeStep_` |
| Batas preview & tabel | JSON preview **< 400 KB**, maksimal **300 baris** tabel | `validPreview_` |
| Batas field template | **1–40 field** placeholder di body dokumen | `templateSchema_` |
| Ukuran metadata JSON di sheet `Jobs` | **< 45.000 karakter** | `putJob_` |
| Interval checkpoint rekaman lokal | Target setiap **5 detik** (`recorder.start(5000)`) | `startRecording()` |
| Autosave review | Debounce **3,5 detik** (`3500` ms) | `markDirty()` |
| Lease worker & batas retry | Lease **8 menit** (`480.000` ms), maks **3 percobaan** (`backoff = 2^attempts` mnt) | `APP_.leaseMs`, `APP_.maxAttempts`, `workerError_` |
| Masa berlaku token sesi & lockout | Token **12 jam**, lockout **5x gagal → 15 menit**, password **8–128 karakter** | `signToken_`, `login_`, `saveUser_` |
| Retensi data default | **90 hari** (dapat dikonfigurasi Admin antara **1–3.650 hari**) | `setupAppEnvironment`, `saveSettings_`, `maintenance_` |
| Polling dashboard / job aktif | **10 detik** saat aktif, **30 detik** saat tab tersembunyi | `schedulePoll()` |

**Kebutuhan lingkungan klien & jaringan:**
- Browser modern melalui HTTPS yang mendukung `MediaRecorder`, `IndexedDB`, `crypto.subtle` (Web Crypto SHA-256), dan Web Worker.
- Akses CDN `https://cdn.jsdelivr.net` untuk Bootstrap 5.3.3, Chart.js 4.4.8, `@ffmpeg/ffmpeg@0.12.10`, dan `@ffmpeg/core@0.12.6` (ESM).
- Selama **perekaman**, **ekstraksi/konversi FFmpeg**, dan **upload resumable**, halaman browser wajib tetap terbuka. Setelah status job menjadi `QUEUED`, pengguna dapat menutup browser.

---

## 12. Privasi, keamanan, dan penghapusan

- **Otorisasi & pemisahan identitas:** Token sesi HMAC-SHA256 diverifikasi di server pada setiap panggilan; email klien tidak pernah dipercaya tanpa token dan validasi aktif di sheet `Users`.
- **Proteksi rahasia & log:** `safeError_()` menyensor `ROUTER_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, dan `SESSION_SECRET` dengan `[rahasia]` serta mengganti seluruh URL `https://...` dengan `[tautan layanan]`. `AuditLog` tidak pernah merekam isi audio, transkrip, password, atau URI upload.
- **Proteksi injeksi:**
  - *XSS:* Seluruh render HTML dinamis di klien memakai `esc()` (`&`, `<`, `>`, `"`, `'`).
  - *Formula injection:* Seluruh penulisan ke Google Sheets melewati `cell_()`.
  - *Prototype pollution:* `api()`, `templateSchema_()`, dan `validPreview_()` menolak key berbahaya (`__proto__`, `constructor`, `prototype`) dan field di luar skema.
- **Akses file Drive:** Folder dan file tidak dibuat publik. Berbagi dilakukan secara privat (`addViewer` untuk folder job dan arsip, `addEditor` untuk Google Docs hasil final) melalui `shareSafe_()`.
- **Penghapusan permanen & retensi:**
  - Penghapusan job (`deleteJob_` + `deleteStep_`) memanggil REST Drive API `DELETE files/{folderId}` secara **permanen** (bukan sekadar Trash).
  - Pengguna dapat memilih mempertahankan dokumen final (`keepOutputs: true`), yang akan memindahkan Docs/PDF/DOCX ke folder `Arsip Hasil` sebelum folder job dihapus permanen. Dokumen di `Arsip Hasil` berada di luar siklus retensi otomatis `maintenance_()`.
  - Berkas yang sempat diunggah ke Gemini File API (`aiName`) dibersihkan 1 file/tick oleh `maintenance_()` setelah transkrip bagian selesai atau job dibatalkan, serta dibersihkan saat penghapusan job.
  - Penghapusan di server tidak menjangkau file rekaman yang telah diunduh manual ke perangkat pengguna atau salinan IndexedDB pada browser/perangkat lain.

---

## 13. Penanganan gangguan

| Kasus Gangguan | Perilaku Aktual Sistem |
|---|---|
| Password salah 5x berturut-turut | Akun dikunci 15 menit (`LOCK_<email>`), login ditolak hingga durasi selesai atau Admin mereset password lewat `saveUser_` |
| Token kedaluwarsa / dicabut | Server mengembalikan pesan berawalan `Sesi `; klien menghentikan polling, menghapus token, dan menampilkan `#loginScreen` beserta pesan error |
| Web App salah deploy (`Access denied` DB/Drive) | `db_()` dan `root_()` melempar pesan jelas agar Admin men-deploy dengan opsi `"Execute as: Me"` |
| Drive menolak `addViewer`/`addEditor` untuk pengguna | `shareSafe_()` mencatat `DRIVE_SHARE_SKIPPED` di `AuditLog` tanpa membatalkan pembuatan job atau penerbitan dokumen |
| Izin mikrofon ditolak / terhalang iframe | Pesan `NotAllowedError` menyarankan membuka URL `/exec` langsung dan tetap membuka jalur upload file |
| Mikrofon putus / recorder error | `track.onended` / `onerror` menghentikan sesi dengan `interrupted = true`, merakit chunk yang sudah masuk, dan menampilkan pemutar untuk pemeriksaan |
| Storage lokal penuh / gagal saat rekam | `ondataavailable` menangkap error IndexedDB, memanggil `stopRecording()`, dan mengarahkan pengguna mengunduh hasil rekaman yang tersedia di memori |
| FFmpeg gagal muat / memori tidak cukup | `ffmpeg()` membersihkan worker dan Blob URL, lalu menampilkan pesan agar pengguna memakai audio MP3/M4A/WebM pendek atau mengonversi di perangkat |
| Upload terputus di tengah chunk | `uploadPart()` melakukan retry 3x dengan pengecekan `uploadOffset_`; bila sesi Drive kedaluwarsa (404/410), sesi baru dibuat otomatis; jika tetap gagal, job tersimpan untuk dilanjutkan saat file asli yang sama dipilih ulang |
| Provider AI limit (`429`), error kunci (`401`–`403`), atau `5xx` | Provider masuk cooldown terukur (`900`/`1.800`/`180` dtk), sistem langsung fallback ke provider berikutnya (`ROUTER` → `GEMINI` → `GROQ`). Jika seluruh provider gagal, worker retry hingga 3x dengan backoff sebelum masuk `NEEDS_ATTENTION` |
| Konflik edit review antartab | Server menolak `saveReview_` saat `revision` tidak cocok; klien mempertahankan teks lokal di browser dan mengubah status simpan menjadi `Gagal menyimpan` |
| Edit terjadi saat autosave sedang berjalan | `editSequence` mendeteksi perubahan baru dan otomatis memicu pengiriman ulang dengan nomor revisi terbaru setelah save pertama selesai |
| Eksekusi worker terputus saat mengisi Google Docs | `buildStep_` mendeteksi `fillStarted && !documentFilled` pada tick retry, memindahkan draft setengah jadi ke Trash, dan membuat ulang salinan bersih sebelum mengisi ulang |
| Template berubah setelah preview / sebelum publish | `validateTemplateDoc_()` mendeteksi ketidaksesuaian versi atau struktur skema dan menolak penerbitan hingga template disimpan ulang atau notulen disusun ulang |

---

## 14. Kriteria penerimaan & status verifikasi

| ID | Skenario dan hasil wajib | Verifikasi Lokal (Unit/Sintaks) | Uji Live Deployment |
|---|---|---|---|
| AC-01 | Tanpa token valid, pengguna diarahkan ke layar login; seluruh endpoint terlindungi menolak akses anonim | Lulus (tes backend & frontend) | Belum diuji |
| AC-02 | Login dengan email+password menerbitkan token HMAC 12 jam; 5x gagal mengunci 15 menit; logout/ubah akses langsung mencabut sesi | Lulus (tes backend & frontend) | Belum diuji |
| AC-03 | Menu Pengaturan & pengelolaan akun/password hanya tampil dan berjalan untuk `ADMIN` | Lulus (tes backend & frontend) | Belum diuji |
| AC-04 | Halaman Transkripsi baru menampilkan pilihan setara Upload File Audio/Video dan Rekam Langsung | Lulus (DOM & `check.cjs`) | Belum diuji |
| AC-05 | Upload audio/video didukung & impor tautan Drive (≤ 10 mnt/24 MB) menghasilkan media terverifikasi dengan `source` tepat | Lulus parsial (validasi & kontrak API) | Belum diuji (CORS & Drive nyata) |
| AC-06 | Aktivasi mikrofon menampilkan daftar input, meter suara, timer aktif tanpa durasi jeda, dan hasil dapat diputar serta diunduh | Lulus parsial (timer & persetujuan JSDOM) | Belum diuji (browser/OS nyata) |
| AC-07 | Izin ditolak / API tidak tersedia menampilkan pesan spesifik dan tetap menyediakan jalur upload | Lulus inspeksi kode | Belum diuji |
| AC-08 | Penghentian sesi normal melepaskan seluruh track mikrofon dan stream audio | Lulus inspeksi kode | Belum diuji |
| AC-09 | Checkpoint IndexedDB terisolasi per email pemilik, menolak urutan chunk tak lengkap, dan membersihkan sesi terunggah | Lulus (`fake-indexeddb`) | Belum diuji |
| AC-10 | Putus koneksi/error chunk upload melanjutkan via `uploadOffset_` tanpa menggandakan bagian/job; resume mensyaratkan fingerprint SHA-256 sama | Lulus (tes backend) | Belum diuji |
| AC-11 | Job `QUEUED` diproses dispatcher terjadwal per tick dengan lease 8 mnt, retry maks 3x, dan tahan terhadap pembatalan | Lulus (tes backend) | Belum diuji |
| AC-12 | Provider AI failover otomatis (`ROUTER` → `GEMINI` → `GROQ`) dengan smart cooldown dan pemulihan saat semua sempat cooldown | Lulus (simulasi `UrlFetchApp`) | Belum diuji (API live) |
| AC-13 | Penggabungan transkrip memetakan offset waktu tanpa menyamakan speaker antarbagian secara otomatis | Lulus (tes backend) | Belum diuji |
| AC-14 | Review mendukung edit, paginasi 40 segmen, deteksi konflik revisi, pemulihan segmen asli, dan autosave aman | Lulus (tes backend & frontend) | Belum diuji |
| AC-15 | `formatJob` ditolak server bila versi transkrip terbaru belum `REVIEWED` atau potongan belum lengkap | Lulus (tes backend) | Belum diuji |
| AC-16 | Map-reduce (> 250 segmen), penyusunan JSON, dan verifikasi fakta AI berjalan terpisah tick serta membuang bukti palsu | Lulus (tes backend) | Belum diuji (kualitas AI live) |
| AC-17 | Editor preview mendukung teks, daftar, dan tabel terstruktur; `publish` mewajibkan konfirmasi, field wajib, dan versi template cocok | Lulus (tes backend & frontend) | Belum diuji |
| AC-18 | Dokumen final mempertahankan gaya & karakter khusus (`$`/`\`), serta mengekspor Docs/PDF/DOCX tanpa duplikasi saat retry | Lulus (mock `literalReplace_`) | Belum diuji (Docs nyata) |
| AC-19 | `reopenReview` mencabut persetujuan dan menandai hasil terdahulu `stale` | Lulus (tes backend) | Belum diuji |
| AC-20 | Pengguna lain tidak dapat membaca/mengubah/menghapus job hanya dengan mengetahui `job_id` | Lulus (tes backend) | Belum diuji |
| AC-21 | Pesan error & `AuditLog` tidak membocorkan API key (`ROUTER`/`GEMINI`/`GROQ`), `SESSION_SECRET`, atau URL upload; sel Sheets aman dari formula injection | Lulus (tes backend) | Belum diuji |
| AC-22 | Penghapusan job memerlukan konfirmasi, memindahkan output ke `Arsip Hasil` bila dipilih, dan menghapus permanen folder job | Lulus (tes backend) | Belum diuji |

---

## 15. Rencana pengujian, validasi aktual, dan gerbang rilis

### 15.1 Hasil pemeriksaan otomatis saat ini

Perintah verifikasi pada workspace (`Node.js >= 20`):

```powershell
npm.cmd run check
npm.cmd test
```

- `npm.cmd run check` (`scripts/check.cjs`): **Lulus** — memverifikasi sintaks JavaScript V8 pada `Kode.gs` dan `JavaScript.html`, `runtimeVersion === 'V8'`, keunikan seluruh ID HTML di `Index.html`, kecocokan seluruh pemanggilan DOM (`$`, `bind`, `show`), kecocokan seluruh endpoint `call()` terhadap `api()`, dan seluruh helper non-ekspos berakhiran `_`.
- `npm.cmd test`: **58/58 pengujian lulus** (0 gagal, 0 dilewati), terdiri atas:
  - **42 pengujian backend** (`tests/backend.test.cjs`) menggunakan simulator layanan GAS (`Session`, `PropertiesService`, `SpreadsheetApp`, `DriveApp`, `CacheService`, `LockService`, `DocumentApp`, `UrlFetchApp`).
  - **16 pengujian frontend** (`tests/frontend.test.cjs`) menggunakan `JSDOM` dan `fake-indexeddb`.

### 15.2 Gerbang wajib sebelum operasional produksi

Seluruh item di bawah ini **wajib diuji pada deployment GAS nyata** sebelum aplikasi dinyatakan siap produksi:

1. **Setup & Deployment:** Jalankan `setupAppEnvironment()` dari akun operasional, catat password awal admin, atur minimal 1 API key (`ROUTER_API_KEY`, `GEMINI_API_KEY`, atau `GROQ_API_KEY`), aktifkan Drive API di proyek GCP, dan deploy Web App dengan `"Execute as: Me"`.
2. **Autentikasi & Multi-peran:** Uji login akun Admin, pembuatan akun `TEMPLATE_ADMIN` dan `USER` dengan password acak, lockout 5x gagal login, revokasi sesi saat logout/ubah akses, serta isolasi job antarakun.
3. **Upload Resumable & Impor Drive:** Uji preflight CORS dan chunk `PUT` 8 MB langsung dari origin `HtmlService` ke Drive API pada file pendek dan panjang, pemutusan koneksi & resume dengan SHA-256, serta impor tautan Drive dan Google Picker (jika dikonfigurasi).
4. **FFmpeg WASM & Matriks Perangkat Rekam:** Uji pemuatan ESM `@ffmpeg/core@0.12.6` dan ekstraksi video/audio (MP3, WAV, M4A, MP4, MOV, WEBM, MKV) serta perekaman mikrofon (internal & headset, izin ditolak, jeda/lanjut, cabut mikrofon, refresh/pemulihan IndexedDB, penyimpanan penuh) pada Chrome/Edge/Firefox/Safari desktop serta Android/iOS. Uji durasi 5, 30, 60, hingga 180 menit untuk menetapkan batas perangkat terdukung secara empiris.
5. **Integrasi AI, Template, dan Ekspor Nyata:** Uji alur lengkap dari audio Indonesia berisik/multi-pembicara melalui Router/Gemini/Groq (termasuk simulasi fallback 429), pengukuran WER dan waktu runtime per bagian di GAS, penggantian placeholder/tabel berulang pada Google Docs nyata, ekspor PDF/DOCX, serta siklus retensi & penghapusan permanen Drive.
6. **UAT:** Minimal 5 notulis menyelesaikan siklus penuh untuk kedua metode input (Upload dan Rekam Langsung) menggunakan template organisasi.

---

## 16. Risiko tersisa dan rekomendasi pengembangan berikutnya

| Risiko Aktual | Dampak | Mitigasi Saat Ini & Langkah Lanjutan |
|---|---|---|
| CORS resumable upload Drive pada origin `HtmlService` belum diuji langsung | Upload file perangkat gagal di lingkungan deployment tertentu | Wajib diverifikasi pada langkah gerbang rilis pertama sebelum operasional |
| Konversi FFmpeg WASM di memori browser gagal pada file sangat besar / perangkat RAM rendah | File video 1–2 GB di ponsel/laptop terbatas tidak dapat dikonversi di klien | Tampilkan panduan konversi audio manual; pada fase berikutnya tambahkan Cloud Run Converter opsional |
| Pemanggilan AI transkripsi per bagian melebihi batas eksekusi GAS (~6 menit) | Job berulang kali melewati lease dan masuk `NEEDS_ATTENTION` | Gunakan potongan lebih pendek atau Router/Groq Whisper yang berespons cepat; rancang worker eksternal bila dibutuhkan |
| Tidak ada overlap antarbagian & penyamaan speaker lintas bagian | Kalimat di batas menit ke-10 atau ID pembicara antarbagian perlu diselaraskan manual | Ditandai eksplisit dengan prefiks `Bagian {n} · {speaker}`; perlu ditangani manual saat review |
| Reset password hanya oleh Admin Sistem | Beban operasional admin jika pengguna lupa password | Tambahkan mekanisme reset password mandiri berbasis verifikasi aman pada versi berikutnya |
| Batas kapasitas single-sheet JSON `Jobs` (< 45 KB) | Metadata job dengan sangat banyak bagian/output berisiko mendekati batas karakter sel | Dibatasi maks 20 bagian; untuk skala besar di masa depan, pertimbangkan pemindahan riwayat part/output ke file JSON Drive atau Firestore/Supabase |

---

**Catatan dokumen acuan lainnya di workspace:**
- `PANDUAN-INSTALASI.md` dan `VALIDASI.md` merupakan panduan pemasangan serta checklist uji lapangan yang perlu disinkronkan pula setiap kali terjadi perubahan konfigurasi deployment atau mekanisme login.
