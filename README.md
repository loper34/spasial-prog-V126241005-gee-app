# Aplikasi Geospasial Interaktif GEE: Estimasi Aboveground Biomass Density (AGBD) Hutan Sulawesi Selatan 2020

| | |
|---|---|
| **Nama** | Ashabul Kahfi |
| **NIM** | V12624100 |
| **Mata kuliah** | Praktek Pemrograman Spasial |
| **Tanggal** | 30 November 2026 |

---

## Tautan Penting

| Tautan | URL |
|---|---|
| **GEE App (aplikasi terpublikasi)** | https://geospatial-ai-498908.projects.earthengine.app/view/aplikasiinteraktifgeospasial |
| **Script GEE** | https://code.earthengine.google.com/8f52eb61b3f9bbb22814a770e5dd8597 |
| **Repository asal hasil analisis** | https://github.com/loper34/regresi_rf_v126241005 |

---

## 1. Latar Belakang dan Tujuan Aplikasi

Aboveground Biomass Density (AGBD) adalah ukuran biomassa di atas permukaan tanah per satuan luas (Mg/ha) yang banyak dipakai untuk menaksir stok karbon hutan. Hasil pemodelan AGBD biasanya hanya terlihat sebagai angka di console atau peta statis, sehingga sulit dieksplorasi oleh orang yang tidak membuka kode.

Aplikasi ini mengemas hasil regresi Random Forest AGBD di Sulawesi Selatan menjadi aplikasi web interaktif di Google Earth Engine (GEE). Aplikasi ditujukan bagi mahasiswa, dosen, dan pengguna awam yang ingin:

- melihat sebaran estimasi AGBD hutan Sulawesi Selatan dan membandingkannya dengan data referensi GEDI,
- mengecek nilai AGBD pada titik tertentu hanya dengan mengklik peta,
- membaca performa model (R², RMSE, korelasi) dan prediktor yang paling berpengaruh tanpa menjalankan ulang analisis.

## 2. Sumber Data dan Konten

### Hasil analisis yang dipakai

Aplikasi memakai hasil tugas **regresi Random Forest AGBD wilayah Sulawesi Selatan**, repository: https://github.com/loper34/regresi_rf_v126241005.

Alasan pemilihan: analisis tersebut sudah menghasilkan model AGBD dengan wilayah kajian yang sama (Sulawesi Selatan), sehingga hasilnya langsung bisa dikemas ke dalam aplikasi dengan alur data yang sama (GEDI L4B sebagai target dan Satellite Embedding sebagai prediktor).

### Dataset yang dimuat

| Dataset | ID di GEE | Peran | Periode |
|---|---|---|---|
| Batas administrasi FAO GAUL 2015 level 1 | `FAO/GAUL/2015/level1` | Batas AOI Sulawesi Selatan | 2015 |
| MODIS Land Cover Type Yearly (band `LC_Type1`, IGBP) | `MODIS/061/MCD12Q1` | Mask hutan (kelas IGBP 1 sampai 5) | 2020 |
| GEDI L4B Gridded AGBD (band `MU`, di-rename `AGBD`) | `LARSE/GEDI/GEDI04_B_002` | Target / data referensi AGBD | 18 April 2019 sampai 4 Agustus 2021 (metadata aset) |
| Google Satellite Embedding V1 Annual (64 band, A00 sampai A63) | `GOOGLE/SATELLITE_EMBEDDING/V1/ANNUAL` | Prediktor | 2020 |

Seluruh data diolah pada grid GEDI (proyeksi EASE-Grid 2.0, EPSG:6933), resolusi sekitar 1.000 m. Aplikasi tidak memakai aset pribadi; semua data berasal dari katalog publik GEE sehingga aplikasi dapat dijalankan pengguna lain tanpa pembagian aset.

## 3. Fitur dan Komponen Aplikasi

