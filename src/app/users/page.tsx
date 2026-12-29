"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { useAuth } from "@/components/ConvexClientProvider";
import { useToast } from "@/components/ToastProvider";

export default function UsersSearchPage() {
  const router = useRouter();
  const { sessionToken, viewer } = useAuth();
  const { showToast } = useToast();
  const [search, setSearch] = useState("");

  const users = useQuery(api.social.searchUsers, {
    q: search,
    sessionToken: sessionToken ?? undefined,
  });
  const toggleFollow = useMutation(api.social.toggleFollow);
  const toggleNotif = useMutation(api.social.toggleRoomNotification);
  const getOrCreateConv = useMutation(api.social.getOrCreateConversation);

  async function handleFollow(targetUserId: any) {
    if (!sessionToken) {
      showToast("Silakan login untuk mengikuti pengguna.", "warning");
      return;
    }
    try {
      const res = await toggleFollow({ sessionToken, targetUserId });
      showToast(
        res.isFollowing
          ? "Berhasil follow! Notifikasi turnamen baru aktif."
          : "Berhenti mengikuti pengguna.",
        "info"
      );
    } catch (err: any) {
      showToast(err.message ?? "Gagal memproses follow.", "error");
    }
  }

  async function handleMessage(targetUserId: any) {
    if (!sessionToken) {
      showToast("Silakan login untuk mengirim pesan.", "warning");
      return;
    }
    try {
      const res = await getOrCreateConv({ sessionToken, targetUserId });
      router.push(`/messages?c=${res.conversationId}`);
    } catch (err: any) {
      showToast(err.message ?? "Gagal membuka chat.", "error");
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 space-y-6">
      <header className="space-y-2">
        <span className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
          Komunitas TourBracket
        </span>
        <h1 className="text-3xl font-extrabold">Cari Pengguna</h1>
        <p className="text-sm text-slate-400">
          Follow penyelenggara favoritmu agar otomatis mendapat notifikasi saat mereka membuat turnamen baru, atau kirim pesan langsung.
        </p>
      </header>

      <input
        type="text"
        placeholder="Cari username atau nama tampilan..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full rounded-2xl glass-panel px-5 py-3.5 text-sm focus:border-cyan-400 focus:outline-none"
      />

      <div className="grid sm:grid-cols-2 gap-4">
        {!users ? (
          <p className="text-sm text-slate-400">Mencari pengguna...</p>
        ) : users.length === 0 ? (
          <p className="text-sm text-slate-400">Pengguna tidak ditemukan.</p>
        ) : (
          users.map((u) => (
            <div
              key={u._id}
              className="glass-panel rounded-2xl p-5 flex items-center justify-between gap-4"
            >
              <Link href={`/profile/${u.username}`} className="flex items-center gap-3 min-w-0">
                <div className="relative h-12 w-12 shrink-0 rounded-full bg-gradient-to-br from-cyan-400 to-emerald-400 p-0.5">
                  <div className="h-full w-full rounded-full bg-slate-950 flex items-center justify-center font-bold uppercase overflow-hidden">
                    {u.avatarUrl ? (
                      <img src={u.avatarUrl} alt={u.displayName} className="h-full w-full object-cover" />
                    ) : (
                      u.displayName[0]
                    )}
                  </div>
                  <span
                    className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-slate-950 ${
                      u.isOnline ? "bg-emerald-400" : "bg-slate-600"
                    }`}
                  />
                </div>
                <div className="min-w-0">
                  <p className="font-bold truncate">{u.displayName}</p>
                  <p className="text-xs text-cyan-400 truncate">
                    @{u.username} • {u.followerCount} pengikut
                  </p>
                </div>
              </Link>

              {viewer && !u.isSelf && (
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => handleFollow(u._id)}
                      className={`rounded-lg px-3 py-1 text-xs font-bold ${
                        u.isFollowing
                          ? "bg-slate-800 text-slate-200"
                          : "bg-cyan-500 text-slate-950"
                      }`}
                    >
                      {u.isFollowing ? "Following" : "Follow"}
                    </button>
                    <button
                      onClick={() => handleMessage(u._id)}
                      className="rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-1 text-xs font-semibold"
                    >
                      Chat
                    </button>
                  </div>
                  {u.isFollowing && (
                    <button
                      onClick={() =>
                        sessionToken &&
                        toggleNotif({ sessionToken, targetUserId: u._id }).then((r) =>
                          showToast(
                            r.notifyOnNewRoom
                              ? `Notifikasi turnamen @${u.username} dihidupkan.`
                              : `Notifikasi turnamen @${u.username} dimatikan.`,
                            "info"
                          )
                        )
                      }
                      className="text-[10px] text-amber-300 hover:underline"
                    >
                      {u.notifyOnNewRoom ? "🔔 Notif Room ON" : "🔕 Notif Room OFF"}
                    </button>
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </main>
  );
}
