# Tunggang Naga: Dokumen Desain

Mode bonus di akhir cerita *Ring by Ring*: pengunjung menunggangi naga dan terbang bebas menjelajahi dunia fantasi di sekitar pulau.

## 1. Maksud dan alasan

Selama cerita, dunia di sekitar pulau (daratan bawah dengan sungai dan danau, pegunungan, pulau-pulau melayang, kawanan burung, naga dan anaknya) hanya terlihat sekilas dari jalur kamera yang tetap. Mode ini adalah **hadiah setelah cerita selesai**: pengunjung bebas menjelajahi dunia itu sendiri dari punggung naga, dengan kendali sesederhana menyetir mobil.

Pengalaman yang dituju: tenang dan memukau, seperti terbang santai. Bukan game yang menegangkan.

## 2. Sasaran, bukan sasaran, anti-sasaran

**Sasaran**
- Di bab terakhir (*A New Home*), naga induk yang merah hinggap di pulau tetangga yang terikat akar ke pulau utama.
- Di laptop, naga itu bisa diklik. Muncul layar loading singkat, lalu pengunjung terbang dengan kamera orang ketiga di belakang naga.
- Kendali seperti menyetir: W/S mempercepat dan memperlambat, A/D berbelok (naga miring sendiri), Spasi naik, Shift turun, dan seret mouse untuk melihat sekeliling.
- Anak naga ikut terbang menemani, berpindah-pindah posisi di sekitar naga yang ditunggangi, memakai perilaku pengikut yang sudah ada.
- Batas dunia tidak terlihat (samping, atas, bawah) dan tidak bisa dilewati.
- Tombol Esc atau "Land" mengembalikan naga ke pulau tetangga, lalu pengunjung kembali ke akhir cerita.

**Bukan sasaran**
- Tanpa skor, misi, cincin yang harus dilewati, atau waktu.
- Tanpa sosok penunggang. Yang terlihat hanya naga.
- Tidak ada di HP atau tablet sentuh.
- Musim tidak berganti selama terbang. Dunia memakai suasana bab terakhir.

**Anti-sasaran** (gagal walaupun secara teknis berjalan)
- Membuat situs lebih lambat bagi orang yang hanya membaca cerita. Kode mode ini tidak boleh ikut termuat sebelum naga diklik.
- Terasa seperti menabrak dinding. Batas dunia harus terasa seperti udara yang mendorong balik dengan halus.
- Membuat mual: kamera tidak boleh tersentak, berputar liar, atau terlalu cepat.
- Merusak cerita: setelah turun, halaman harus kembali persis ke akhir cerita dalam keadaan normal.
- Frame rate jatuh di laptop biasa sampai terasa patah-patah.

## 3. Batasan

- Dibangun di atas adegan, renderer, dan loop render yang sudah ada (`src/main.js`, `src/scene/stage.js`). Tidak ada halaman atau dunia kedua.
- Kode mode tunggang dimuat lewat `import()` dinamis saat naga diklik, sehingga Vite memisahkannya ke chunk tersendiri.
- **Khusus laptop**: hanya aktif bila perangkat punya pointer halus dan keyboard (`matchMedia('(pointer: fine)')` dan bukan layar sentuh utama) serta lebar ≥ 1024 px. Di perangkat lain naga tetap terlihat hinggap, tetapi tidak bisa diklik dan tidak ada petunjuk.
- `prefers-reduced-motion`: mode tetap tersedia, tetapi kecepatan maksimum lebih rendah, tanpa guncangan kamera, dan kepakan sayap pelan (naga yang ada sudah mendukung `reducedMotion`).
- Tanpa pustaka fisika. Tabrakan dihitung dari bentuk dunia yang sudah diketahui.
- Mengikuti alur kerja proyek: test lebih dulu (Vitest), suite lengkap, build, lalu commit tanpa baris co-author.

## 4. Pendekatan yang dipertimbangkan

| | Pendekatan | Kelebihan | Kekurangan |
|---|---|---|---|
| **A (dipilih)** | Mode di adegan yang sama, dimuat saat diklik; mengambil alih kamera dan naga yang ada | Peralihan mulus tanpa pindah dunia, unduhan kecil, dunia identik dengan yang dilihat | Kamera melihat lebih banyak sekaligus, sehingga beban GPU naik dan perlu diukur |
| B | Halaman atau dunia terpisah khusus terbang | Dunia bisa dibuat lebih luas dan detail | Memuat ulang semuanya, peralihan patah, bertentangan dengan konsep "naga di pulau itu" |
| C | Seperti A, plus mesin fisika (Rapier/cannon) | Tabrakan presisi | Tambahan unduhan ±1 MB, presisi yang tidak dibutuhkan untuk terbang santai |

