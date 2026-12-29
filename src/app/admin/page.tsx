"use client";

import { AdminPanel } from "@/components/AdminPanel";

export default function AdminPage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-10 space-y-6">
      <header>
        <span className="text-xs font-semibold uppercase tracking-widest text-amber-300">
          Kontrol Terpusat
        </span>
        <h1 className="text-3xl font-extrabold mt-1">Dashboard Admin &amp; Staff</h1>
        <p className="text-sm text-slate-400">
          Kelola pesanan token, terbitkan kode token acak, tanggapi ticket, reset sandi manual, dan atur peran pengguna.
        </p>
      </header>
      <AdminPanel />
    </main>
  );
}
