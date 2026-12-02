# WebGIS Prioritas Penambahan RTH & Iklim Mikro Kota Bandar Lampung (P1–P6)

Aplikasi **WebGIS Sistem Pendukung Keputusan (DSS)** untuk memetakan dinamika suhu permukaan, defisit vegetasi, sebaran titik Ruang Terbuka Hijau (RTH), serta penentuan prioritas penambahan RTH per kecamatan di **Kota Bandar Lampung**.

**Kelompok 04 (`IK-04`) — S1 Ilmu Komputer, Universitas Lampung**
- M. Faris Adithya *(Ketua)*
- Keisha Aurel Ratu Assyifa
- Feny Adria Marshela

- **Repository GitHub:** https://github.com/fenyadria/webgis-rth-iklim-bdl
- **Link Hosting (GitHub Pages):** https://fenyadria.github.io/webgis-rth-iklim-bdl/ *(aktifkan GitHub Pages pada branch `main` folder `/`)*

---

## 1. Masalah Nyata & Konsep DSS

- **Masalah Nyata:** Tingginya suhu permukaan lahan (*Urban Heat Island*) dan minimnya tutupan vegetasi pada kecamatan berpenduduk padat di Kota Bandar Lampung menuntut penentuan prioritas lokasi penambahan RTH secara objektif.
- **Pengguna Keputusan (DSS):** **Dinas Lingkungan Hidup (DLH)** dan **Bappeda Kota Bandar Lampung** sebagai dasar penentuan prioritas pembangunan taman kota, hutan kota, maupun jalur hijau.
- **Unit Analisis:** 20 Kecamatan di Kota Bandar Lampung (`EPSG:4326` / WGS 84).
- **Metode Analisis:**
  1. **Weighted Overlay (P4):** Integrasi nilai normalisasi *Land Surface Temperature* (`LST`), indeks lahan terbangun (`NDBI`), kepadatan penduduk, dan indeks vegetasi (`NDVI`) untuk menghasilkan `skor_rth` (0–1).
  2. **Analisis Spasial Interaktif (PostGIS / Turf.js):**
     - **Point-in-Polygon (`ST_Contains`):** Menghitung jumlah titik RTH eksisting & digitasi baru per kecamatan, rasio RTH/km², dan rasio per 10.000 penduduk secara dinamis.
     - **Buffer Radius Layanan (`ST_Buffer` & `ST_DWithin`):** Menghitung cakupan layanan RTH dalam radius 300 m – 2.000 m, jarak antar titik RTH, dan luas irisan wilayah kecamatan terlayani.

---

## 2. Fitur Utama WebGIS

1. **Kelengkapan 6 Peta (P1–P6) & Unsur Kartografis:**
   - **P1 (Lokasi Studi):** Batas administrasi 20 kecamatan Kota Bandar Lampung & Tutupan Lahan (`8 kelas`).
   - **P2 (Tematik Kualitatif):** Tipologi kewilayahan 20 kecamatan (`T1`–`T6`).
   - **P3 (Tematik Kuantitatif):** Switcher variabel **NDVI**, **NDBI**, **Kepadatan Penduduk**, dan **LST** dengan klasifikasi **Natural Breaks (Jenks, 5 kelas)**.
   - **P4 (Hasil Analisis):** Peta skor prioritas penambahan RTH (Jenks 5 kelas) + panel Top 5 Kecamatan Prioritas DSS.
   - **P5 (Peta Dinamis Runtun Waktu):** Data iklim bulanan **ERA5-Land (`2026-01` s.d. `2026-10`, 10 periode)** dengan **Time-Slider**, animasi Play/Pause, **Grafik Tren Chart.js**, klasifikasi **Equal Interval 5 kelas**, serta CRUD periode baru langsung dari web.
   - **P6 (Tambahan):** Sebaran titik RTH eksisting/digitasi & jaringan jalan pendukung (`13.484` ruas dirender dengan Leaflet Canvas).
   - **Kelengkapan Kartografis:** Skala metrik, Arah Utara (*North Arrow*), pembacaan koordinat kursor real-time (`EPSG:4326`), legenda dinamis lengkap dengan satuan, metode klasifikasi, sumber, tahun, serta badge **`SIMULASI`** untuk data uji/proyeksi.
