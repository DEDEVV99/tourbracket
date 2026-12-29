"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useAuth } from "./ConvexClientProvider";
import { useToast } from "./ToastProvider";

export function DonationSupportCard() {
  const { sessionToken } = useAuth();
  const { showToast } = useToast();
  const submit = useMutation(api.donations.submitDonation);
  const [donorName, setDonorName] = useState("");
  const [amount, setAmount] = useState(15000);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await submit({
        sessionToken: sessionToken ?? undefined,
        donorName: donorName || "Pendukung Turnamen",
        amount,
        message,
        purpose: "support",
      });
      showToast(
        "Terima kasih! Dukungan QRIS Anda tercatat dan menunggu verifikasi admin.",
        "success"
      );
      setDonorName("");
      setMessage("");
    } catch (err: any) {
      showToast(err.message ?? "Gagal mengirim konfirmasi donasi.", "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="glass-panel glass-panel-glow rounded-2xl p-6 transition-all duration-300">
      <div className="flex items-center justify-between gap-4 mb-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
            Dukung Server &amp; Komunitas
          </span>
          <h3 className="text-xl font-bold mt-1">Donasi via QRIS</h3>
        </div>
        <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-xs font-medium text-emerald-300">
          QRIS Instan
        </span>
      </div>

      <div className="grid sm:grid-cols-[180px_1fr] gap-5 items-center">
        <div className="rounded-xl bg-white p-2 shadow-lg shadow-cyan-500/10 mx-auto">
          <img
            src="/qris-dana.jpeg"
            alt="QRIS Dukung TourBracket"
            className="w-40 h-40 object-contain rounded-lg"
          />
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="text"
            placeholder="Nama Anda"
            value={donorName}
            onChange={(e) => setDonorName(e.target.value)}
            className="w-full rounded-lg bg-slate-900/80 border border-slate-700 px-3 py-2 text-sm focus:border-cyan-400 focus:outline-none"
          />
          <div className="flex gap-2">
            {[10000, 25000, 50000].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setAmount(preset)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  amount === preset
                    ? "bg-cyan-500 text-slate-950"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                Rp {preset.toLocaleString("id-ID")}
              </button>
            ))}
          </div>
          <input
            type="text"
            placeholder="Pesan semangat (opsional)"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full rounded-lg bg-slate-900/80 border border-slate-700 px-3 py-2 text-sm focus:border-cyan-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold py-2 text-sm transition disabled:opacity-60"
          >
            {loading
              ? "Mengirim..."
              : `Konfirmasi Donasi Rp ${amount.toLocaleString("id-ID")}`}
          </button>
        </form>
      </div>
    </div>
  );
}
