# Pomodoro Island

Widget Pomodoro timer melayang ala **Dynamic Island** untuk Windows.
Dibuat dengan Tauri 2 (WebView2 bawaan Windows): jendela transparan, tanpa bingkai,
selalu di atas, dan menempel di tengah-atas layar. Tema minimalis hitam-putih.

## Tampilan

**Mode ringkas** - saat kursor tidak di atas pill:

![Mode ringkas](docs/ui-compact.png)

**Sesi fokus** - kontrol lengkap muncul saat hover:

![Sesi fokus](docs/ui-focus.png)

**Sesi istirahat** - pill melebar dan warna dibalik:

![Sesi istirahat](docs/ui-break.png)

**Dashboard statistik** - tombol <code>&#9646;&#9646;&#9646;</code>:

![Dashboard statistik](docs/ui-stats.png)

## Fitur
- Pill melayang di tengah-atas layar (selalu di atas aplikasi lain).
- Klik-tembus: area transparan di sekitar pill tidak menghalangi aplikasi di belakang.
- Siklus Pomodoro otomatis: Fokus -> Istirahat pendek -> ... -> Istirahat panjang.
- **Durasi bisa diatur**: fokus, istirahat pendek, istirahat panjang, dan tiap berapa sesi istirahat panjang.
- Animasi **expand** + ganti warna saat masuk sesi istirahat.
- Suara "chime" + notifikasi Windows tiap pergantian sesi.
- Bisa digeser (drag) ke posisi lain.
- Mode ringkas ala Dynamic Island: saat tidak di-hover hanya maskot + waktu; arahkan kursor untuk kontrol lengkap.
- **Maskot tomat yang bereaksi pada streak**: wajahnya berganti dari tidur, lesu, tenang, senang, bangga, sampai berbinar di streak 30 hari ke atas.

## Kontrol
- ▶ / ❚❚  : mulai / jeda
- ⟳        : reset sesi saat ini
- ⏭        : lewati sesi
- ▮▮▮      : dashboard statistik (fokus & sesi hari ini, streak, total)
- ⚙        : buka pengaturan durasi
- Keluar   : tombol di panel pengaturan (⚙)

## Prasyarat
Rust (`rustup`), Visual Studio Build Tools (C++), Node.js.

## Menjalankan (mode dev)
```bash
npm install
npm start
```
UI saja bisa dilihat di browser: `python -m http.server 5179 -d src`.

## Build .exe
```bash
npm run build
```
- Portable: `src-tauri/target/release/pomodoro-island.exe`
- Installer: `src-tauri/target/release/bundle/nsis/*-setup.exe`

## Struktur
- `src/` : UI (HTML/CSS/JS), dipakai apa adanya oleh Tauri.
- `src/fonts/` : Poppins (subset latin) yang disertakan agar tetap tampil saat offline.
- `src-tauri/` : jendela, posisi, notifikasi, single-instance (Rust).
- `docs/` : gambar untuk README.

## Catatan
- Pengaturan durasi tersimpan otomatis (localStorage).
- Setelah istirahat, sesi fokus berikutnya menunggu kamu menekan ▶.

## Lisensi
Kode: [MIT](LICENSE).

Font Poppins oleh The Poppins Project Authors, berlisensi
[SIL Open Font License 1.1](src/fonts/OFL.txt).
