# "Lingkar Waktu": Siklus Hidup Pohon (Dokumen Desain)

Website scrollytelling 3D. Satu pohon, satu bukit kecil, dan waktu yang berjalan setiap kali pengguna scroll.

## 1. Konsep

**Ide inti:** *Tempatnya tetap, waktunya yang berubah.* Kamera tidak berpindah ke dunia lain. Seluruh cerita terjadi di **satu diorama bukit kecil** dengan pohon di tengahnya. Yang berubah adalah usia pohon, musim, cuaca, cahaya, dan sudut pandang kamera. Pengguna merasa seperti "penjaga waktu" yang memutar jam lewat scroll.

**Nada:** tenang, puitis, hangat. Ini bukan infografis sains. Teksnya pendek, seperti catatan buku harian alam.

**Struktur loop:** cerita berakhir dengan biji baru yang jatuh dari batang tumbang. Kamera kembali ke posisi pembuka, jadi akhir cerita adalah awal cerita berikutnya. Judul "Lingkar Waktu" merujuk ke lingkar tahun pada kayu sekaligus siklus hidup.

## 2. Bab Cerita (10 bab)

| # | id | Judul | Teks (draf) | Yang terjadi di layar | Bobot scroll |
|---|----|-------|-------------|------------------------|--------------|
| 0 | `intro` | Lingkar Waktu | "Setiap hutan dimulai dari sesuatu yang bisa kau genggam." | Bukit gelap saat fajar, ada titik cahaya hangat di dalam tanah | 1 |
| 1 | `biji` | Biji | "Di bawah tanah, sebuah janji menunggu hujan." | Potongan melintang tanah (cutaway), biji bersinar, tetes hujan meresap | 1 |
| 2 | `tunas` | Tunas | "Ia memilih cahaya, tanpa pernah melihatnya." | Biji retak, akar turun, tunas muncul ke permukaan | 1 |
| 3 | `tumbuh` | Tumbuh | "Tahun demi tahun, ia menulis lingkarannya sendiri." | Batang memanjang, cabang muncul bertahap, kamera naik mengikuti batang | 1.5 |
| 4 | `semi` | Musim Semi | "Bunga pertama: tanda ia sudah dewasa." | Daun hijau muda dan bunga merah muda, kelopak beterbangan | 1 |
| 5 | `panas` | Musim Panas | "Teduhnya menjadi rumah bagi yang lewat." | Daun lebat hijau tua, matahari terik, burung kecil hinggap | 1 |
| 6 | `gugur` | Musim Gugur | "Ia belajar melepaskan." | Daun berubah jingga-merah lalu berguguran | 1 |
| 7 | `dingin` | Musim Dingin | "Diam bukan berarti berhenti." | Ranting gundul, salju turun, tanah putih | 1 |
| 8 | `tumbang` | Tumbang | "Suatu malam, badai datang menjemputnya." | Langit gelap, hujan deras, kilat, pohon roboh ke arah −X | 1.5 |
| 9 | `rumah` | Rumah Baru | "Yang tumbang tidak hilang. Ia menjadi rumah." | Batang berlumut, jamur, kumbang, siput, burung di lubang kayu, lalu biji baru jatuh dan kamera kembali ke posisi pembuka | 1.5 |

Total bobot = 11.5. Panjang halaman ≈ 100vh × total bobot × 1.2.

## 3. Gaya Visual

- **Low-poly stylized dengan flat shading.** Tanpa tekstur foto. Warna berasal dari vertex color atau material polos, jadi file kecil dan bisa dibuat lewat script Blender.
- **Pulau mengambang:** bagian atas pulau adalah bukit landai (radius 4), dan bagian bawahnya kerucut batu terbalik sedalam 3 unit dengan akar menjuntai. Pulau melayang di atas lautan awan. Di sisi +Z ada potongan (cutaway) yang memperlihatkan lapisan tanah seperti potongan kue, dan kamera menatap sisi ini di bab Biji. Detail lingkungan lengkap ada di §13.
- **Pencahayaan:** satu matahari directional (bayangan lembut, shadow map 2048), hemisphere light untuk ambient, dan fog berwarna langit supaya tepi diorama menyatu dengan latar.
- **Latar:** gradien langit vertikal (atas → bawah) dari palet bab, digambar pada sphere besar dengan shader sederhana.
- **Post-processing ringan:** vignette tipis dan bloom kecil hanya untuk cahaya biji, kilat, dan matahari. Dimatikan di mobile.

## 4. Palet Warna