2. **CRUD Data Dinamis lewat Web (Database PostgreSQL + PostGIS via Supabase):**
   - **CRUD Periode Iklim P5:** Tambah 1 periode baru untuk 20 kecamatan sekaligus (ketik manual, **Import CSV** menggunakan `data/contoh_demo_2026_11.csv`, **Tarik ERA5-Land**, atau **Isi Simulasi Cepat**), edit per kecamatan, dan hapus baris/periode.
   - **CRUD Titik RTH (P6):** Klik peta untuk mengambil koordinat, tambah titik RTH digitasi baru, edit atribut/lokasi, atau hapus titik RTH dengan sinkronisasi otomatis ke hitungan *Point-in-Polygon*.
3. **Mode Ganda (Online Database & Preview Lokal):**
   - Jika kredensial **Supabase** diisi pada `js/config.js`, seluruh data & analisis spasial berjalan online via **PostgreSQL + PostGIS**.
   - Jika kredensial belum diisi, aplikasi otomatis berjalan pada mode **Preview Lokal** menggunakan dataset seed + `localStorage` + `Turf.js` sehingga tetap dapat diuji langsung.

---

## 3. Sumber Data & Sistem Koordinat

- **Sistem Koordinat:** `EPSG:4326` (WGS 84)

| Slot Data | Nama Dataset | Instansi / Sumber | Tahun | Format / Resolusi |
|---|---|---|---|---|
| Terbuka 1 (Wajib) | Tutupan Lahan Sentinel-2 | Esri / ArcGIS Living Atlas (`https://livingatlas.arcgis.com/en/home/`) | 2025 | GeoTIFF → GeoJSON (10 m) |
| Terbuka 2 (Wajib) | Jumlah & Kepadatan Penduduk | BPS Kota Bandar Lampung (`https://bandarlampungkota.bps.go.id/`) | 2025/2026 | Tabel → Atribut 20 Kecamatan |
| Terbuka 3 (Wajib) | Citra Landsat 8/9 OLI/TIRS C2L2 (NDVI, NDBI, LST) | USGS EarthExplorer (`https://earthexplorer.usgs.gov/`) | 2026 | GeoTIFF → Zonal Statistics (30 m) |
| Terbuka 4 (Opsional) | Batas Administrasi Kecamatan & Jaringan Jalan | BIG Ina-Geoportal (`https://tanahair.indonesia.go.id/`) & OpenStreetMap (`https://www.openstreetmap.org/`) | 2026 | GPKG / PostGIS / GeoJSON |
| Digitasi 1 (Wajib) | Titik RTH Eksisting & Digitasi Baru | Ekstraksi Sentinel-2 & Digitasi Mandiri WebGIS | 2026 | PostGIS `Point` (CRUD) |
| Dinamis 1 (Wajib) | Runtun Waktu Suhu & Curah Hujan Bulanan ERA5-Land | Copernicus / Open-Meteo Archive (`https://open-meteo.com/en/docs/historical-weather-api`) | 2026-01 – 2026-10+ | PostGIS Time-Series |

---

## 4. Struktur Folder

