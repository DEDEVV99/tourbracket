"use client";

import Link from "next/link";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useAuth } from "./ConvexClientProvider";

export function Navbar() {
  const { viewer, sessionToken, setSession } = useAuth();
  const logout = useMutation(api.auth.logout);

  async function handleLogout() {
    if (sessionToken) {
      await logout({ sessionToken }).catch(() => {});
    }
    setSession(null);
  }

  return (
    <nav className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/75 backdrop-blur-xl">
      <div className="mx-auto max-w-7xl px-4 py-3 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2 font-extrabold tracking-tight text-lg">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 to-emerald-400 text-slate-950 font-black">
            TB
          </span>
          <span>TourBracket</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
          <Link href="/tokens" className="rounded-lg px-3 py-1.5 text-slate-300 hover:text-cyan-300 hover:bg-slate-900 transition">
            Token
          </Link>
          <Link href="/tickets" className="rounded-lg px-3 py-1.5 text-slate-300 hover:text-cyan-300 hover:bg-slate-900 transition">
            Ticket
          </Link>
          {viewer && (viewer.role === "admin" || viewer.role === "staff") && (
            <Link
              href="/admin"
              className="rounded-lg bg-amber-400/15 border border-amber-400/30 px-3 py-1.5 font-semibold text-amber-300 hover:bg-amber-400/25 transition"
            >
              Panel {viewer.role.toUpperCase()}
            </Link>
          )}

          {viewer ? (
            <>
              <Link
                href={`/profile/${viewer.username}`}
                className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 font-medium text-slate-200 hover:border-cyan-400/50 transition"
              >
                @{viewer.username}
                <span className="ml-2 rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">
                  {viewer.activeTokenCount} Token
                </span>
              </Link>
              <button
                onClick={handleLogout}
                className="rounded-lg px-3 py-1.5 text-rose-300 hover:bg-rose-500/10 transition"
              >
                Keluar
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-slate-200 hover:border-cyan-400 transition"
              >
                Masuk
              </Link>
              <Link
                href="/register"
                className="rounded-lg btn-shimmer px-3.5 py-1.5 font-bold text-slate-950"
              >
                Daftar
              </Link>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}