Pemilik memilih **A**.

## 5. Desain

### 5.1 Naga hinggap (bagian cerita, selalu termuat)
- **Pulau tetangga diperbesar** (`NEIGHBOUR` di `archipelago.js`, ±(−17, −1.8, −11), terikat dua akar ke pulau utama). Ukurannya naik dari 1,7 menjadi sekitar 4 (2–2,5 kali), cukup untuk naga merah (bentang sayap ±10, badan sampai ekor ±6) berdiri dengan sayap terlipat. Vegetasi dan titik kait akarnya ikut menyesuaikan, dan posisinya digeser seperlunya supaya tidak bertabrakan dengan pulau utama atau menutupi jalur kamera cerita. Perubahan ini terlihat di semua bab, dan pemilik sudah menyetujuinya.
- Di bab `rumah`, naga induk meluncur turun dan hinggap di pulau tetangga itu. Pose hinggap: kaki menapak, sayap terlipat, leher sedikit terangkat, kepala sesekali menoleh, ekor bergoyang pelan.
- **Waktu hinggap** *(keputusan perancang)*: di bab `rumah`, naga terbang seperti biasa (berdasarkan waktu) selama judul dan tur penghuni. Saat progres lokal bab berada di 0,70–0,80, posisinya dicampur dari lintasan terbangnya ke jalur turun menuju tempat hinggap, mengikuti progres scroll. Sejak 0,80 ia hinggap penuh. Bila pengunjung scroll mundur, ia lepas landas lagi melalui jalur yang sama.
- Naga baru bisa diklik setelah hinggap penuh (progres lokal ≥ 0,80, bersama epilog).
- Setelah turun dari tunggangan, halaman kembali ke posisi scroll persis saat naga diklik.
- Anak naga tetap terbang, berputar dekat pulau tetangga di sekitar induknya yang hinggap. Perilaku pengikut (`follow` / `companionPose`) saat ini terikat pada lintasan terbang induk yang tetap, jadi perlu dibuat agar bisa mengikuti posisi dan arah induk yang sebenarnya, baik saat hinggap maupun saat dikendalikan pengunjung. *(keputusan perancang)*
- Di laptop, naga hinggap mendapat titik ketuk seperti hewan lain, berlabel **"Ride the dragon"**, dengan hotspot dan kartu yang memakai gaya yang sudah ada.

### 5.2 Masuk
1. Klik naga atau titik ketuknya → `import('./ride/…')` dimulai, dan muncul cincin loader yang sama dengan loader situs (ditumpuk di atas adegan, tidak buram penuh).
2. Selama memuat dan menyiapkan (shader pose terbang, dan lain-lain): scroll halaman dikunci dan teks cerita disembunyikan.
3. Kamera berpindah mulus (±1,5 s) dari kamera cerita ke posisi orang ketiga di belakang naga, lalu naga lepas landas dengan kepakan kuat.
4. Muncul panel petunjuk kecil (W/S, A/D, Spasi/Shift, seret, Esc) yang memudar setelah beberapa detik atau begitu pengunjung mulai mengendalikan, serta tombol **"Land"** yang selalu terlihat.

### 5.3 Terbang
- **Model gerak arkade:**
  - Kecepatan maju diatur W/S dengan batas minimum (naga tidak pernah diam di udara) dan maksimum.
  - A/D mengubah laju belok. Naga miring ke dalam belokan sebanding laju belok.
  - Spasi/Shift mengubah laju naik/turun. Hidung naga ikut menukik atau mendongak sedikit.
  - Tanpa input, naga meluncur stabil dan perlahan kembali datar.
- **Animasi:** memakai rig dan pose naga yang ada. Kepakan lebih kuat saat mempercepat atau naik, meluncur saat menurun atau memperlambat.
- **Kamera:** di belakang dan sedikit di atas naga, mengikuti dengan pegas (ada keterlambatan halus, tidak kaku). Seret mouse memutar kamera mengelilingi naga dan kembali pelan ke belakang saat dilepas. FOV sedikit melebar pada kecepatan tinggi.
- **Anak naga:** memakai `follow` dan `companionPose` yang sudah ada, dengan naga yang ditunggangi sebagai induk.
- **Cerita:** dibekukan pada keadaan bab terakhir. Kawanan burung, awan, dan kunang-kunang tetap hidup.

