"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useConvex, useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Id } from "../../../convex/_generated/dataModel";
import { CreateRoomWizard } from "@/components/CreateRoomWizard";
import { useAuth } from "@/components/ConvexClientProvider";
import { useToast } from "@/components/ToastProvider";

function TournamentsInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const mineParam = searchParams.get("mine") === "1";

  const convex = useConvex();
  const { viewer, sessionToken } = useAuth();
  const { showToast } = useToast();

  const [status, setStatus] = useState<"all" | "live" | "completed">("all");
  const [onlyMine, setOnlyMine] = useState(mineParam);
  const [search, setSearch] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [showWizard, setShowWizard] = useState(false);
  const [armedDeleteId, setArmedDeleteId] = useState<Id<"rooms"> | null>(null);

  useEffect(() => {
    setOnlyMine(mineParam);
  }, [mineParam]);

  const publicRooms = useQuery(api.rooms.listPublic, { status, search });
  const myRooms = useQuery(
    api.rooms.listMine,
    sessionToken && onlyMine ? { sessionToken } : "skip"
  );
  const deleteRoom = useMutation(api.rooms.deleteRoom);

  useEffect(() => {
    if (!armedDeleteId) return;
    const t = setTimeout(() => setArmedDeleteId(null), 5000);
    return () => clearTimeout(t);
  }, [armedDeleteId]);

  const isStaff = viewer?.role === "admin" || viewer?.role === "staff";
  const sourceRooms = onlyMine ? myRooms : publicRooms;
  const visibleRooms = (sourceRooms ?? []).filter((r) => {
    if (status !== "all" && r.status !== status) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        r.title.toLowerCase().includes(q) ||
        r.game.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q)
      );
    }
    return true;
  });

  async function handleJoinRoom(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = joinCode.trim().replace(/^#/, "").toUpperCase();
    if (!cleaned) {
      showToast("Masukkan kode room terlebih dahulu.", "warning");
      return;
    }
    setChecking(true);
    try {
      const check = await convex.query(api.rooms.checkRoomExists, { code: cleaned });
      if (check.exists) {
        router.push(`/room/${check.code}`);
      } else {
        showToast(`Room #${cleaned} tidak ditemukan.`, "error");
      }
    } catch {
      showToast("Gagal memeriksa kode room.", "error");
    } finally {
      setChecking(false);
    }
  }

  async function handleDelete(e: React.MouseEvent, roomId: Id<"rooms">) {
    e.preventDefault();
    e.stopPropagation();
    if (!sessionToken) return;
    if (armedDeleteId !== roomId) {
      setArmedDeleteId(roomId);
      showToast("Klik sekali lagi dalam 5 detik untuk menghapus turnamen.", "warning");
      return;
    }
    try {
      await deleteRoom({ sessionToken, roomId });
      showToast("Turnamen berhasil dihapus.", "success");
      setArmedDeleteId(null);
    } catch (err: any) {
      showToast(err.message ?? "Gagal menghapus turnamen.", "error");
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
            {onlyMine ? "Room Milik Anda" : viewer ? `Beranda @${viewer.username}` : "Jelajahi Arena"}
          </span>
          <h1 className="text-3xl font-extrabold mt-1">
            {onlyMine ? "Turnamen Saya" : "Daftar Turnamen"}
          </h1>
        </div>
        <button
          onClick={() => setShowWizard(true)}
          className="btn-shimmer rounded-xl px-5 py-2.5 text-sm font-bold text-slate-950"
        >
          + Buat Turnamen
        </button>
      </header>

      <div className="grid md:grid-cols-[1fr_auto] gap-4">
        <div className="glass-panel rounded-2xl p-4 flex flex-wrap items-center gap-3">
          <input
            type="text"
            placeholder="Cari judul turnamen, game, atau kode room..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 min-w-[200px] rounded-xl bg-slate-950 border border-slate-700 px-4 py-2 text-sm focus:border-cyan-400 focus:outline-none"
          />
          <div className="flex flex-wrap gap-1.5">
            {(["all", "live", "completed"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setStatus(s)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize ${
                  status === s
                    ? "bg-cyan-500 text-slate-950"
                    : "bg-slate-900 text-slate-300"
                }`}
              >
                {s === "all" ? "Semua" : s}
              </button>
            ))}
            {viewer && (
              <button
                onClick={() => setOnlyMine((v) => !v)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  onlyMine
                    ? "bg-amber-400 text-slate-950"
                    : "bg-slate-900 text-amber-300"
                }`}
              >
                Milik Saya
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleJoinRoom} className="glass-panel rounded-2xl p-4 flex gap-2">
          <input
            type="text"
            placeholder="Kode Room (AB12CD)"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            className="w-40 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm font-mono focus:border-cyan-400 focus:outline-none"
          />
          <button
            disabled={checking}
            className="rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-4 py-2 text-xs"
          >
            {checking ? "Cek..." : "Masuk"}
          </button>
        </form>
      </div>

      <section className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {!sourceRooms ? (
          <p className="text-sm text-slate-400">Memuat daftar turnamen...</p>
        ) : visibleRooms.length === 0 ? (
          <p className="text-sm text-slate-400">
            {onlyMine
              ? "Anda belum membuat turnamen apa pun. Klik + Buat Turnamen untuk memulai."
              : "Tidak ada turnamen yang cocok."}
          </p>
        ) : (
          visibleRooms.map((room) => {
            const canDelete = Boolean(
              viewer && (isStaff || room.ownerId === viewer._id)
            );
            return (
              <Link
                key={room._id}
                href={`/room/${room.code}`}
                className="glass-panel glass-panel-glow rounded-2xl p-5 transition-all space-y-3 relative flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono text-cyan-400">#{room.code}</span>
                    <span
                      className={`text-[10px] uppercase font-bold rounded-full px-2.5 py-0.5 ${
                        room.status === "live"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-slate-800 text-slate-300"
                      }`}
                    >
                      {room.bracketSize} Slot • {room.status}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold line-clamp-1">{room.title}</h3>
                  <p className="text-xs text-slate-400">
                    {room.game} • {room.participants.length} Peserta
                  </p>
                  {room.champion && (
                    <p className="text-xs text-amber-300 font-semibold">
                      🏆 Juara: {room.champion}
                    </p>
                  )}
                </div>

                {canDelete && (
                  <div className="pt-2 border-t border-slate-800/70 flex justify-end">
                    <button
                      onClick={(e) => handleDelete(e, room._id)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                        armedDeleteId === room._id
                          ? "bg-rose-500 text-white animate-pulse"
                          : "bg-rose-500/15 text-rose-300 hover:bg-rose-500/30"
                      }`}
                    >
                      {armedDeleteId === room._id ? "Yakin Hapus?" : "Hapus"}
                    </button>
                  </div>
                )}
              </Link>
            );
          })
        )}
      </section>

      {showWizard && <CreateRoomWizard onClose={() => setShowWizard(false)} />}
    </main>
  );
}

export default function TournamentsPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-6xl px-4 py-10 text-sm text-slate-400">Memuat...</main>}>
      <TournamentsInner />
    </Suspense>
  );
}
