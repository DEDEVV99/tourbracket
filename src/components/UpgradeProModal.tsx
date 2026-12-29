"use client";

import Link from "next/link";

export function UpgradeProModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="glass-panel w-full max-w-md rounded-2xl p-6 space-y-4 border-amber-400/30">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold text-amber-300">Sistem Token TourBracket</h3>
          <button onClick={onClose} className="text-xs text-slate-400 hover:text-white">
            Tutup
          </button>
        </div>

        <ul className="space-y-2 text-sm text-slate-200">
          <li>• Bracket <strong>4 &amp; 8 peserta</strong>: Gratis selamanya</li>
          <li>• Bracket <strong>16, 32, 64, 128+ peserta</strong>: Wajib 1 Token</li>
          <li>• Harga dasar <strong>Rp 12.000 / token</strong></li>
          <li>• Paket 1, 3, 5, 10, 25, 50, 80, 100: <strong>Diskon 5%</strong></li>
          <li>• Wajib lampirkan bukti bayar QRIS untuk validasi Admin</li>
        </ul>

        <Link
          href="/tokens"
          onClick={onClose}
          className="block w-full text-center rounded-lg btn-shimmer text-slate-950 font-bold py-2.5 text-sm"
        >
          Buka Halaman Pesan Token
        </Link>
      </div>
    </div>
  );
}
