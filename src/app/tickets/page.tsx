"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { useAuth } from "@/components/ConvexClientProvider";

export default function TicketsPage() {
  const router = useRouter();
  const { sessionToken, viewer } = useAuth();
  const tickets = useQuery(
    api.tickets.listMyTickets,
    sessionToken ? { sessionToken } : "skip"
  );
  const createTicket = useMutation(api.tickets.createTicket);

  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [creating, setCreating] = useState(false);

  async function handleNewTicket(e: React.FormEvent) {
    e.preventDefault();
    if (!sessionToken) return;
    setCreating(true);
    try {
      const res = await createTicket({
        sessionToken,
        category: "support",
        subject,
        message,
      });
      router.push(`/tickets/${res.ticketCode}`);
    } finally {
      setCreating(false);
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold">Pusat Ticket &amp; Bantuan</h1>
          <p className="text-sm text-slate-400">
            Komunikasi langsung in-website dengan Admin &amp; Staff untuk order token, reset sandi, atau bantuan turnamen.
          </p>
        </div>
        <Link
          href="/reset-password"
          className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-2 text-xs font-semibold text-amber-300"
        >
          Reset Sandi Tanpa Login
        </Link>
      </header>

      {!viewer ? (
        <div className="glass-panel rounded-2xl p-8 text-center space-y-4">
          <p className="text-sm text-slate-300">
            Silakan login untuk melihat riwayat ticket Anda atau membuka ticket baru.
          </p>
          <Link href="/login" className="inline-block btn-shimmer rounded-xl px-5 py-2.5 text-sm font-bold text-slate-950">
            Masuk Sekarang
          </Link>
        </div>
      ) : (
        <div className="grid md:grid-cols-[0.9fr_1.1fr] gap-6">
          <form onSubmit={handleNewTicket} className="glass-panel rounded-2xl p-6 space-y-4 h-fit">
            <h2 className="text-lg font-bold">Buka Ticket Baru</h2>
            <input
              type="text"
              placeholder="Subjek / Judul masalah"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              required
              className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2.5 text-sm"
            />
            <textarea
              rows={4}
              placeholder="Tulis pesan untuk Admin / Staff..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              required
              className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2.5 text-sm"
            />
            <button
              disabled={creating}
              className="w-full btn-shimmer rounded-xl py-2.5 text-sm font-bold text-slate-950"
            >
              {creating ? "Membuat Room Chat..." : "Kirim Ticket"}
            </button>
          </form>

          <section className="glass-panel rounded-2xl p-6 space-y-3">
            <h2 className="text-lg font-bold">
              {viewer.role === "user" ? "Daftar Ticket Saya" : "Antrean Semua Ticket"}
            </h2>
            {!tickets || tickets.length === 0 ? (
              <p className="text-sm text-slate-400">Belum ada ticket.</p>
            ) : (
              tickets.map((t) => (
                <Link
                  key={t._id}
                  href={`/tickets/${t.ticketCode}`}
                  className="block rounded-xl bg-slate-900/75 hover:bg-slate-900 border border-slate-800 p-4 transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono text-cyan-400">#{t.ticketCode}</span>
                    <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[10px] font-bold uppercase text-slate-300">
                      {t.status}
                    </span>
                  </div>
                  <p className="font-bold mt-1">{t.subject}</p>
                  <p className="text-xs text-slate-400">
                    Kategori: {t.category} • @{t.ownerUsername}
                  </p>
                </Link>
              ))
            )}
          </section>
        </div>
      )}
    </main>
  );
}