### 5.4 Batas dunia (tidak terlihat)
- **Samping:** lingkaran berjari-jari ±185 dari pulau, dipasang di luar gunung api (r ≈ 165, kaki ±30) dan pulau-pulau terjauh (r ≈ 180) sehingga semuanya bisa didekati, tetapi masih sebelum kabut tepi dunia (daratan bawah `SPAN` = 200). Mulai ±20 sebelum batas, naga dibelokkan halus kembali ke dalam. Dorongan batas dan dorongan gunung dijumlahkan, sehingga naga tidak terjepit. *(keputusan perancang)*
- **Atas:** plafon di sekitar y ≈ 70. Di dekatnya laju naik meredup sampai nol, lalu naga mendatar sendiri.
- **Bawah:** jarak aman di atas permukaan daratan bawah, yaitu bola berjari-jari 600 dengan puncak y = −30 (`createLowlands`, `surfaceY`). Naga tidak bisa turun lebih rendah dan terangkat halus bila mendekat.
- **Gunung:** tiap gunung didekati sebagai kerucut dari posisinya dan `userData.foot` (beserta tingginya). Naga terdorong ke atas atau ke samping.
- **Pulau melayang** (pulau utama, pulau tetangga, kepulauan): didekati sebagai bola dari posisi dan `userData.size`. Naga terdorong keluar.
- Semua dorongan bersifat gaya halus yang bertambah kuat saat makin dekat, bukan berhenti mendadak. Naga tidak pernah menembus apa pun.

### 5.5 Keluar
- Esc atau "Land" → naga terbang kembali sendiri ke pulau tetangga (pengunjung tidak lagi mengendalikan, kamera mengikuti) lalu hinggap. Setelah itu kamera berpindah mulus kembali ke kamera cerita bab terakhir, scroll dibuka, dan teks kembali.
- Bila tab disembunyikan atau jendela kehilangan fokus, naga meluncur tenang (input dilepas). Tidak ada keluar otomatis.

### 5.6 Performa
- Target: rata-rata ≤ 16,7 ms per frame di laptop dengan GPU terintegrasi, sama seperti cerita. Ukur ulang dengan pengukuran frame yang dipakai untuk optimasi transisi.
- Resolusi adaptif yang sudah ada tetap berlaku.
- Chunk mode tunggang dimuat hanya saat diklik. Ukuran chunk dicatat di laporan.

## 6. Diputuskan oleh pemilik
- Pulau tetangga diperbesar supaya naga bisa berdiri di atasnya.
- Hanya di akhir cerita (bab *A New Home*), bukan di setiap bab.
- Khusus laptop, tidak ada di HP.
- Orang ketiga, tanpa sosok penunggang; tujuannya melihat sekeliling, tanpa misi.
- Batas dunia di samping dan atas yang tidak terlihat dan tidak bisa dilewati.
- Dimuat saat naga diklik, dengan loading.
- Kendali seperti menyetir (opsi 1).
- Pendekatan A.

## 7. Keputusan perancang (bisa dikoreksi pemilik)
- Naga yang ditunggangi adalah naga induk yang merah, bukan naga baru.
- Anak naga ikut terbang menemani.
- Di HP naga hinggap terlihat tetapi tidak bisa diklik, tanpa pesan "coba di laptop".
- Batas bawah (tanah, gunung, pulau) ditambahkan selain batas samping dan atas yang diminta.
- Batas terasa seperti dorongan udara yang halus, bukan dinding keras.
- Keluar lewat Esc atau tombol "Land"; naga pulang sendiri lalu hinggap.
- Label tombol dalam bahasa Inggris ("Ride the dragon", "Land"), sama seperti seluruh situs.

## 8. Diserahkan kepada pembangun
- Angka-angka penyetelan: kecepatan, laju belok, kekuatan dorongan batas, jarak dan kekakuan pegas kamera, FOV.
- Struktur berkas di dalam chunk tunggang dan cara mengunci scroll.
- Cara membuat pose hinggap dari rig yang ada.
- Bentuk persis kerucut gunung dan bola pulau untuk tabrakan, selama naga tidak pernah terlihat menembus apa pun.
- Pengaturan titik ketuk dan label agar konsisten dengan hotspot yang ada.
