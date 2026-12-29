"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { useAuth } from "@/components/ConvexClientProvider";
import { useToast } from "@/components/ToastProvider";

export default function RegisterPage() {
  const router = useRouter();
  const { setSession } = useAuth();
  const { showToast } = useToast();
  const register = useMutation(api.auth.register);

  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await register({
        displayName,
        username,
        email,
        phoneNumber,
        password,
      });
      setSession(res.sessionToken);
      showToast(
        `Akun @${res.username} berhasil dibuat (${res.role.toUpperCase()})!`,
        "success"
      );
      router.push("/tournaments");
    } catch (err: any) {
      showToast(err.message ?? "Pendaftaran gagal.", "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-md px-4 py-12">
      <div className="glass-panel rounded-3xl p-8 space-y-6">
        <div className="text-center space-y-1">
          <h1 className="text-2xl font-extrabold">Daftar Akun Baru</h1>
          <p className="text-xs text-slate-400">
            Sertakan nomor WhatsApp aktif untuk verifikasi manual jika suatu saat perlu reset kata sandi.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <input
            type="text"
            placeholder="Nama Tampilan"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            required
            className="w-full rounded-xl bg-slate-900 border border-slate-700 px-4 py-2.5 text-sm focus:border-cyan-400 focus:outline-none"
          />
          <input
            type="text"
            placeholder="Username (tanpa spasi)"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            className="w-full rounded-xl bg-slate-900 border border-slate-700 px-4 py-2.5 text-sm focus:border-cyan-400 focus:outline-none"
          />
          <input
            type="email"
            placeholder="Email aktif"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="w-full rounded-xl bg-slate-900 border border-slate-700 px-4 py-2.5 text-sm focus:border-cyan-400 focus:outline-none"
          />
          <input
            type="tel"
            placeholder="Nomor WhatsApp aktif (contoh: 081234567890)"
            value={phoneNumber}
            onChange={(e) => setPhoneNumber(e.target.value)}
            required
            className="w-full rounded-xl bg-slate-900 border border-slate-700 px-4 py-2.5 text-sm focus:border-emerald-400 focus:outline-none"
          />
          <input
            type="password"
            placeholder="Kata sandi (min. 6 karakter)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="w-full rounded-xl bg-slate-900 border border-slate-700 px-4 py-2.5 text-sm focus:border-cyan-400 focus:outline-none"
          />
          <button
            disabled={loading}
            className="w-full btn-shimmer rounded-xl py-2.5 text-sm font-bold text-slate-950 disabled:opacity-60"
          >
            {loading ? "Mendaftarkan..." : "Buat Akun Sekarang"}
          </button>
        </form>

        <p className="text-center text-xs text-slate-400">
          Sudah punya akun?{" "}
          <Link href="/login" className="text-cyan-400 hover:underline">
            Masuk di sini
          </Link>
        </p>
      </div>
    </main>
  );
}
