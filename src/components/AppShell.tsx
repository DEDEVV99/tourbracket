"use client";

import { ReactNode, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useAuth } from "./ConvexClientProvider";
import { useToast } from "./ToastProvider";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { viewer, sessionToken, setSession } = useAuth();
  const { showToast } = useToast();
  const logout = useMutation(api.auth.logout);
  const markRead = useMutation(api.notifications.markRead);
  const markAllRead = useMutation(api.notifications.markAllRead);

  const notifSummary = useQuery(api.notifications.getSummary, {
    sessionToken: sessionToken ?? undefined,
  });

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    const saved = window.localStorage.getItem("tb_theme");
    if (saved === "light") {
      setTheme("light");
      document.documentElement.classList.add("light");
    }
  }, []);

  function toggleTheme() {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      if (next === "light") {
        document.documentElement.classList.add("light");
      } else {
        document.documentElement.classList.remove("light");
      }
      window.localStorage.setItem("tb_theme", next);
      return next;
    });
  }

  const isStaff = viewer?.role === "admin" || viewer?.role === "staff";

  const navItems = [
    { href: "/", label: "Beranda", badge: 0 },
    { href: "/tournaments", label: "Turnamen", badge: 0 },
    ...(viewer
      ? [{ href: "/tournaments?mine=1", label: "Turnamen Saya", badge: 0 }]
      : []),
    { href: "/posts", label: "Postingan", badge: 0 },
    { href: "/tokens", label: "Token", badge: isStaff ? notifSummary?.pendingOrders ?? 0 : 0 },
    { href: "/tickets", label: "Ticket", badge: notifSummary?.openTickets ?? 0 },
    { href: "/users", label: "Cari User", badge: 0 },
    { href: "/messages", label: "Pesan", badge: notifSummary?.unreadMessages ?? 0 },
    ...(isStaff
      ? [
          {
            href: "/admin",
            label: `Panel ${viewer.role.toUpperCase()}`,
            badge: (notifSummary?.pendingOrders ?? 0) + (notifSummary?.openTickets ?? 0),
          },
        ]
      : []),
  ];

  async function handleLogout() {
    if (sessionToken) {
      await logout({ sessionToken }).catch(() => {});
    }
    setSession(null);
    showToast("Berhasil keluar dari akun.", "info");
    router.push("/");
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header Topbar */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur-xl">
        <div className="mx-auto max-w-7xl px-4 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2.5 shrink-0">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 to-emerald-400 text-slate-950 font-black text-xs shadow-lg shadow-cyan-500/20">
                TB
              </span>
              <span className="font-extrabold tracking-tight text-base">
                TourBracket
              </span>
            </Link>

            <nav className="hidden lg:flex items-center gap-1">
              {navItems.map((item) => {
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition ${
                      active
                        ? "bg-cyan-500/15 text-cyan-300 border border-cyan-500/30"
                        : "text-slate-300 hover:bg-slate-900 hover:text-white border border-transparent"
                    }`}
                  >
                    <span>{item.label}</span>
                    {item.badge > 0 && (
                      <span className="rounded-full bg-rose-500 text-white text-[10px] font-bold px-1.5 py-0.5 leading-none">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5 relative">
            <button
              onClick={toggleTheme}
              title={theme === "dark" ? "Ganti ke Light Mode" : "Ganti ke Dark Mode"}
              className="rounded-xl border border-slate-700 bg-slate-900/90 hover:border-cyan-400/60 px-2.5 py-1.5 text-xs font-semibold transition"
            >
              {theme === "dark" ? "☀️" : "🌙"}
            </button>

            {viewer && (
              <button
                onClick={() => setNotifOpen((v) => !v)}
                className="relative rounded-xl border border-slate-700 bg-slate-900/90 hover:border-cyan-400/60 px-3 py-1.5 text-xs font-semibold transition"
              >
                🔔
                <span className="hidden sm:inline ml-1">Notif</span>
                {(notifSummary?.unreadNotifications ?? 0) > 0 && (
                  <span className="ml-1.5 rounded-full bg-rose-500 text-white px-1.5 py-0.5 text-[10px] font-bold">
                    {notifSummary?.unreadNotifications}
                  </span>
                )}
              </button>
            )}

            {viewer ? (
              <div className="hidden md:flex items-center gap-2">
                <Link
                  href={`/profile/${viewer.username}`}
                  className="rounded-xl border border-slate-700 bg-slate-900 hover:border-cyan-400/60 px-3 py-1.5 text-xs font-semibold flex items-center gap-2"
                >
                  <span>@{viewer.username}</span>
                  {isStaff && (
                    <span className="text-emerald-300 font-mono">
                      {viewer.activeTokenCount}T
                    </span>
                  )}
                </Link>
                <button
                  onClick={handleLogout}
                  className="rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 px-3 py-1.5 text-xs font-semibold transition"
                >
                  Keluar
                </button>
              </div>
            ) : (
              <div className="hidden sm:flex items-center gap-2">
                <Link
                  href="/login"
                  className="rounded-xl border border-slate-700 px-3.5 py-1.5 text-xs font-semibold hover:border-cyan-400 transition"
                >
                  Masuk
                </Link>
                <Link
                  href="/register"
                  className="rounded-xl btn-shimmer px-3.5 py-1.5 text-xs font-bold text-slate-950"
                >
                  Daftar
                </Link>
              </div>
            )}

            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-bold"
            >
              ☰
            </button>

            {notifOpen && viewer && (
              <div className="absolute right-0 top-12 w-80 max-w-[90vw] glass-panel rounded-2xl p-4 space-y-3 z-50 border-cyan-500/30">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-bold">Notifikasi</p>
                  <button
                    onClick={() =>
                      sessionToken && markAllRead({ sessionToken })
                    }
                    className="text-[11px] text-cyan-300 hover:underline"
                  >
                    Tandai semua dibaca
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto space-y-2">
                  {(notifSummary?.recent ?? []).length === 0 ? (
                    <p className="text-xs text-slate-400 py-4 text-center">
                      Belum ada notifikasi.
                    </p>
                  ) : (
                    (notifSummary?.recent ?? []).map((n) => (
                      <Link
                        key={n._id}
                        href={n.linkUrl}
                        onClick={() => {
                          if (sessionToken && !n.isRead) {
                            markRead({ sessionToken, notificationId: n._id });
                          }
                          setNotifOpen(false);
                        }}
                        className={`block rounded-xl p-2.5 text-xs transition border ${
                          n.isRead
                            ? "bg-slate-950/50 border-slate-800/70 text-slate-400"
                            : "bg-cyan-500/10 border-cyan-500/30 text-slate-100"
                        }`}
                      >
                        <p className="font-bold">{n.title}</p>
                        <p className="mt-0.5 opacity-90">{n.message}</p>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="flex-1">{children}</div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex justify-end">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-72 bg-slate-950 border-l border-slate-800 h-full p-5 flex flex-col justify-between z-10">
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-lg">Menu</span>
                <button
                  onClick={() => setMobileOpen(false)}
                  className="text-xs text-slate-400"
                >
                  Tutup
                </button>
              </div>
              <nav className="space-y-1">
                {navItems.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-900"
                  >
                    <span>{item.label}</span>
                    {item.badge > 0 && (
                      <span className="rounded-full bg-rose-500 text-white text-[10px] font-bold px-2 py-0.5">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                ))}
                {viewer && (
                  <Link
                    href={`/profile/${viewer.username}`}
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-cyan-300 hover:bg-slate-900"
                  >
                    <span>Profil (@{viewer.username})</span>
                  </Link>
                )}
              </nav>
            </div>
            {viewer ? (
              <button
                onClick={() => {
                  setMobileOpen(false);
                  handleLogout();
                }}
                className="w-full rounded-xl bg-rose-500/15 text-rose-300 py-2.5 text-sm font-semibold"
              >
                Keluar
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="text-center rounded-xl border border-slate-700 py-2 text-xs font-semibold"
                >
                  Masuk
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMobileOpen(false)}
                  className="text-center rounded-xl btn-shimmer py-2 text-xs font-bold text-slate-950"
                >
                  Daftar
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
