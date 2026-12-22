# Walid Signal Office — konektor MCP untuk ChatGPT + Gemini

Konektor ini menyediakan server MCP jarak jauh. ChatGPT memanggil tool MCP; server meneruskan permintaan AI ke Google Gemini dan data candle ke Twelve Data. API key disimpan di server, bukan di HTML atau percakapan.

## Tool yang tersedia
- `walid_market_data`: candle OHLCV untuk XAU/USD, BTC/USD, dan pair forex (bergantung dukungan simbol/kuota akun Twelve Data).
- `walid_gemini_analysis`: analisis Gemini dengan lima perspektif analis dan keputusan manajer.
- `walid_gemini_chat`: chat operasional dengan Gemini.

## Menjalankan lokal
1. Pasang Node.js 20 atau lebih baru.
2. Salin `.env.example` menjadi `.env`.
3. Isi `GEMINI_API_KEY`, `TWELVEDATA_API_KEY`, dan `CONNECTOR_TOKEN` dengan nilai rahasia milik Anda.
4. Jalankan:
   ```bash
   npm install
   npm start
   ```
5. Tes `http://localhost:3000/health`.

## Deploy agar ChatGPT dapat mengakses
Deploy folder ini ke host HTTPS yang mendukung Node.js (mis. Render, Railway, Fly.io, atau server sendiri). Tambahkan environment variables dari `.env.example` di dashboard host. Jangan unggah `.env`.
Setelah deploy, catat alamat `https://DOMAIN-ANDA/mcp`.

## Menambahkan ke ChatGPT
Pada akun/ruang kerja yang mendukung konektor MCP kustom:
1. Buka Settings → Apps/Connectors (nama menu dapat berbeda).
2. Aktifkan Developer mode bila tersedia.
3. Tambahkan custom connector dengan URL MCP `https://DOMAIN-ANDA/mcp`.
4. Jika konfigurasi meminta header autentikasi, gunakan:
   `Authorization: Bearer TOKEN_YANG_SAMA_DENGAN_CONNECTOR_TOKEN`
5. Simpan, lalu izinkan tool yang ingin digunakan.

Ketersediaan custom MCP connector bergantung pada paket, wilayah, dan pengaturan workspace ChatGPT. Jika menu custom connector tidak tersedia, server tetap bisa diuji lewat klien MCP lain, tetapi belum dapat dipasang langsung di akun tersebut.

## Catatan integrasi HTML
File HTML asal memakai API khusus Claude (`claude.use("mcp")` dan `claude.use("sample")`). Itu tidak dapat berjalan di ChatGPT hanya dengan mengganti URL. Konektor ini menyediakan tool MCP untuk dipanggil dari ChatGPT, tetapi tidak otomatis menyuntikkan tool ke halaman HTML. Untuk menghubungkan tombol di HTML, perlu perubahan frontend agar memanggil backend milik sendiri; jangan menaruh Gemini/Twelve Data key di browser.

## Keamanan dan trading
- Gunakan token acak panjang untuk `CONNECTOR_TOKEN`.
- Jangan pernah mengirim API key lewat chat atau menaruhnya di HTML.
- Tool hanya mengambil data dan memberi analisis; tidak mengirim order trading.
- Periksa ketentuan provider, batas kuota, keterlambatan data, dan simbol yang didukung.
- Output AI bukan nasihat keuangan dan bukan jaminan hasil.
