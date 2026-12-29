"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { CreateRoomWizard } from "@/components/CreateRoomWizard";
import { DonationSupportCard } from "@/components/DonationSupportCard";

export default function LandingPage() {
  const stats = useQuery(api.rooms.getPublicStats);
  const leaderboard = useQuery(api.donations.getSpenderLeaderboard);
  const [lbTab, setLbTab] = useState<"donors" | "tokens">("tokens");
  const [showWizard, setShowWizard] = useState(false);

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 space-y-16">
      {/* Hero Section */}
      <section className="glass-panel rounded-3xl p-8 md:p-14 relative overflow-hidden">
        <div className="aurora-orb absolute -top-28 -right-24 h-80 w-80 rounded-full bg-cyan-500/25 blur-3xl pointer-events-none" />
        <div className="aurora-orb absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-emerald-500/20 blur-3xl pointer-events-none" />

        <div className="relative z-10 grid lg:grid-cols-[1.2fr_0.8fr] gap-10 items-center">
          <div className="space-y-5">
            <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3.5 py-1 text-xs font-semibold text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400 live-dot" />
              Platform Turnamen &amp; Bagan Real-Time
            </span>
            <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight leading-tight">
              Bangun Turnamen Profesional dalam Hitungan Detik
            </h1>
            <p className="text-slate-300 text-sm md:text-base max-w-xl">
              TourBracket menggabungkan bagan eliminasi <strong>sistem coret (✕)</strong> yang cepat, acak bagan otomatis (4 hingga 128+ peserta), komunitas antar pengguna, serta ticket &amp; chat real-time tanpa pihak ketiga.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                onClick={() => setShowWizard(true)}
                className="btn-shimmer rounded-xl px-6 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-cyan-500/25"
              >
                + Buat Turnamen Sekarang
              </button>
              <Link
                href="/tournaments"
                className="rounded-xl border border-cyan-400/40 bg-cyan-500/10 px-6 py-3 text-sm font-semibold text-cyan-200 hover:bg-cyan-500/20 transition"
              >
                Jelajahi Turnamen
              </Link>
              <Link
                href="/tokens"
                className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-6 py-3 text-sm font-semibold text-amber-300 hover:bg-amber-400/20 transition"
              >
                Harga Token
              </Link>
            </div>
          </div>

          {/* Interactive Mini Bracket Preview */}
          <div className="float-slow rounded-2xl bg-slate-950/75 border border-slate-800 p-5 space-y-4 shadow-2xl">
            <p className="text-[11px] uppercase tracking-widest text-cyan-400 font-bold">
              Preview Sistem Coret (✕)
            </p>
            <div className="grid grid-cols-[1fr_auto_1fr] gap-2 items-center text-xs">
              <div className="space-y-3">
                <div className="rounded-lg bg-slate-900 border border-slate-800 p-2.5 space-y-1.5">
                  <div className="flex justify-between text-emerald-300 font-bold">
                    <span>Garuda Esport</span>
                    <span>WIN</span>
                  </div>
                  <div className="flex justify-between text-slate-500 line-through">
                    <span>Nusantara X</span>
                    <span>✕</span>
                  </div>
                </div>
                <div className="rounded-lg bg-slate-900 border border-slate-800 p-2.5 space-y-1.5">
                  <div className="flex justify-between text-slate-500 line-through">
                    <span>Alpha Squad</span>
                    <span>✕</span>
                  </div>
                  <div className="flex justify-between text-emerald-300 font-bold">
                    <span>Phoenix ID</span>
                    <span>WIN</span>
                  </div>
                </div>
              </div>

              <svg width="28" height="100" className="text-cyan-400/70">
                <path
                  d="M0 22 H14 V50 H28 M0 78 H14 V50"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="connector-active"
                />
              </svg>

              <div className="rounded-xl bg-amber-400/10 border border-amber-400/40 p-3 space-y-1.5">
                <p className="text-[10px] font-bold text-amber-300 uppercase">Grand Final</p>
                <p className="font-bold">Garuda Esport</p>
                <p className="text-slate-400 text-[10px]">vs</p>
                <p className="font-bold">Phoenix ID</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Statistik Real-Time */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Total Turnamen", value: stats?.totalRooms ?? "—", color: "text-cyan-300" },
          { label: "Turnamen Aktif", value: stats?.liveRooms ?? "—", color: "text-emerald-300" },
          { label: "Match Berlangsung", value: stats?.activeMatches ?? "—", color: "text-amber-300" },
          { label: "Pengguna Terdaftar", value: stats?.totalUsers ?? "—", color: "text-indigo-300" },
        ].map((item) => (
          <div key={item.label} className="glass-panel rounded-2xl p-5 text-center space-y-1">
            <p className={`text-3xl font-extrabold font-mono ${item.color}`}>
              {item.value}
            </p>
            <p className="text-xs text-slate-400">{item.label}</p>
          </div>
        ))}
      </section>

      {/* 3 Langkah Kerja */}
      <section className="space-y-6">
        <div className="text-center space-y-1">
          <h2 className="text-2xl md:text-3xl font-extrabold">Cara Kerja TourBracket</h2>
          <p className="text-sm text-slate-400">Simpel untuk panitia, seru untuk penonton.</p>
        </div>
        <div className="grid md:grid-cols-3 gap-5">
          {[
            {
              step: "01",
              title: "Pilih Ukuran & Input Tim",
              desc: "Gratis untuk 4 & 8 tim. Tambahkan tim 1-per-1 atau tempel sekaligus untuk skala 16 hingga 256 slot.",
            },
            {
              step: "02",
              title: "Acak Bagan Otomatis",
              desc: "Gunakan Acak Total, Acak Berpola (BYE tersebar merata), atau Acak Ulang Cepat sebelum turnamen dimulai.",
            },
            {
              step: "03",
              title: "Eliminasi Coret (✕) Real-Time",
              desc: "Tekan ✕ untuk menggugurkan tim. Pemenang langsung melaju ke babak berikutnya dengan efek podium di Final.",
            },
          ].map((item) => (
            <div key={item.step} className="glass-panel glass-panel-glow rounded-2xl p-6 space-y-3 transition">
              <span className="text-xs font-mono font-bold text-cyan-400">
                LANGKAH {item.step}
              </span>
              <h3 className="text-lg font-bold">{item.title}</h3>
              <p className="text-sm text-slate-400">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Ringkasan Harga Token */}
      <section className="glass-panel rounded-3xl p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-extrabold">Harga Token Transparan</h2>
            <p className="text-sm text-slate-400">
              1 Token berlaku untuk membuat 1 turnamen ukuran 16, 32, 64, 128, atau 256 peserta.
            </p>
          </div>
          <Link
            href="/tokens"
            className="btn-shimmer rounded-xl px-5 py-2.5 text-sm font-bold text-slate-950"
          >
            Pesan Token Sekarang
          </Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
          {[1, 5, 10, 25].map((qty) => {
            const sub = qty * 12000;
            const total = sub - Math.round(sub * 0.05);
            return (
              <div key={qty} className="rounded-xl bg-slate-950/70 border border-slate-800 p-4">
                <p className="font-bold text-lg">{qty} Token</p>
                <p className="text-xs line-through text-slate-500">
                  Rp {sub.toLocaleString("id-ID")}
                </p>
                <p className="text-sm font-extrabold text-emerald-300">
                  Rp {total.toLocaleString("id-ID")}
                </p>
              </div>
            );
          })}
        </div>
      </section>


      {/* Leaderboard Bersebelahan: Top Pembeli Token (Kiri) & Top Donatur (Kanan, Reset 3 Bulan) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Kiri: Top Pembeli Token */}
        <div className="glass-panel rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-widest text-amber-300">
                Akumulasi Pembelian
              </span>
              <h2 className="text-xl font-extrabold mt-0.5">Top Pembeli Token</h2>
            </div>
            <span className="rounded-full bg-amber-500/15 border border-amber-400/30 px-2.5 py-1 text-[10px] font-bold text-amber-300">
              Sepanjang Masa
            </span>
          </div>

          <div className="space-y-2.5">
            {(leaderboard?.topTokenBuyers ?? []).length === 0 ? (
              <p className="text-sm text-slate-400 py-4 text-center">
                Belum ada transaksi token yang disetujui.
              </p>
            ) : (
              (leaderboard?.topTokenBuyers ?? []).map((b, i) => (
                <Link
                  key={b.username}
                  href={`/profile/${b.username}`}
                  className="flex items-center justify-between rounded-xl bg-slate-950/70 border border-slate-800 hover:border-amber-400/40 px-4 py-3 text-sm transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono font-extrabold text-amber-300 w-7">
                      #{i + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="font-bold truncate">{b.displayName}</p>
                      <p className="text-[11px] text-cyan-400 truncate">
                        @{b.username} • {b.totalTokens} Token
                      </p>
                    </div>
                  </div>
                  <span className="font-mono font-bold text-emerald-300 text-xs shrink-0">
                    Rp {b.totalSpent.toLocaleString("id-ID")}
                  </span>
                </Link>
              ))
            )}
          </div>
        </div>

        {/* Kanan: Top Donatur QRIS (Reset per 3 bulan / kuartal) */}
        <div className="glass-panel rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-widest text-emerald-300">
                Reset per 3 Bulan
              </span>
              <h2 className="text-xl font-extrabold mt-0.5">Top Donatur QRIS</h2>
            </div>
            <span className="rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-1 text-[10px] font-bold text-emerald-300">
              {leaderboard?.donorPeriodLabel ?? "Kuartal Ini"}
            </span>
          </div>

          <div className="space-y-2.5">
            {(leaderboard?.topDonors ?? []).length === 0 ? (
              <p className="text-sm text-slate-400 py-4 text-center">
                Belum ada donasi QRIS pada periode ini.
              </p>
            ) : (
              (leaderboard?.topDonors ?? []).map((d, i) => (
                <div
                  key={`${d.name}-${i}`}
                  className="flex items-center justify-between rounded-xl bg-slate-950/70 border border-slate-800 px-4 py-3 text-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono font-extrabold text-emerald-300 w-7">
                      #{i + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="font-bold truncate">{d.name}</p>
                      <p className="text-[11px] text-slate-400">{d.count}x Donasi</p>
                    </div>
                  </div>
                  <span className="font-mono font-bold text-amber-300 text-xs shrink-0">
                    Rp {d.total.toLocaleString("id-ID")}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      <DonationSupportCard />

      {showWizard && <CreateRoomWizard onClose={() => setShowWizard(false)} />}
    </main>
  );
}