### Warna UI global
| Token | Hex | Pemakaian |
|-------|-----|-----------|
| `ink` | `#1F2A24` | Teks utama di latar terang |
| `paper` | `#F4EFE6` | Teks di latar gelap, panel |
| `moss` | `#5E7C4A` | Aksen, progress bar, link |
| `bark` | `#6B4A33` | Warna batang default |

### Palet per bab (`skyTop`, `skyBottom`, `ground`, `foliage`, `accent`)
| Bab | skyTop | skyBottom | ground | foliage | accent |
|-----|--------|-----------|--------|---------|--------|
| intro | `#2B211B` | `#4A3628` | `#5A4030` | `#6E9B4A` | `#F2D38A` |
| biji | `#2B211B` | `#4A3628` | `#5A4030` | `#9BC25A` | `#F2D38A` |
| tunas | `#F6D7B0` | `#FBEFD9` | `#7A5A3C` | `#9BC25A` | `#F2D38A` |
| tumbuh | `#BFE0E8` | `#F3F1E4` | `#8DB25E` | `#6E9B4A` | `#FFD66B` |
| semi | `#F5D6DC` | `#FFF3EC` | `#A7C77A` | `#A7C77A` | `#F2B8C6` |
| panas | `#8EC9E8` | `#E8F4F2` | `#6FA34A` | `#3F7D3A` | `#FFD66B` |
| gugur | `#F2C38F` | `#F8E6CF` | `#B59A5A` | `#D9822B` | `#B5462E` |
| dingin | `#C9D6E3` | `#EEF2F6` | `#F7F9FB` | `#4A3A31` | `#9AAFC4` |
| tumbang | `#3C4656` | `#7D7A86` | `#4F5A3E` | `#3F5A35` | `#F4F1FF` |
| rumah | `#E9C98F` | `#F5EBD6` | `#6F8F3A` | `#6F8F3A` | `#D96C4A` |

Transisi antar bab: semua warna di-interpolasi linear (RGB) selama 25% terakhir bab sebelumnya ke 25% pertama bab berikutnya. Teks memakai `paper` jika luminans `skyBottom` < 0.4, selain itu `ink`.

## 5. Tipografi & Layout

- **Display:** *Fraunces* (serif, variable, optical size). Judul bab 56–88px (clamp), weight 300, italic untuk kata kunci.
- **Body:** *Inter*, 18px, line-height 1.6, maks 32ch per baris.
- Font di-self-host lewat `@fontsource`, tanpa CDN.
- **Layout teks:** satu blok teks per bab, menempel di kiri (desktop) atau di bawah (mobile), dengan latar panel semi-transparan `paper` 70% + blur 8px saat langit terang. Teks muncul dengan fade + naik 24px.
- **Navigasi:** progress bar vertikal tipis di kanan berisi 10 titik bab (bisa diklik untuk loncat ke bab). Ada nomor bab kecil "03 / 10".
- **Pembuka:** layar loading berisi lingkaran lingkar-tahun yang menggambar dirinya sesuai progres loading.

## 6. Bentuk Objek (dibuat lewat script Blender)

Satuan: 1 unit = ±1 meter. Pangkal pohon di titik asal (0,0,0), permukaan tanah di y=0 (Three.js, Y ke atas).

| Aset | File | Bentuk | Nama objek wajib | Batas segitiga |
|------|------|--------|------------------|----------------|
| Pulau | `terrain.glb` | Atas: bukit landai radius 4, puncak y=0.3, bergelombang halus. Bawah: kerucut batu terbalik sampai y=−3, permukaan bersudut-sudut. Cutaway 90° di sisi +Z memperlihatkan 3 lapisan tanah (`#7A5A3C`, `#5A4030`, `#3E2C21`) + batu. 8 akar menjuntai 0.5–1.5 unit di bawah pulau. | `Terrain`, `Underside`, `Cutaway`, `Rocks`, `HangingRoot_<nn>` | 6.000 |
| Lingkungan | `environment.glb` | Mesh dasar untuk instancing dan objek kecil (lihat §13.1) | `GrassTuft`, `Flower`, `Pebble`, `Bush_<nn>`, `FloatRock_<nn>`, `Cloud_<nn>`, `FarIsland_<nn>`, `Worm`, `OldRoot_<nn>`, `BuriedStone_<nn>` | 6.000 |
| Biji | `seed.glb` | Bentuk tetes/almond 0.12 unit, dua belahan terpisah agar bisa "retak" | `Seed_L`, `Seed_R` | 400 |
| Tunas | `sprout.glb` | Batang melengkung 0.35 unit + 2 daun kotiledon + akar 3 cabang | `Sprout_Stem`, `Sprout_Leaf_0`, `Sprout_Leaf_1`, `Sprout_Root` | 800 |
| Pohon | `tree.glb` | Batang meruncing tinggi 6, cabang rekursif 3 level (seed acak tetap = 7), 24 gumpalan daun icosphere low-poly, 60 kuntum bunga kecil, akar di permukaan | `Trunk`, `Branch_<level>_<nn>`, `Leaves_<nn>`, `Blossom_<nn>`, `Roots` | 25.000 |
| Batang tumbang | `log.glb` | Batang horizontal panjang 5 + tunggul, lubang di sisi, lumut (gumpalan pipih), 7 jamur | `Log`, `Stump`, `Moss_<nn>`, `Mushroom_<nn>` | 8.000 |
| Makhluk | `critters.glb` | Burung kecil, kumbang, siput, semuanya sangat sederhana | `Bird`, `Beetle`, `Snail` | 2.000 |

