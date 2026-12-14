# GeoPulse Multiviewer (Linux Desktop App)

Aplikasi multiviewer berbasis **Electron + React + TypeScript + Leaflet** yang terinspirasi dari [stream-multiview](https://github.com/garenyondem/stream-multiview) dan [Tiktok-Multiviewer](https://github.com/CiaranMcAleer/Tiktok-Multiviewer), dirancang agar bisa dijalankan di **Linux Desktop maupun Ubuntu VPS** untuk membuka banyak website secara bersamaan dengan **auto-reload**, **batch URL looping**, **pindah-pindah titik lokasi map (GPS spoofing)**, **proxy per-panel**, dan **rotasi VPN Linux**.

---

## Fitur Utama

1. **Multiviewer Web Bebas Blokir (`<webview>` Terisolasi)**
   - Memuat website apa saja (termasuk situs yang memblokir `<iframe>`), plus parser otomatis untuk URL umum, `yt:<id>`, `tw:<channel>`, `@tiktok`, atau domain langsung.
   - Setiap panel memiliki `partition` session/cookie terpisah (`persist:pane-...`).
2. **Grid Mode & Stage Spotlight Mode**
   - **Grid Mode**: Auto-fit atau preset `1x1`, `2x1`, `2x2`, `3x2`, `3x3`, `4x3`.
   - **Stage Mode**: Satu panel utama di atas dengan pembatas (*divider*) yang bisa ditarik ukurannya + deretan panel lain di bawah, serta tombol *Promote to Stage*.
3. **URL Queue & Auto-Loop Runner (Batch Rotator)**
   - Masukkan daftar banyak URL (misal 10 URL), atur jumlah tab aktif (misal 2 tab) dan durasi tayang per batch (misal 2 menit).
   - Otomatis mengganti ke batch URL berikutnya tanpa henti (*looping*) hingga Anda menekan **Stop**, dengan mode **Acak Merata (`shuffle-cycle`)**, **Acak Bebas (`pure-random`)**, atau **Berurutan (`sequential`)**.
   - Mendukung acak **Node VPN**, **Titik Map GPS**, **Proxy per-tab**, dan **bersihkan cookie/cache** setiap pergantian batch.
4. **Auto-Reload Engine per Panel & Global**
   - Interval reload bisa diatur per panel (detik) + *random jitter*, dengan opsi bersihkan cookie & cache tiap reload.
5. **Interactive Map & GPS Location Spoofing (`Map Studio`)**
   - Peta interaktif berbasis **Leaflet / OpenStreetMap** untuk memilih, menambah pin koordinat baru, dan melihat titik aktif setiap panel.
   - Override `Geolocation` dan `Timezone` di level Chromium engine (CDP `Emulation.setGeolocationOverride` & `setTimezoneOverride`) + fallback preload.
6. **Per-Pane Proxy Pool & Linux VPN Rotator**
   - **Proxy per-panel**: HTTP, HTTPS, SOCKS4, SOCKS5 (termasuk username/password & import massal), dengan mitigasi kebocoran WebRTC UDP (`disable_non_proxied_udp`).
   - **Linux VPN Rotator**: Mendukung `WireGuard (wg-quick)`, `NetworkManager (nmcli)`, `OpenVPN`, `Mullvad CLI`, `NordVPN CLI`, dan `Custom Shell Script`.
7. **Share & Export/Import Layout**
   - Salin konfigurasi layout sebagai Base64URL share code atau ekspor/impor JSON.

---

## Panduan Step-by-Step Menjalankan di Ubuntu / Linux VPS

> Catatan: Bagian **Langkah 3–4** khusus untuk **VPS/Server headless** yang belum punya tampilan desktop. Jika Anda memakai **Ubuntu Desktop** lokal, Anda bisa langsung melewati Langkah 3–4.

### Langkah 1 — Install Node.js 22 LTS & Library Sistem Electron

Login ke server Linux Anda via SSH, lalu jalankan sesuai versi Ubuntu Anda:

**Untuk Ubuntu 24.04 (Noble) atau lebih baru:**
```bash
sudo apt update
sudo apt install -y curl git libgtk-3-0t64 libnss3 libatk1.0-0t64 libatk-bridge2.0-0t64 libcups2t64 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libxshmfence1 libpango-1.0-0 libcairo2 libasound2t64
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
```

**Untuk Ubuntu 22.04 (Jammy) atau lebih lama:**
```bash
sudo apt update
sudo apt install -y curl git libgtk-3-0 libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libxshmfence1 libpango-1.0-0 libcairo2 libasound2
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
```

Pastikan Node.js dan npm sudah terpasang:
```bash
node -v && npm -v
```

---

### Langkah 2 — Clone Repository & Install Dependensi

```bash
git clone https://github.com/wahyuatmaja3/multiviewerweb.git
cd multiviewerweb
npm install
```

---

### Langkah 3 — Pasang Desktop Ringan & VNC Server (Untuk VPS)

Agar Anda bisa melihat UI aplikasi, mengatur peta, dan memantau web dari jarak jauh:

```bash
sudo apt update
sudo apt install -y xfce4 xfce4-goodies tigervnc-standalone-server dbus-x11 tmux
```

Jalankan VNC server pertama kali (Anda akan diminta membuat **password VNC**):
```bash
vncserver :1 -geometry 1600x900 -depth 24
```

Pastikan VNC berjalan di port `5901`:
```bash
ss -tln | grep 5901
```
*(Untuk menghentikan VNC jika diperlukan: `vncserver -kill :1`.)*

---

### Langkah 4 — Login & Buka Tampilan VNC dari PC / Laptop Anda

Secara default, TigerVNC hanya mendengarkan koneksi lokal (`127.0.0.1:5901`) demi keamanan. Hubungkan lewat **SSH Tunnel**:

1. Di **terminal PC / laptop lokal Anda** (Windows PowerShell / Terminal macOS / Linux), jalankan dan **biarkan terminal ini tetap terbuka**:
   ```bash
   ssh -L 5901:127.0.0.1:5901 <USER_VPS>@<IP_VPS>
   ```
   *(Ganti `<USER_VPS>` misalnya `ubuntu` dan `<IP_VPS>` dengan IP server Anda.)*

2. Buka aplikasi **VNC Viewer** (TigerVNC Viewer / RealVNC Viewer) di PC / laptop Anda, lalu sambungkan ke alamat:
   ```text
   127.0.0.1:5901
   ```
3. Masukkan **password VNC** yang Anda buat pada Langkah 3. Desktop XFCE VPS Anda akan tampil.

---

### Langkah 5 — Menjalankan Aplikasi agar Tetap Hidup 24/7 (Walau PC Lokal Dimatikan)

> **Penting:** Jika Anda menjalankan `./scripts/run-linux.sh` langsung secara *foreground* di terminal SSH biasa lalu Anda menutup SSH / mematikan laptop, proses aplikasi akan ikut mati terkena `SIGHUP`. Gunakan salah satu dari dua cara aman di bawah ini:

#### Cara A — Jalankan dari Terminal di dalam VNC Desktop (Paling Mudah)
Di dalam jendela VNC Viewer, buka menu **Applications → Terminal Emulator**, lalu jalankan:
```bash
cd ~/multiviewerweb
./scripts/run-linux.sh
```
Setelah aplikasi berjalan, Anda bebas menutup VNC Viewer atau mematikan PC/laptop Anda — selama `vncserver :1` berjalan di server, aplikasi tetap aktif terus.

#### Cara B — Jalankan dari SSH dengan `tmux` atau `nohup` (Anti-Putus)
Skrip `scripts/run-linux.sh` otomatis mendeteksi `DISPLAY=:1` milik VNC.

- **Menggunakan `tmux`:**
  ```bash
  tmux new -s multiviewer
  cd ~/multiviewerweb && ./scripts/run-linux.sh
  ```
  Tekan **`Ctrl+B`** lalu **`D`** untuk keluar dari sesi tanpa mematikan aplikasi.
  *(Untuk kembali melihat lognya nanti: `tmux attach -t multiviewer`.)*

- **Atau menggunakan `nohup`:**
  ```bash
  cd ~/multiviewerweb
  nohup ./scripts/run-linux.sh > /tmp/geopulse.log 2>&1 < /dev/null &
  ```

Untuk memastikan aplikasi sedang berjalan di server kapan saja:
```bash
pgrep -af electron
```

*(Opsional: jika Anda tidak memakai VNC dan hanya ingin menjalankan headless tanpa layar GUI, pasang `sudo apt install -y xvfb` lalu jalankan dengan `tmux` / `nohup` — launcher otomatis memakai `xvfb-run`.)*

---

## Panduan Menjalankan Batch / Queue Loop (Contoh: 10 URL, 2 Tab, Durasi 2 Menit)

1. Pada tampilan **GeoPulse Multiviewer**, pastikan profil VPN (jika dipakai) sudah ditambahkan di menu **VPN / Proxy → Linux System VPN**, dan titik koordinat peta sudah siap di menu **Map**.
2. Klik tombol **Queue Loop** di bar atas.
3. Di kolom **Daftar Target URL**, masukkan daftar URL Anda (1 URL per baris, misalnya 10 URL). Mendukung URL web biasa maupun `yt:<id>`, `tw:<channel>`, `@tiktok`.
4. Atur parameter batch:
   - **Jumlah Tab Aktif Bersamaan**: `2`
   - **Durasi per Batch (detik)**: `120` (atau klik preset **`2m`**)
   - **Mode Pemilihan URL**: pilih **`Acak Merata`** agar ke-10 URL dibuka acak secara bergantian sampai semuanya terputar sebelum siklus baru dimulai (*looping* terus-menerus).
5. Centang opsi rotasi tiap ganti batch sesuai kebutuhan:
   - **Ganti Node VPN Linux secara acak**
   - **Acak titik map GPS berbeda tiap tab**
   - **Acak proxy berbeda tiap tab** *(jika memakai Proxy Pool)*
   - **Bersihkan cookie & cache tiap pindah URL** *(opsional)*
6. Klik **Mulai Loop**.
   - Banner **QUEUE LOOP AKTIF** akan muncul di bawah bar atas lengkap dengan *countdown* waktu tersisa, nomor **Siklus**, **Batch**, dan **VPN aktif**.
   - Setiap 2 menit aplikasi otomatis me-reload dengan 2 URL lain + VPN/Map acak secara terus-menerus hingga Anda menekan **Stop**.

---

## Konfigurasi VPN Rotator di Linux (Opsional)

Secara default, tab **Linux System VPN** menyalakan **Mode Simulasi (Dry-Run)** agar aman saat pengujian. Untuk mengeksekusi perpindahan VPN secara nyata di Linux:

1. Matikan centang **Mode Simulasi (Dry-Run)** di modal **VPN / Proxy → Linux System VPN**.
2. Jika memakai `WireGuard (wg-quick)` atau `OpenVPN` tanpa prompt password interaktif, izinkan perintah tersebut di `sudoers` (`sudo visudo`):
   ```text
   <USER_VPS> ALL=(ALL) NOPASSWD: /usr/bin/wg-quick, /usr/bin/systemctl start openvpn-client@*, /usr/bin/systemctl stop openvpn-client@*
   ```
3. Atau gunakan `nmcli` / `mullvad` CLI yang berjalan tanpa root, atau jalankan beberapa container proxy VPN (seperti `gluetun` dengan SOCKS5/HTTP di port berbeda) lalu masukkan ke tab **Per-Pane Proxy** agar **setiap tab** punya IP negara berbeda secara bersamaan.

---

## Build Installer Linux (`.AppImage`, `.deb`, `.tar.gz`)

```bash
npm run dist:linux
```
Hasil build akan tersimpan di folder `release/` (misalnya `GeoPulse Multiviewer-1.0.0.AppImage` dan `.deb`).
