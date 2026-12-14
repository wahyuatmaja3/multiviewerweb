# GeoPulse Multiviewer (Linux Desktop App)

Aplikasi multiviewer berbasis **Electron + React + TypeScript + Leaflet** yang terinspirasi dari [stream-multiview](https://github.com/garenyondem/stream-multiview) dan [Tiktok-Multiviewer](https://github.com/CiaranMcAleer/Tiktok-Multiviewer), dirancang agar bisa dijalankan di **Linux** untuk membuka banyak website secara bersamaan dengan **auto-reload**, **pindah-pindah titik lokasi map (GPS spoofing)**, **proxy per-panel**, dan **rotasi VPN Linux**.

## Fitur Utama

1. **Multiviewer Web Bebas Blokir (`<webview>` Terisolasi)**
   - Memuat website apa saja (termasuk situs yang memblokir `<iframe>`), plus parser otomatis untuk URL umum, `yt:<id>`, `tw:<channel>`, `@tiktok`, atau domain langsung.
   - Setiap panel memiliki `partition` session/cookie terpisah (`persist:pane-...`).
2. **Grid Mode & Stage Spotlight Mode**
   - **Grid Mode**: Auto-fit atau preset `1x1`, `2x1`, `2x2`, `3x2`, `3x3`, `4x3`.
   - **Stage Mode**: Satu panel utama di atas dengan pembatas (*divider*) yang bisa ditarik ukurannya + deretan panel lain di bawah, serta tombol *Promote to Stage*.
3. **Auto-Reload Engine per Panel & Global**
   - Interval reload bisa diatur per panel (dalam detik) + *random jitter*.
   - Opsi bersihkan cookie & cache setiap kali reload.
4. **Interactive Map & GPS Location Spoofing (`Map Studio`)**
   - Peta interaktif berbasis **Leaflet / OpenStreetMap** untuk memilih, menambah pin koordinat baru, dan melihat titik aktif setiap panel.
   - Override `Geolocation` dan `Timezone` di level Chromium engine (CDP `Emulation.setGeolocationOverride` & `setTimezoneOverride`) + fallback preload.
   - Bisa berpindah-pindah titik map secara berurutan (*round-robin*) atau acak (*random*) setiap auto-reload, atau klik badge lokasi di header panel untuk langsung *hop*.
5. **Per-Pane Proxy Pool & Linux VPN Rotator**
   - **Proxy per-panel**: HTTP, HTTPS, SOCKS4, SOCKS5 (termasuk username/password & import massal), dengan proteksi kebocoran WebRTC UDP (`disable_non_proxied_udp`).
   - **Linux VPN Rotator**: Mendukung `WireGuard (wg-quick)`, `NetworkManager (nmcli)`, `OpenVPN`, `Mullvad CLI`, `NordVPN CLI`, dan `Custom Shell Script`, plus auto-sync titik map saat VPN berganti node dan pengecekan IP publik secara langsung.
6. **Share & Export/Import Layout**
   - Salin konfigurasi layout sebagai Base64URL share code atau ekspor/impor JSON.

---

## Cara Menjalankan di Linux

### Prasyarat
- Node.js `>= 20` dan `npm`
- Library sistem standar Electron di Linux (Ubuntu/Debian):
  ```bash
  sudo apt update
  sudo apt install -y libgtk-3-0 libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libxshmfence1 libpango-1.0-0 libcairo2 libasound2t64
  ```
  *(Pada Ubuntu 22.04 atau lebih lama, gunakan `libasound2` sebagai pengganti `libasound2t64`.)*

### 1. Jalankan Langsung dari Source
```bash
npm install
chmod +x scripts/run-linux.sh
./scripts/run-linux.sh
```

Atau mode development:
```bash
npm run dev
```

### 2. Build Installer Linux (`.AppImage`, `.deb`, `.tar.gz`)
```bash
npm run dist:linux
```
Hasil build akan tersimpan di folder `release/` (misalnya `GeoPulse Multiviewer-1.0.0.AppImage` dan `.deb`).

---

## Konfigurasi VPN Rotator di Linux (Opsional)

Secara default, tab **Linux System VPN** menyalakan **Mode Simulasi (Dry-Run)** agar aman saat pengujian. Untuk mengeksekusi perpindahan VPN secara nyata:
1. Matikan centang **Mode Simulasi (Dry-Run)** di modal **VPN / Proxy -> Linux System VPN**.
2. Jika memakai `WireGuard (wg-quick)` atau `OpenVPN` tanpa prompt password interaktif, izinkan perintah tersebut di `sudoers` (mis. `sudo visudo`):
   ```text
   username ALL=(ALL) NOPASSWD: /usr/bin/wg-quick, /usr/bin/systemctl start openvpn-client@*, /usr/bin/systemctl stop openvpn-client@*
   ```
3. Atau gunakan `nmcli` / `mullvad` CLI yang berjalan tanpa root, atau jalankan beberapa container proxy VPN (seperti `gluetun` dengan SOCKS5/HTTP di port berbeda) lalu masukkan ke tab **Per-Pane Proxy** agar **setiap panel** punya IP negara berbeda secara bersamaan.