Pivot penting:
- Setiap `Branch_*` dan `Leaves_*` punya origin di titik tempelnya, agar bisa di-scale dari 0 → 1 saat tumbuh.
- `Trunk` ber-origin di pangkal. Pohon roboh dengan memutar grup pohon pada sumbu Z, dengan pivot di pangkal.

Total semua GLB (Draco) ≤ 3 MB, total segitiga file ≤ 56.000. Segitiga yang tampil di layar termasuk instancing ≤ 150.000.

## 7. Pergerakan Kamera

Kamera mengikuti **satu kurva Catmull-Rom** untuk posisi dan satu kurva untuk titik tatap (target). Satu keyframe per bab, di-scrub langsung oleh scroll (`scrub: 1` di GSAP untuk sedikit inersia). FOV 35° (kesan miniatur), naik ke 45° hanya di bab Tumbang untuk kesan dramatis.

| Bab | Posisi kamera | Target | Gerak/karakter |
|-----|---------------|--------|----------------|
| intro | (0, 2.5, 9) | (0, 0.5, 0) | Wide shot, diorama utuh, sangat pelan berayun (idle sway ±0.1) |
| biji | (0, −0.6, 2.2) | (0, −0.5, 0) | Turun ke bawah tanah, menatap cutaway, close-up biji |
| tunas | (0.6, 0.25, 1.2) | (0, 0.2, 0) | Makro sejajar tanah, "mata semut" |
| tumbuh | (2.5, 3.0, 6.0) | (0, 3.0, 0) | Naik vertikal mengikuti batang yang memanjang |
| semi | (5.0, 4.0, 7.0) | (0, 3.5, 0) | Mundur perlahan, kanopi bunga terlihat penuh |
| panas | (−6.0, 3.0, 6.0) | (0, 3.5, 0) | Orbit 90° ke kiri, matahari di belakang pohon (backlight) |
| gugur | (−7.0, 2.0, −3.0) | (0, 3.0, 0) | Orbit lanjut ke belakang, sudut rendah, daun jatuh melintas |
| dingin | (0, 9.0, 6.0) | (0, 2.5, 0) | Naik tinggi, sudut atas, hening |
| tumbang | (4.0, 1.5, 5.0) | (0, 2.0, 0) | Rendah dan dekat, sedikit kamera goyang (shake 0.03) saat kilat |
| rumah | (−2.5, 0.6, 1.8) → (0, 2.5, 9) | (−2.5, 0.3, 0) → (0, 0.5, 0) | Makro di batang berlumut, lalu pull-back ke posisi intro untuk menutup loop |

Bab `rumah` punya dua keyframe (makro di 0–60%, kembali ke intro di 60–100%).

**Zona tahan (hold) agar teks bisa dibaca:** setiap keyframe punya zona tahan selebar 40% dari rentang babnya, berpusat di keyframe. Di dalam zona ini kamera hanya bergerak drift sangat pelan (maksimal 3% jarak ke keyframe berikutnya). Perpindahan antar keyframe terjadi di luar zona tahan dengan easing `smoothstep`. Jadi setiap bab punya ritme: **tiba → diam dan membaca → berangkat**. Teks bab muncul saat zona tahan dimulai dan memudar saat zona berakhir.

**Gerak hidup saat diam:** kamera selalu berayun idle ±0.08 unit dengan periode 8 detik (berbasis waktu, bukan scroll), kecuali saat reduced-motion.

