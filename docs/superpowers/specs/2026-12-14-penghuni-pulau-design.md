# Penghuni yang hidup & pulau yang alami — rancangan singkat

Pemilik menyetujui A (rancangan di percakapan) dan meminta B dikerjakan "dengan baik dan benar";
rincian B adalah keputusan pelaksana (ditandai *[keputusan]*).

## A — Hewan bab terakhir bergiliran beraksi

**Mengapa:** bab penutup harus terasa seperti rumah yang sungguh dihuni. Kini hewan hanya bergerak
kecil di wilayah sempit; aksi besarnya hanya muncul saat disentuh, jadi dari kamera terlihat diam.

**Perilaku:**
- Saat tidak ada interaksi, setiap ±3–7 detik satu hewan menjalankan aksi besar — tidak pernah dua
  sekaligus, tidak pernah hewan yang sama dua kali berturut-turut.
  - katak melompat dari batang ke rumput lalu kembali;
  - tikus keluar dari lubang, berlari mengendus di rumput, lalu pulang;
  - tupai (aksi baru) turun dari batang, berlari ke batu di depan-kiri (≈(−3.0, 1.8)), naik dan
    duduk mengamati, lalu kembali ke batang;
  - pelatuk terbang memutar lalu hinggap lagi.
- Rute tiap giliran sedikit berbeda (varian acak), tetap di rumput/batu yang terlihat kamera, tidak
  menembus batang, siput, atau bibit.
- Setiap aksi selesai di pose asalnya → label info & cerita tetap rapi.
- Sentuhan pengguna selalu didahulukan; setelah sentuhan, giliran otomatis menunggu ±8 detik.
- Hanya berjalan saat habitat terlihat dan hewan sudah muncul penuh. Gerak dikurangi → tetap diam.

**Bentuk teknis:** pengatur giliran murni di `src/core/idleTurns.js` (fungsi dari waktu & riwayat,
teruji), memicu aksi lewat mekanisme sentuhan yang sudah ada (`pokes[id]` di habitatController).
Aksi tupai ditambahkan ke `residentActions.js`; `env.variant` mengubah rute per giliran.

## B — Bagian bawah pulau lebih alami *[keputusan]*

**Masalah:** cangkang bawah tampak seperti kue bertingkat: kerucut bundar sempurna, bibir lapis
melingkar penuh dengan tonjolan seragam.

**Tetap:** lapisan batu sedimen (kisah tanah & dinding potongan di bab biji), bibir pulau di radius 4,
irisan potong 45°–135°, ujung bawah miring, gaya low-poly flat-shaded, jumlah draw call.

**Perubahan:**
- Siluet berlobus: radius bervariasi besar per sudut (2–3 lobus) dengan fase yang bergeser menurut
  kedalaman, menghilang di bibir atas agar tetap menyambung dengan permukaan.
- Lapisan tererosi: tonjolan bibir & ceruk tiap lapis dimodulasi per sudut — di beberapa busur bibir
  hilang (muka rata), di busur lain menonjol lebih jauh.
- Beberapa taji batu menggantung di bawah bibir lapis (instanced, satu draw call bersama bongkah).
- Dinding potongan tetap tersambung karena cangkang & dinding memakai rumus yang sama.

**Anggaran:** tidak menambah draw call di laptop/HP; tes bentuk yang ada tetap lolos (bibir rim = 4,
menyempit ke ujung, ada lapis yang menggantung).
