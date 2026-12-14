# Langit Bergaya Lukisan — Desain

**Tanggal:** 2026-12-14
**Status:** menunggu persetujuan pemilik

## Maksud

Langit "Ring by Ring" saat ini hanya gradasi dua warna dengan sedikit kabut cakrawala, cahaya matahari,
bulan, dan bintang. Pemilik ingin langit yang ikut bercerita: tiap bab punya suasana langit sendiri sesuai
sembilan foto acuan yang ia berikan, dengan **gaya lukisan lembut** yang menyatu dengan dunia low-poly
(bukan foto realistis).

## Tujuan

- Tiap bab punya langit yang dikenali dari foto acuannya (tabel di bawah).
- Peralihan antar bab mulus saat scroll, tanpa dua langit bertumpuk.
- Awan langit bergeser pelan tertiup angin (berhenti bila pengguna memilih gerak dikurangi).
- Tetap ringan: satu kubah, satu draw call, aman di HP.

## Bukan tujuan

- Tidak memakai foto acuan sebagai gambar (ada watermark & hak cipta; gayanya juga bertabrakan).
- Tidak mengganti awan 3D low-poly yang sudah ada — awan itu tetap di depan langit.
- Tidak mengubah pencahayaan, arah matahari, atau alur cerita.

## Anti-tujuan (gagal walau "jalan")

- Langit terlihat seperti foto ditempel di belakang pulau low-poly.
- Kabut, pulau jauh, dan dataran bawah tidak lagi senada dengan cakrawala (garis sambungan terlihat).
- Teks cerita jadi sulit dibaca karena nada terang/gelapnya salah.
- Frame patah-patah di HP karena shader langit terlalu berat.

## Pendekatan (dipilih pemilik: 1)

1. **Shader melukis langit di kubah (dipilih).** Gradasi berlapis + awan prosedural + sinar matahari,
   bima sakti, bulan sabit, celah badai; semua dari angka per bab yang dibaurkan saat scroll. Peralihan
   mulus, ringan.
2. Lukisan langit jadi per bab (gambar dibuat terprogram, diganti per bab) — peralihan berupa dua gambar
   memudar bertumpuk, unduhan bertambah, awan diam.
3. Kartu awan di sekeliling pulau — ada kedalaman, tapi berat dan rawan terlihat seperti potongan kertas.

## Suasana per bab (dari foto acuan pemilik)

| Bab | Foto | Langit |
|---|---|---|
| Pembuka, Biji | 1 | malam biru tua, banyak bintang, pita bima sakti samar, **bulan sabit**, cakrawala sedikit lebih terang |
| Tunas | 2 | matahari terbit keemasan, **berkas sinar** menyebar, awan gumpal bertepi jingga terang |
| Tumbuh | 3 | biru jernih di atas → kuning-jingga di cakrawala, awan kecil tipis berserakan |
| Semi | 4 | biru muda lembut, awan putih halus, berkas sinar menyorot miring |
| Panas | 5 | biru pekat terik, awan kumulus putih tebal, matahari menyilaukan |
| Gugur | 6 | sapuan awan tipis memanjang merah muda–jingga–lembayung memenuhi langit |
| Dingin | 7 | mendung putih rata berkabut, langit & cakrawala hampir menyatu |
| Badai | 8 | awan gelap bergulung, **satu celah terang** tempat cahaya menerobos |
| Rumah Baru | 9 | biru sore dengan awan keemasan bertepi merah muda |

Catatan: foto 3 bersuasana senja/subuh, bukan pagi cerah seperti langit Tumbuh sekarang. Desain
mengikuti foto (keputusan pemilik: ikuti foto kecuali dikatakan lain). Arah & warna cahaya matahari
tetap seperti sekarang.

## Desain

### Yang dilihat pengunjung
Saat scroll, langit di belakang pulau berganti suasana bersama musim: malam berbintang dengan bulan
sabit → fajar keemasan bersinar → senja biru-jingga → langit semi berkas cahaya → biru terik berawan
tebal → sapuan merah muda-jingga → mendung putih → badai gelap dengan celah terang → sore keemasan.
Awan langit melayang pelan. Saat menunggang naga, langit yang sama terlihat dari segala arah.

### Isi per bab (data baru, satu entri per bab)
- **Gradasi:** 4 warna dari puncak langit ke cakrawala, masing-masing dengan ketinggiannya.
- **Awan langit:** banyaknya (0 = cerah, 1 = mendung penuh), bentuk (gumpal ↔ sapuan memanjang),
  kelembutan tepi, warna sisi terang, warna sisi gelap, warna tepi bercahaya dekat matahari,
  ketinggian pita awan.
- **Sinar matahari:** kekuatan berkas sinar (0 = tidak ada).
- **Malam:** kekuatan bima sakti, bulan sabit (ya/tidak, besar, posisi).
- **Badai:** kekuatan & arah celah terang di awan gelap.

Semua angka dibaurkan antar bab dengan cara yang sama seperti palet warna sekarang, jadi tidak ada
lompatan di batas bab.

### Cara kerja (pilihan pembangun, dicatat)
- Kubah langit yang ada ditulis ulang shadernya: gradasi 4 titik, awan dari pola noise berlapis
  (paling banyak 4 lapis) yang diregangkan untuk sapuan, diterangi dari arah matahari (tepi
  bercahaya), berkas sinar radial di sekitar matahari, pita bima sakti dari noise di sepanjang satu
  lingkaran besar, bulan sabit digambar di shader, celah badai sebagai bukaan terang dalam awan gelap.
- Awan bergeser dengan waktu sesuai angin bab; diam bila gerak dikurangi.
- **Warna cakrawala tetap jadi sumber** kabut, latar, warna pudar pulau jauh & dataran bawah, awan 3D,
  dan nada teks. Nilai `skyBottom`/`skyTop` di palet disamakan dengan warna cakrawala & puncak gradasi
  baru, supaya semuanya senada otomatis.
- Bintang tetap bintik-bintik yang sudah ada; bima sakti ditambahkan di shader.

### Batasan
- Satu draw call; tanpa tekstur gambar yang diunduh.
- HP: lapisan noise dikurangi (mis. 3) pada perangkat lemah; target tidak menambah waktu frame
  lebih dari ±1 ms di laptop.
- Nada teks (terang/gelap) tetap terbaca di semua bab; diuji.

## Pengujian
- Data: tiap bab punya semua angka langit; nilai dalam rentang wajar.
- Peralihan: angka langit berubah kontinu sepanjang scroll (tanpa lompatan di batas bab).
- Kecocokan: warna cakrawala langit = warna kabut/latar di setiap titik cerita.
- Keterbacaan: nada teks per bab tetap sesuai (gelap → teks terang).
- Visual: tangkapan layar tiap bab dibandingkan berdampingan dengan foto acuan pemilik.
- Performa: waktu render sebelum/sesudah, laptop & tampilan HP.

## Diserahkan ke pembangun
- Nilai warna & angka persis per bab (diambil dari foto, disetel sambil melihat hasil).
- Bentuk noise & jumlah lapisan selama memenuhi batas performa.