| Komponen | Fungsi | Letak | Komponen minimal praktikum |
|---|---|---|---|
| Peta utama | Menampilkan semua layer dan menerima klik pengguna | Tengah | ✅ |
| Layer hasil analisis (AGBD Estimate, GEDI AGBD, MODIS Land Cover, Forest Mask, dll.) | Menampilkan hasil estimasi dan data pembanding | Peta | ✅ |
| Daftar layer (checkbox) | Menyalakan/mematikan setiap layer | Sidebar kiri | ✅ |
| Slider opacity (2 buah) | Mengatur transparansi layer AGBD estimasi dan GEDI | Sidebar kiri | ✅ |
| Legenda AGBD estimasi dan GEDI | Menjelaskan gradasi warna nilai AGBD (0 sampai 600+ Mg/ha) | Sidebar kiri | ✅ |
| Pixel Inspector | Menampilkan nilai AGBD estimasi, AGBD GEDI, dan 64 band embedding di titik yang diklik | Sidebar kiri | ✅ |
| Statistik estimasi AGBD | Mean, median, standar deviasi, minimum, maksimum | Sidebar kanan | ✅ |
| Metrik evaluasi model | R², RMSE, korelasi Pearson | Sidebar kanan | ✅ |
| Informasi training | Parameter RF, pembagian data, jumlah sampel, jumlah prediktor | Sidebar kanan | ✅ |
| Grafik Observed vs Predicted | Scatter plot data testing dengan garis tren | Sidebar kanan | ✅ |
| Grafik Top 10 Predictors | Feature importance 10 band teratas | Sidebar kanan | ✅ |

**Fitur tambahan:** komponen aplikasi mengikuti materi praktikum; perbedaannya terletak pada wilayah kajian, yaitu Sulawesi Selatan.

## 4. Cara Menggunakan Aplikasi

1. Buka link **GEE App** di bagian Tautan Penting. Tunggu beberapa saat sampai peta dan angka di sidebar kanan selesai dihitung (label *computing...* berubah menjadi nilai).

<img width="1917" height="925" alt="01_tampilan_utama" src="https://github.com/user-attachments/assets/83367882-3e40-4263-ba6c-0562b4100ea1" />


2. Di sidebar kiri, bagian **Layers**, centang atau hilangkan centang untuk menampilkan layer. Layer **AGBD Estimate (Mg/ha)** tidak aktif secara default, centang untuk melihat peta estimasi.
3. Atur slider **Layer Opacity** agar layer AGBD estimasi atau GEDI lebih transparan, sehingga keduanya mudah dibandingkan.
4. Baca warna pada peta menggunakan legenda **AGBD (Mg/ha)** dan **GEDI AGBD (Mg/ha)**.

<img width="1088" height="912" alt="02_panel_kontrol" src="https://github.com/user-attachments/assets/d3dc254f-eb93-4c36-a66f-a808b64c1dc9" />

5. Klik titik mana pun pada peta. Bagian **Pixel Inspector** akan menampilkan koordinat, AGBD estimasi, AGBD GEDI, dan nilai seluruh band embedding. Jika titik berada di luar hutan atau di luar wilayah, muncul pesan *No AGBD data at this location*.
6. Buka sidebar kanan untuk membaca statistik estimasi, metrik evaluasi, grafik Observed vs Predicted, dan grafik Top 10 Predictors.

<img width="1917" height="896" alt="03_contoh_hasil_interaksi" src="https://github.com/user-attachments/assets/f942a3d3-2e32-42b1-83a8-7a4606d3d541" />

## 5. Cara Kerja Singkat (Metode)

**Alur analisis**

