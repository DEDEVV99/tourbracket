# BracketPro — Manajemen Turnamen & Bagan Real-Time

Aplikasi web full-stack menggunakan Next.js (App Router, TypeScript), Convex (real-time backend/database), dan Cloudflare Workers via OpenNext.

## Cara Menjalankan Lokal
1. Install dependensi: `npm install`
2. Salin `.env.local.example` menjadi `.env.local`
3. Letakkan gambar QRIS Anda di `public/qris-dana.jpeg`
4. Jalankan Convex dev (terminal 1): `npx convex dev`
5. Jalankan Next.js dev (terminal 2): `npm run dev`

## Deploy ke Cloudflare Workers
```bash
npm run cf:deploy
```