```text
webgis-rth-iklim-bdl/
├── index.html                        # Halaman utama & layout 5-tab WebGIS
├── README.md                         # Dokumentasi proyek, instalasi, & arsitektur
├── css/
│   └── style.css                     # Styling dashboard, kontrol peta, & responsivitas
├── js/
│   ├── config.js                     # Konfigurasi Supabase & metadata layer P1-P6
│   ├── db.js                         # Koneksi Supabase PostGIS & fallback Turf.js lokal
│   ├── classification.js             # Algoritma Fisher-Jenks & Equal Interval
│   ├── symbology.js                  # Palet warna & gaya kartografis P1-P6
│   ├── popups.js                     # Popup tematik & tombol aksi CRUD/Buffer titik RTH
│   ├── legend.js                     # Legenda dinamis dengan satuan, metode, & sumber
│   ├── p5Panel.js                    # Time-slider P5, grafik tren Chart.js, & CRUD iklim
│   ├── rthCrudPanel.js               # Form CRUD titik RTH & mode pilih titik di peta
│   ├── spatialPanel.js               # Analisis spasial Point-in-Polygon & Buffer Radius
│   ├── dssPanel.js                   # Ringkasan DSS, Top 5 prioritas, & tabel sumber data
│   └── main.js                       # Inisialisasi Leaflet, layer, & koordinasi panel
├── data/
│   ├── batas_kecamatan_20.geojson    # Batas administrasi 20 kecamatan
│   ├── p1_tutupan_lahan.geojson      # Tutupan lahan 8 kelas
│   ├── p2_p4_prioritas_rth.geojson   # Atribut tipologi, P3 (NDVI/NDBI/LST cloud-masked >=27°C/Padat), & P4
│   ├── p6_titik_rth.geojson          # 30 titik RTH eksisting bernama lengkap (Digitasi Mandiri Tim IK-04)
│   ├── p6_jalan_pendukung.geojson    # 13.484 segmen jalan pendukung (teroptimasi)
│   ├── iklim_bulanan_seed.json       # 200 baris data iklim ERA5-Land + Downscaling UHI 30m (2026-01 s.d. 2026-10)
│   └── contoh_demo_2026_11.csv       # Contoh file CSV 20 kecamatan (2026-11) untuk demo live
├── sql/
│   ├── 01_schema_and_rpc.sql         # Skema tabel PostGIS, trigger, RLS, & 5 fungsi RPC
│   ├── 02_seed_kecamatan.sql         # Seed 20 poligon kecamatan Bandar Lampung (cloud-masked LST)
│   ├── 03_seed_iklim_bulanan.sql     # Seed 200 baris iklim ERA5-Land + UHI 30m (2026-01 s.d. 2026-10)
│   └── 04_seed_titik_rth.sql         # Seed 30 titik RTH eksisting (Digitasi Mandiri)
├── scripts/
│   └── generate_sql_and_assets.py    # Generator skrip SQL & optimasi aset GeoJSON
├── qgis/
│   ├── TA_SIG_FIXED.qgz              # Proyek QGIS portabel dengan 9 Print Layout (P1–P6) siap cetak
│   └── *.gpkg                        # 6 GeoPackage bersih (tanpa broken path)
└── docs/
    └── screenshots/                  # Dokumentasi tangkapan layar aplikasi
```

---

## 5. Cara Instalasi & Menjalankan

