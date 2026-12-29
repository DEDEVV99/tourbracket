"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { useAuth } from "@/components/ConvexClientProvider";
import { useToast } from "@/components/ToastProvider";

export default function LoginPage() {
  const router = useRouter();
  const { setSession } = useAuth();
  const { showToast } = useToast();
  const login = useMutation(api.auth.login);

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await login({ identifier, password });
      setSession(res.sessionToken);
      showToast(`Selamat datang kembali, @${res.username}!`, "success");
      if (res.mustChangePassword) {
        router.push(`/profile/${res.username}`);
      } else {
        router.push("/tournaments");
      }
    } catch (err: any) {
      showToast(err.message ?? "Login gagal.", "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-md px-4 py-14">
      <div className="glass-panel rounded-3xl p-8 space-y-6">
        <div className="text-center space-y-1">
          <h1 className="text-2xl font-extrabold">Masuk ke TourBracket</h1>
          <p className="text-xs text-slate-400">
            Kelola turnamen, dompet token, dan komunitas Anda.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="text"
            placeholder="Username atau Email"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            required
            className="w-full rounded-xl bg-slate-900 border border-slate-700 px-4 py-2.5 text-sm focus:border-cyan-400 focus:outline-none"
          />
          <input
            type="password"
            placeholder="Kata Sandi"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="w-full rounded-xl bg-slate-900 border border-slate-700 px-4 py-2.5 text-sm focus:border-cyan-400 focus:outline-none"
          />
          <button
            disabled={loading}
            className="w-full btn-shimmer rounded-xl py-2.5 text-sm font-bold text-slate-950 disabled:opacity-60"
          >
            {loading ? "Memverifikasi..." : "Masuk"}
          </button>
        </form>

        <div className="flex items-center justify-between text-xs text-slate-400">
          <Link href="/reset-password" className="text-amber-300 hover:underline">
            Lupa kata sandi?
          </Link>
          <Link href="/register" className="text-cyan-400 hover:underline">
            Daftar akun baru
          </Link>
        </div>
      </div>
    </main>
  );
}