## 8. Animasi Objek per Bab

- **growth** (0–1): 0 di biji/tunas, naik linear selama bab `tumbuh` sampai 1. Batang: `scale.y = lerp(0.05, 1, growth)`. Cabang level L muncul saat `growth > L × 0.25`, scale 0 → 1 dengan easing `back.out`. Daun muncul saat `growth > 0.8`.
- **Musim:** warna `Leaves_*` = `palette.foliage`. Bunga terlihat hanya di `semi`. Di `gugur` daun mengecil 1 → 0.3 seiring daun jatuh. Di `dingin` daun scale 0 dan permukaan tanah berwarna salju.
- **Partikel** (satu sistem InstancedMesh, maks 600 instance): `rain` (biji, tumbang), `petal` (semi), `leaf` (gugur), `snow` (dingin), `firefly` (rumah).
- **Tumbang:** pada 40–80% bab, grup pohon berputar `rotation.z` 0 → +88° (roboh ke −X) dengan easing `power2.in`, lalu ada sedikit pantulan. Kilat = flash cahaya ambient + bloom pada 20% dan 35%.
- **Rumah:** pohon disembunyikan dan diganti `log.glb` (crossfade dengan dissolve tidak perlu, cukup pertukaran saat kamera tertutup gelap 0–5%). Lumut dan jamur tumbuh (scale 0 → 1, staggered). Makhluk bergerak di jalur kecil. Pada 60% satu biji jatuh dari batang ke tanah, lalu loop.

## 9. Interaksi & Aksesibilitas

- Scroll adalah satu-satunya input wajib. Klik titik bab → `scrollTo` ke awal bab.
- Gerak mouse → parallax kamera kecil (±0.15 unit), dimatikan di perangkat sentuh.
- `prefers-reduced-motion`: tanpa scrub/inersia, kamera berpindah dengan crossfade 400ms per bab, partikel dimatikan, dan kamera tidak goyang.
- **Tanpa WebGL:** tampilkan versi statis berupa 10 gambar render (dibuat dari Blender) + teks yang sama.
- Semua teks bab ada di DOM (bisa dibaca screen reader, bisa diindeks). Canvas diberi `aria-hidden="true"`.
- Kontras teks minimal 4.5:1 terhadap panel.

## 10. Performa

- Target 60 fps di laptop dengan GPU terintegrasi, ≥ 30 fps di ponsel kelas menengah.
- `devicePixelRatio` dibatasi 2 (desktop) / 1.5 (mobile).
- Mobile (lebar < 768px): bayangan 1024, tanpa bloom, partikel maks 250.
- Render hanya saat ada perubahan (scroll, animasi aktif, partikel). Diam jika tab tersembunyi.

## 11. Teknologi

- Vite 6, Three.js r17x (terbaru), GSAP 3 + ScrollTrigger, Vitest.
- Vanilla JS (ES modules), tanpa framework UI.
- Blender 5.2 (sudah terpasang di komputer) lewat CLI (`--background --python`) untuk membuat semua aset dan render fallback statis.

## 12. Di Luar Cakupan

Audio/musik, multi-bahasa (hanya bahasa Indonesia), CMS, dan model buatan tangan (semua dibuat lewat script; boleh diganti manual nanti selama nama objek sama).

## 13. Lingkungan & Atmosfer (Pulau Mengambang)

### 13.1 Isi pulau dan sekitarnya