1. AOI Sulawesi Selatan diambil dari FAO GAUL.
2. Mask hutan dibuat dari MODIS MCD12Q1 2020 (IGBP 1 sampai 5), lalu diubah menjadi poligon (`reduceToVectors`).
3. Satellite Embedding (64 band) disamakan proyeksi dan skalanya dengan GEDI (~1 km).
4. Sampel piksel diambil dari gabungan embedding (prediktor) dan AGBD GEDI (target): 5.840 sampel, dibagi 70% training (4.060) dan 30% testing (1.780).
5. Random Forest regresi (500 pohon, 8 variabel per split) dilatih, dievaluasi pada data testing, lalu diterapkan ke seluruh citra prediktor untuk menghasilkan peta AGBD.

**Hubungan widget dengan peta**

```
Checkbox  --onChange--> layer.setShown(true/false)       --> layer tampil/sembunyi
Slider    --onChange--> layer.setOpacity(nilai)          --> transparansi layer berubah
Klik peta --Map.onClick--> titik (lon, lat)
              --> reduceRegion (citra gabungan) --> evaluate (server -> klien)
              --> label di Pixel Inspector diperbarui
Statistik/metrik --evaluate--> setValue pada label di sidebar kanan
```

Komputasi berjalan di server GEE. Hasilnya dibawa ke sisi klien lewat `.evaluate()` yang bersifat asinkron, lalu ditampilkan dengan `setValue()` atau `ui.Label()`.

## 6. Hasil

### Performa model (data testing, n = 1.780)

| Metrik | Nilai |
|---|---|
| R² | 0,7530 |
| RMSE | 68,41 Mg/ha |
| Pearson r | 0,8798 |

### Statistik estimasi AGBD hutan Sulawesi Selatan

| Statistik | Nilai (Mg/ha) |
|---|---|
| Rata-rata | 310,87 |
| Median | 313,96 |
| Standar deviasi | 104,70 |
| Minimum | 23,50 |
| Maksimum | 655,62 |

### Prediktor terpenting

| Peringkat | Band | Importance relatif (%) |
|---|---|---|
| 1 | A06 | 3,641 |
| 2 | A20 | 3,539 |
| 3 | A24 | 3,490 |
| 4 | A36 | 3,226 |
| 5 | A25 | 3,072 |
| 6 | A12 | 3,016 |
| 7 | A60 | 2,753 |
| 8 | A43 | 2,737 |
| 9 | A45 | 2,716 |
| 10 | A03 | 2,505 |

<img width="1496" height="669" alt="ee-chart (1)" src="https://github.com/user-attachments/assets/c2ee4858-ffc0-4f4f-8cc5-3f0c15ab8aa4" />

<img width="1496" height="669" alt="ee-chart" src="https://github.com/user-attachments/assets/9c5f9219-d6cf-4ef6-a647-fc298e693ff3" />

### Contoh hasil interaksi

Klik pada kawasan Gunung Bawakaraeng (lon 119,98164; lat -5,36050) menghasilkan AGBD estimasi **349,27 Mg/ha**, sedangkan AGBD GEDI di titik tersebut *No Data*.

### Interpretasi

- **Kinerja model baik untuk data satu tahun.** R² 0,753 berarti model menjelaskan sekitar 75% variasi AGBD GEDI pada data testing. RMSE 68,41 Mg/ha setara sekitar 22% dari rata-rata estimasi (310,87 Mg/ha).
- **Model cenderung menekan nilai ekstrem.** Pada grafik Observed vs Predicted, AGBD observasi sangat tinggi (di atas sekitar 700 Mg/ha) diprediksi jauh lebih rendah, sedangkan observasi sangat rendah cenderung diprediksi sedikit lebih tinggi. Ini pola umum Random Forest yang membuat prediksi mengarah ke rata-rata.
- **Distribusi estimasi relatif simetris.** Rata-rata (310,87) dan median (313,96) berdekatan, dengan sebaran cukup lebar (standar deviasi 104,70 Mg/ha).
- **Pengaruh prediktor tersebar.** Sepuluh band teratas hanya menyumbang sekitar 30,7% dari total importance; pada 64 band, pembagian rata akan menghasilkan sekitar 1,56% per band. Tidak ada satu band yang dominan. Band embedding bersifat abstrak sehingga importance tidak boleh ditafsirkan sebagai hubungan sebab-akibat atau sebagai besaran fisik tertentu.
- **GEDI *No Data* pada titik klik** bukan berarti tidak ada hutan. GEDI L4B adalah grid yang tidak terisi di semua sel, sedangkan estimasi model tersedia di seluruh area hutan.

