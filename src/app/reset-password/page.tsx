"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { useToast } from "@/components/ToastProvider";

export default function ResetPasswordPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const createTicket = useMutation(api.tickets.createTicket);

  const [guestName, setGuestName] = useState("");
  const [guestIdentifier, setGuestIdentifier] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await createTicket({
        category: "reset_password",
        subject: `Permintaan Reset Sandi (${guestIdentifier})`,
        message: `${message}\n\nNomor WA Terdaftar: ${guestPhone}`,
        guestName,
        guestIdentifier,
        guestPhone,
      });
      showToast("Ticket reset sandi dibuat! Tunggu verifikasi Admin.", "success");
      router.push(`/tickets/${res.ticketCode}`);
    } catch (err: any) {
      showToast(err.message ?? "Gagal membuat permintaan reset sandi.", "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-lg px-4 py-12">
      <div className="glass-panel rounded-3xl p-8 space-y-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold">Reset Kata Sandi (Manual)</h1>
          <p className="text-xs text-slate-400">
            Admin/Staff akan mencocokkan nomor WhatsApp Anda secara manual lalu mengirimkan sandi sementara melalui room chat ticket atau WhatsApp.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <input
            type="text"
            placeholder="Nama Anda"
            value={guestName}
            onChange={(e) => setGuestName(e.target.value)}
            required
            className="w-full rounded-xl bg-slate-900 border border-slate-700 px-4 py-2.5 text-sm"
          />
          <input
            type="text"
            placeholder="Username atau Email akun"
            value={guestIdentifier}
            onChange={(e) => setGuestIdentifier(e.target.value)}
            required
            className="w-full rounded-xl bg-slate-900 border border-slate-700 px-4 py-2.5 text-sm"
          />
          <input
            type="tel"
            placeholder="Nomor WhatsApp aktif terdaftar"
            value={guestPhone}
            onChange={(e) => setGuestPhone(e.target.value)}
            required
            className="w-full rounded-xl bg-slate-900 border border-slate-700 px-4 py-2.5 text-sm focus:border-emerald-400 focus:outline-none"
          />
          <textarea
            rows={3}
            placeholder="Bukti kepemilikan akun (mis. kode room yang pernah dibuat)"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            required
            className="w-full rounded-xl bg-slate-900 border border-slate-700 px-4 py-2.5 text-sm"
          />
          <button
            disabled={loading}
            className="w-full btn-shimmer rounded-xl py-2.5 text-sm font-bold text-slate-950"
          >
            {loading ? "Membuka Ticket..." : "Ajukan Reset Sandi"}
          </button>
        </form>
      </div>
    </main>
  );
}