| Elemen | Bentuk | Jumlah & penempatan | Tampil di bab |
|--------|--------|---------------------|---------------|
| Rumput (`GrassTuft`) | 3–5 bilah pipih meruncing, tinggi 0.15–0.3 | 900 instance (variasi warna ±14% & tinggi per rumpun), sebar acak (seed 11) di permukaan atas, tidak dalam radius 0.4 dari pohon | Semua kecuali `biji` (tertutup kamera); warna = `palette.ground` digelapkan 10% di pangkal |
| Bunga liar (`Flower`) | Batang + 5 kelopak low-poly | 80 instance, dalam kelompok 3–6 | Muncul (scale 0→1) di `semi`, tetap di `panas`, layu (scale →0) di `gugur`, tumbuh lagi di `rumah` |
| Kerikil (`Pebble`) | Icosphere subdiv 0 gepeng | 60 instance di tepi pulau | Semua |
| Semak (`Bush_00…05`) | 2–3 gumpalan icosphere | 6, di tepi pulau sisi −Z dan ±X (bukan di jalur kamera) | Semua; warna mengikuti `foliage` dengan lightness −15% |
| Batu melayang (`FloatRock_00…04`) | Batu kecil bersudut | 5, mengorbit pulau pada radius 5.5–7, y −1…−3, satu putaran per 90 detik | Semua |
| Awan (`Cloud_00…05`) | Gabungan 4–6 icosphere pipih | 6, melayang di radius 8–14, y 2–7; bergerak searah angin lalu muncul ulang di sisi berlawanan | Semua; warna = `skyBottom` dicerahkan 10%, menggelap ke `#59606E` di `tumbang` |
| Lautan awan | Bidang besar r=40 di y=−6, displacement halus, opasitas di tepi memudar | 1 | Semua; warna = `skyBottom` |
| Pulau jauh (`FarIsland_00…02`) | Siluet pulau kecil berpohon | 3, jarak 25–35, tertutup fog sehingga tampak samar | Semua |
| Detail bawah tanah | `OldRoot_00…03` (akar tanaman lain), `BuriedStone_00…05`, `Worm` (cacing, bergerak pelan) | Di dalam cutaway, sekitar biji | Terlihat jelas hanya di `biji` dan `tunas` |
| Matahari / bulan | Cakram billboard + halo bloom | 1 matahari, 1 bulan, posisi dari tabel §13.2 | Sesuai kolom `langit` |
| Bintang | `Points`, 300 titik di kubah langit | – | Opasitas sesuai kolom `bintang` |
| Burung (dari `critters.glb`) | `Bird` | 2 hinggap di cabang (`semi`, `panas`); kawanan 5 burung terbang melintas dalam busur (`semi`, `panas`, `rumah`) | Lihat kolom |
| Kupu-kupu | 2 segitiga yang mengepak (dibuat di JS) | 3 ekor di sekitar bunga | `semi`, `panas` |

### 13.2 Pencahayaan & atmosfer per bab

Arah matahari: `elev` = derajat dari horizon, `azim` = derajat mengelilingi sumbu Y (0° = arah +Z, yaitu arah kamera intro; 90° = +X). Posisi lampu = 20 × (cos elev · sin azim, sin elev, cos elev · cos azim).

| Bab | elev / azim | Warna cahaya | Intensitas matahari | Intensitas hemi | Fog near / far | Angin (0–1) | Langit | Bintang |
|-----|-------------|--------------|---------------------|-----------------|----------------|-------------|--------|---------|
| intro | 5° / 100° | `#FFB27A` | 0.6 | 0.35 | 10 / 30 | 0.10 | matahari terbit | 0.6 |
| biji | 5° / 100° | `#FFB27A` | 0.3 | 0.25 | 10 / 30 | 0.10 | matahari | 0.3 |
| tunas | 15° / 110° | `#FFC98F` | 1.2 | 0.55 | 14 / 40 | 0.15 | matahari | 0 |
| tumbuh | 35° / 130° | `#FFE6B8` | 2.0 | 0.75 | 16 / 45 | 0.20 | matahari | 0 |
| semi | 45° / 150° | `#FFF1D6` | 2.2 | 0.85 | 16 / 45 | 0.25 | matahari | 0 |
| panas | 65° / 230° | `#FFF8E7` | 3.0 | 1.00 | 20 / 55 | 0.15 | matahari | 0 |
| gugur | 20° / 250° | `#FF9F5A` | 1.6 | 0.65 | 14 / 40 | 0.45 | matahari | 0 |
| dingin | 25° / 200° | `#DCE6F2` | 1.2 | 0.90 | 10 / 32 | 0.20 | matahari pucat | 0 |
| tumbang | 40° / 300° | `#8FA3C8` | 0.4 | 0.30 | 6 / 22 | 1.00 | bulan (tertutup awan) | 0 |
| rumah | 12° / 260° | `#FFC27A` | 1.5 | 0.70 | 14 / 40 | 0.10 | matahari senja | 0.2 → 0.6 di akhir |

Semua nilai di-interpolasi di perbatasan bab seperti palet (§4). Matahari ↔ bulan bertukar dengan crossfade di perbatasan `dingin`/`tumbang` dan `tumbang`/`rumah`. Di bab `panas`, azimut 230° menempatkan matahari di belakang pohon relatif terhadap kamera, sehingga daun tampak bercahaya dari belakang (backlight).

**Warna bayangan:** warna `ground` HemisphereLight = `palette.ground` dicampur 50% dengan `#2B2440` (bayangan keunguan yang hangat, bukan hitam). Di `dingin` dicampur dengan `#6F86A6` (bayangan biru).