## 7. Keterbatasan dan Rencana Pengembangan

**Keterbatasan**

- Resolusi sekitar 1 km (mengikuti grid GEDI L4B), sehingga detail lokal tidak tertangkap.
- Pembagian training/testing dilakukan acak, bukan berbasis blok spasial, sehingga R² dapat lebih optimistis daripada kinerja di lokasi yang benar-benar baru.
- Referensi AGBD berasal dari produk GEDI (2019 sampai 2021), bukan plot lapangan, dan prediktor hanya tahun 2020.
- Prediksi ekstrem (AGBD sangat tinggi) cenderung diremehkan.
- Mask hutan memakai MODIS (IGBP 1 sampai 5) dengan vektorisasi 500 m, sehingga batas hutan bersifat kasar.
- Legenda dibuat dari gradasi palet dengan angka yang ditulis langsung (0, 150, 300, 600+), begitu pula label proporsi 70%/30%; keduanya perlu disesuaikan manual bila parameter berubah.
- Perhitungan berjalan di server saat aplikasi dibuka, sehingga muatan awal membutuhkan waktu.

**Rencana pengembangan**

- Pemilih tahun untuk melihat perubahan AGBD multitahun.
- Tombol unduh peta estimasi dan statistik.
- Validasi dengan blok spasial dan data lapangan.
- Peta ketidakpastian dan perbandingan dengan algoritma lain.
- Statistik per kabupaten atau kawasan hutan tertentu.

## 8. Kesimpulan

Aplikasi berhasil mengemas hasil regresi Random Forest AGBD hutan Sulawesi Selatan menjadi aplikasi web interaktif yang dapat dipakai tanpa mengubah kode. Pengguna dapat menjelajahi peta estimasi dan data GEDI, memeriksa nilai di titik tertentu, serta membaca performa model langsung dari aplikasi. Model mencapai R² 0,753, RMSE 68,41 Mg/ha, dan r 0,880 pada data testing, dengan rata-rata AGBD estimasi 310,87 Mg/ha. Keterbatasan utamanya adalah resolusi 1 km dan kecenderungan model meremehkan nilai AGBD yang sangat tinggi.

## 9. Referensi

- Diniyarti. *Aplikasi Geospasial Interaktif GEE*. Geospatial Programming. https://diniyrti.github.io/geospatial-programming/pages/goespatial-gee/aplikasi-geospasial-interaktif/
- Gorelick, N., Hancher, M., Dixon, M., Ilyushchenko, S., Thau, D., & Moore, R. (2017). Google Earth Engine: Planetary-scale geospatial analysis for everyone. *Remote Sensing of Environment, 202*, 18–27.
- Breiman, L. (2001). Random Forests. *Machine Learning, 45*(1), 5–32.
- Dubayah, R., et al. (2022). *GEDI L4B Gridded Aboveground Biomass Density, Version 2.1*. ORNL DAAC. https://doi.org/10.3334/ORNLDAAC/2299
- Friedl, M., & Sulla-Menashe, D. (2022). *MCD12Q1 MODIS/Terra+Aqua Land Cover Type Yearly L3 Global 500m SIN Grid V061*. NASA LP DAAC. https://doi.org/10.5067/MODIS/MCD12Q1.061
- Google Earth Engine Data Catalog: *Google Satellite Embedding V1 Annual* (`GOOGLE/SATELLITE_EMBEDDING/V1/ANNUAL`) dan *FAO GAUL 2015 Level 1* (`FAO/GAUL/2015/level1`).