### A. Setup Database Online (Supabase PostgreSQL + PostGIS)
1. Buat proyek baru di [Supabase](https://supabase.com/).
2. Buka menu **SQL Editor** di dashboard Supabase, lalu jalankan file SQL berikut **secara berurutan**:
   1. `sql/01_schema_and_rpc.sql` *(mengaktifkan PostGIS, membuat tabel `kecamatan`, `iklim_bulanan`, `titik_rth`, RLS policies, serta fungsi RPC `get_kecamatan_geojson`, `get_titik_rth_geojson`, `hitung_rth_per_kecamatan`, `analisis_buffer_rth`, dan `upsert_periode_iklim`)*
   2. `sql/02_seed_kecamatan.sql` *(20 poligon kecamatan dengan LST Landsat 9 cloud-masked `>= 27 °C`: Tanjung Senang `30,58 °C`, Sukarame `29,28 °C`, dan skor RTH terkalibrasi)*
   3. `sql/03_seed_iklim_bulanan.sql` *(200 data iklim ERA5-Land + Downscaling Anomali UHI Landsat 9 30m, `2026-01` s.d. `2026-10` — nilai unik per kecamatan)*
   4. `sql/04_seed_titik_rth.sql` *(30 titik RTH eksisting bernama lengkap hasil digitasi mandiri)*
3. Kredensial proyek Supabase sudah terpasang pada `js/config.js`. Jika ingin mengganti ke proyek Supabase lain, perbarui `SUPABASE_URL` dan `SUPABASE_ANON_KEY` di `js/config.js`.
   - **Catatan Pasca-Merge PR untuk Admin Repo (`fenyadria`):** Jalankan ulang `sql/02_seed_kecamatan.sql`, `sql/03_seed_iklim_bulanan.sql`, dan `sql/04_seed_titik_rth.sql` di Supabase SQL Editor agar database online langsung menggunakan data bersih terbaru, lalu aktifkan GitHub Pages (`Settings → Pages → Branch: main / (root)`).

### B. Menjalankan Secara Lokal
Karena aplikasi menggunakan ES Modules (`<script type="module">`), jalankan melalui local web server:
```bash
python -m http.server 8080
```
Lalu buka `http://localhost:8080/` pada browser.

### C. Deploy Hosting Online (GitHub Pages)
1. Push seluruh pembaruan ke branch `main` repository `fenyadria/webgis-rth-iklim-bdl`.
2. Di GitHub, buka **Settings → Pages → Build and deployment**:
   - **Source:** `Deploy from a branch`
   - **Branch:** `main` / `/ (root)`
3. Setelah aktif, buka `https://fenyadria.github.io/webgis-rth-iklim-bdl/` dan pastikan badge di pojok kanan atas bertuliskan **Supabase PostGIS (Online)**.

---

## 6. Pembagian Modul Kode untuk Presentasi

Agar setiap anggota kelompok dapat menjelaskan bagian kodenya dengan jelas:
1. **Lapisan Basis Data & Analisis Spasial PostGIS:** `sql/01_schema_and_rpc.sql`, `js/config.js`, `js/db.js`, dan `js/spatialPanel.js` *(skema PostGIS, Point-in-Polygon `ST_Contains`, dan Buffer `ST_Buffer`/`ST_DWithin`)*.
2. **Kartografi, Klasifikasi, & Visualisasi Layer P1–P6:** `js/classification.js`, `js/symbology.js`, `js/legend.js`, `js/popups.js`, dan `js/main.js` *(Jenks Natural Breaks, Equal Interval, simbologi P1–P6, legenda dinamis, kontrol skala/arah utara)*.
3. **Modul Data Dinamis & CRUD Interaktif:** `js/p5Panel.js`, `js/rthCrudPanel.js`, dan `js/dssPanel.js` *(time-slider 10+ periode, grafik tren Chart.js, form tambah/import CSV periode baru, CRUD titik RTH via klik peta, dan ringkasan DSS)*.

---

## 7. Tangkapan Layar (Screenshots)

![Tampilan Utama WebGIS P1-P6](docs/screenshots/01-tampilan-utama.png)
![Panel P5 Dinamis dan Grafik Tren](docs/screenshots/02-p5-dinamis.png)
![Analisis Spasial Point-in-Polygon dan Buffer](docs/screenshots/03-analisis-spasial.png)

---

## 8. Membuka 9 Print Layout Peta di QGIS (`qgis/TA_SIG_FIXED.qgz`)

1. Buka file `qgis/TA_SIG_FIXED.qgz` di **QGIS** (seluruh 12 layer memakai *relative path* `./*.gpkg` sehingga langsung terbuka di komputer mana saja).
2. Klik menu **Project → Layouts** untuk membuka dan mencetak ke-9 layout peta kartografis beresolusi cetak (**P1**, **P2**, **P3a–P3d**, **P4**, **P5**, dan **P6**).