### 13.3 Variasi warna & material
- Setiap gumpalan daun `Leaves_nn` mendapat variasi lightness ±8% dari `foliage` (seed tetap per indeks) agar kanopi tidak datar. Di `gugur`, sepertiga gumpalan memakai `accent` (merah) dan sisanya `foliage` (jingga).
- Batang: `#6B4A33`, sisi yang terkena salju di `dingin` mendapat lapisan putih di permukaan yang menghadap atas (normal.y > 0.6).
- Sisi bawah pulau: batu `#6E6259` dengan gradasi gelap ke bawah (vertex color) agar pulau terlihat "berat".
- Semua material `MeshStandardMaterial`, `flatShading: true`, roughness 0.9, metalness 0.

### 13.4 Gerakan ambient (berbasis waktu, berjalan terus)
| Gerakan | Detail | Dipengaruhi |
|---------|--------|-------------|
| Pulau melayang | Naik turun ±0.05 unit, periode 6 detik | – |
| Angin pada rumput | Vertex shader: ujung bilah bergoyang `0.08 × angin`, gelombang berjalan searah angin | `angin` |
| Angin pada pohon | Gumpalan daun berayun ±`0.03 × angin` unit, cabang berputar ±`1° × angin`, fase berbeda tiap gumpalan | `angin` |
| Awan | Bergerak `0.2 + 0.8 × angin` unit/detik | `angin` |
| Batu melayang | Orbit pelan + berputar pada porosnya | – |
| Burung & kupu-kupu | Jalur kurva tertutup; burung hinggap mengangguk setiap 2–4 detik | bab aktif |
| Kunang-kunang (`rumah`) | Berkedip (opasitas sinus, fase acak) | – |

Saat `prefers-reduced-motion`: semua gerakan ambient dimatikan kecuali awan (diperlambat 4×).

## 14. Keputusan Tambahan (2026-12-11)

### 14.1 Keputusan pemilik proyek
- **Musim:** tetap 4 musim dengan pohon generik (tanpa spesies tertentu). Dunianya dongeng, jadi tidak perlu akurat secara iklim.
- **Deploy:** Vercel (build `vite build`, output `dist/`, base path `/`).
- **Suara:** tidak ada.
- **Petunjuk gulir:** di bab `intro` tampil teks kecil "Gulir untuk memulai" dengan ikon panah turun yang bergerak naik-turun pelan (±6px, 1.6 detik). Teks memudar setelah scroll pertama melewati 2% progres dan tidak muncul lagi selama sesi itu. Saat reduced-motion, panah tidak bergerak.
- **Tombol ulang:** muncul saat progres ≥ 0.97, dengan label "Ulangi dari awal" dan ikon lingkaran. Saat diklik, halaman di-scroll halus ke atas dalam 2.5 detik (instan saat reduced-motion), lalu fokus keyboard pindah ke judul intro.

### 14.2 Detail teknis yang ditetapkan
- **Mode debug:** URL `?debug` menampilkan panel lil-gui berisi slider progres, pilihan bab, nilai `SceneState` saat ini, fps, dan jumlah draw call. Panel ini tidak ikut terpasang di build produksi tanpa `?debug` (dimuat lewat dynamic import).
- **Refresh di tengah halaman:** `history.scrollRestoration = 'auto'`, dan setelah aset termuat `ScrollTrigger.refresh()` lalu adegan langsung di-render sesuai posisi scroll, tanpa animasi dari awal.
- **Urutan pemuatan:** `terrain`, `environment`, `seed`, `sprout`, dan `tree` dimuat sebelum loading screen hilang. `log` dan `critters` dimuat di latar belakang setelahnya. Jika pengguna sampai ke bab `tumbang` sebelum keduanya selesai, tampilkan indikator kecil "memuat…" di pojok.
- **Dukungan browser:** dua versi terakhir Chrome, Edge, Firefox, dan Safari (termasuk iOS Safari 17+). Membutuhkan WebGL2; tanpa WebGL2 tampil versi statis.
- **Keyboard:** scroll bawaan browser (Space, PageDown, panah) tetap berfungsi. Titik navigasi bab dan tombol ulang bisa difokus dengan Tab dan memiliki `focus-visible` outline berwarna `moss`.
- **Meta dasar:** `<title>Lingkar Waktu</title>`, `lang="id"`, `meta description` berisi kalimat bab intro.
