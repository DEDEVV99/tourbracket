"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { useRouter } from "next/navigation";
import { api } from "../../convex/_generated/api";
import { useAuth } from "./ConvexClientProvider";
import { useToast } from "./ToastProvider";

const BRACKET_SIZES = [4, 8, 16, 32, 64, 128, 256];

const RANDOM_TEAM_PREFIXES = [
  "Garuda",
  "Nusantara",
  "Phoenix",
  "Valkyrie",
  "Titan",
  "Shadow",
  "Apex",
  "Nova",
  "Zenith",
  "Aegis",
  "Crimson",
  "Storm",
  "Hyper",
  "Omega",
  "Vanguard",
  "Quantum",
  "Raptor",
  "Eclipse",
  "Obsidian",
  "Phantom",
  "Dragon",
  "Spartan",
  "Vortex",
  "Blaze",
];

const RANDOM_TEAM_SUFFIXES = [
  "Esports",
  "Squad",
  "Gaming",
  "United",
  "Legends",
  "Reborn",
  "Prime",
  "Elite",
  "Force",
  "Wolves",
  "Tigers",
  "Eagles",
  "Knights",
  "Kings",
  "Hunters",
  "Riders",
  "Striker",
  "Dominators",
  "Zero",
  "X",
];

function fisherYates<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function generateUniqueTeamNames(count: number, existing: Set<string>): string[] {
  const results: string[] = [];
  const used = new Set(Array.from(existing).map((s) => s.toLowerCase()));
  let guard = 0;

  while (results.length < count && guard < count * 20) {
    guard++;
    const p = RANDOM_TEAM_PREFIXES[Math.floor(Math.random() * RANDOM_TEAM_PREFIXES.length)];
    const s = RANDOM_TEAM_SUFFIXES[Math.floor(Math.random() * RANDOM_TEAM_SUFFIXES.length)];
    const candidate = `${p} ${s}`;
    if (!used.has(candidate.toLowerCase())) {
      used.add(candidate.toLowerCase());
      results.push(candidate);
    }
  }

  let num = 1;
  while (results.length < count) {
    const candidate = `Tim Acak ${num++}`;
    if (!used.has(candidate.toLowerCase())) {
      used.add(candidate.toLowerCase());
      results.push(candidate);
    }
  }
  return results;
}

function resizeSlots(prev: string[], nextSize: number): string[] {
  if (nextSize <= prev.length) {
    return prev.slice(0, nextSize);
  }
  return [...prev, ...new Array(nextSize - prev.length).fill("")];
}

export function CreateRoomWizard({ onClose }: { onClose: () => void }) {
  const { sessionToken, viewer } = useAuth();
  const { showToast } = useToast();
  const createRoom = useMutation(api.rooms.createRoom);
  const wallet = useQuery(
    api.tokens.getMyWallet,
    sessionToken ? { sessionToken } : "skip"
  );
  const router = useRouter();

  const [step, setStep] = useState(1);
  const [title, setTitle] = useState("");
  const [game, setGame] = useState("Mobile Legends");
  const [bracketSize, setBracketSize] = useState(8);
  const [format, setFormat] = useState<
    "single_elimination" | "double_elimination" | "round_robin"
  >("single_elimination");
  const [slots, setSlots] = useState<string[]>(() => new Array(8).fill(""));
  const [showBulk, setShowBulk] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [showValidation, setShowValidation] = useState(false);
  const [tokenCode, setTokenCode] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const needsToken = bracketSize >= 16 && viewer?.role !== "admin";
  const activeTokens = wallet?.tokens.filter((t) => t.status === "active") ?? [];

  const filledCount = slots.filter((s) => s.trim().length > 0).length;
  const emptyCount = bracketSize - filledCount;

  function handleSelectSize(nextSize: number) {
    setBracketSize(nextSize);
    setSlots((prev) => resizeSlots(prev, nextSize));
    setShowValidation(false);
  }

  function updateSlot(index: number, value: string) {
    setSlots((prev) => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
  }

  function handleGenerateRandomEmpty() {
    const existing = new Set(slots.map((s) => s.trim()).filter(Boolean));
    const missingIndexes = slots
      .map((s, idx) => (s.trim() ? -1 : idx))
      .filter((idx) => idx !== -1);

    if (missingIndexes.length === 0) {
      // Kalau sudah penuh semua, acak ulang semua nama tim
      const freshNames = generateUniqueTeamNames(bracketSize, new Set());
      setSlots(freshNames);
      setShowValidation(false);
      showToast(`Seluruh ${bracketSize} bagan diisi ulang dengan nama tim acak!`, "info");
      return;
    }

    const generated = generateUniqueTeamNames(missingIndexes.length, existing);
    setSlots((prev) => {
      const next = [...prev];
      missingIndexes.forEach((slotIdx, i) => {
        next[slotIdx] = generated[i];
      });
      return next;
    });
    setShowValidation(false);
    showToast(`${missingIndexes.length} bagan kosong berhasil diisi nama tim acak!`, "success");
  }

  function handleShufflePositions() {
    setSlots((prev) => fisherYates(prev));
    showToast("Posisi tim di dalam bagan berhasil diacak!", "info");
  }

  function handleClearAll() {
    setSlots(new Array(bracketSize).fill(""));
    setShowValidation(false);
    showToast("Semua nama tim di bagan dikosongkan.", "info");
  }

  function applyBulkToSlots() {
    const parsed = bulkText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parsed.length === 0) {
      showToast("Isi minimal 1 nama tim per baris.", "warning");
      return;
    }
    const next = new Array(bracketSize).fill("");
    for (let i = 0; i < Math.min(parsed.length, bracketSize); i++) {
      next[i] = parsed[i];
    }
    setSlots(next);
    setBulkText("");
    setShowBulk(false);
    setShowValidation(false);
    showToast(
      `${Math.min(parsed.length, bracketSize)} nama tim dimasukkan ke bagan.`,
      "success"
    );
  }

  async function handleCreate() {
    if (!sessionToken) {
      showToast("Silakan login terlebih dahulu.", "error");
      return;
    }

    const trimmedSlots = slots.map((s) => s.trim());
    const empties = trimmedSlots.filter((s) => s.length === 0).length;
    if (empties > 0) {
      setShowValidation(true);
      showToast(
        `Tidak bisa membuat room! Masih ada ${empties} bagan yang kosong (belum ada nama tim).`,
        "error"
      );
      return;
    }

    if (needsToken && !tokenCode.trim()) {
      showToast(
        `Bracket ${bracketSize} peserta wajib memakai 1 Token aktif.`,
        "warning"
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await createRoom({
        sessionToken,
        title: title.trim() || "Turnamen Baru",
        game: game.trim() || "Game",
        format,
        bracketSize,
        isPublic,
        participants: trimmedSlots,
        tokenCode: needsToken ? tokenCode.trim().toUpperCase() : undefined,
      });
      showToast(`Room #${res.code} berhasil dibuat!`, "success");
      onClose();
      router.push(`/room/${res.code}`);
    } catch (err: any) {
      showToast(err.message ?? "Gagal membuat room turnamen.", "error");
    } finally {
      setSubmitting(false);
    }
  }

  // Kelompokkan slot menjadi pasangan Match Babak 1
  const matchPairs: { matchNo: number; idxA: number; idxB: number }[] = [];
  for (let i = 0; i < bracketSize; i += 2) {
    matchPairs.push({ matchNo: i / 2 + 1, idxA: i, idxB: i + 1 });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="glass-panel w-full max-w-3xl rounded-2xl p-6 space-y-5 border-cyan-500/30 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
              Langkah {step} dari 2
            </p>
            <h2 className="text-xl font-bold">Buat Room Turnamen</h2>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white text-sm"
          >
            Tutup
          </button>
        </div>

        {!viewer ? (
          <div className="text-center space-y-4 py-6">
            <p className="text-sm text-slate-300">
              Anda harus login terlebih dahulu untuk membuat bagan turnamen.
            </p>
            <Link
              href="/login"
              onClick={onClose}
              className="inline-block btn-shimmer rounded-xl px-5 py-2.5 text-sm font-bold text-slate-950"
            >
              Ke Halaman Login
            </Link>
          </div>
        ) : step === 1 ? (
          <div className="space-y-4">
            <input
              type="text"
              placeholder="Nama Turnamen (mis. Piala Komunitas Season 5)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2.5 text-sm focus:border-cyan-400 focus:outline-none"
            />
            <input
              type="text"
              placeholder="Nama Game / Cabang"
              value={game}
              onChange={(e) => setGame(e.target.value)}
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2.5 text-sm focus:border-cyan-400 focus:outline-none"
            />

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Ukuran Bracket (16 ke atas wajib 1 Token)
              </p>
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                {BRACKET_SIZES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => handleSelectSize(s)}
                    className={`rounded-lg py-2 text-xs font-bold border transition ${
                      bracketSize === s
                        ? s >= 16
                          ? "bg-amber-400 text-slate-950 border-amber-300"
                          : "bg-cyan-500 text-slate-950 border-cyan-400"
                        : "bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500"
                    }`}
                  >
                    {s}
                    <span className="block text-[9px] font-medium opacity-80">
                      {s >= 16 ? "TOKEN" : "GRATIS"}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {needsToken && (
              <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-amber-300">
                    Token Wajib ({activeTokens.length} aktif tersedia)
                  </span>
                  <Link
                    href="/tokens"
                    onClick={onClose}
                    className="underline text-cyan-300"
                  >
                    Pesan Token
                  </Link>
                </div>
                <input
                  type="text"
                  placeholder="Masukkan kode token (TBRK-XXXX-XXXX)"
                  value={tokenCode}
                  onChange={(e) => setTokenCode(e.target.value.toUpperCase())}
                  className="w-full rounded-lg bg-slate-950 border border-amber-400/40 px-3 py-2 text-sm font-mono focus:outline-none"
                />
                {activeTokens.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {activeTokens.slice(0, 4).map((t) => (
                      <button
                        key={t._id}
                        type="button"
                        onClick={() => setTokenCode(t.code)}
                        className="rounded bg-slate-900 px-2 py-0.5 text-[11px] font-mono text-amber-200 hover:bg-slate-800"
                      >
                        Pakai {t.code}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as any)}
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2.5 text-sm focus:border-cyan-400 focus:outline-none"
            >
              <option value="single_elimination">
                Single Elimination (Sistem Coret)
              </option>
              <option value="double_elimination">Double Elimination</option>
              <option value="round_robin">Round Robin</option>
            </select>

            <label className="flex items-center gap-2 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={isPublic}
                onChange={(e) => setIsPublic(e.target.checked)}
              />
              Tampilkan di daftar Turnamen publik
            </label>

            <button
              onClick={() => setStep(2)}
              className="w-full rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold py-2.5 text-sm transition"
            >
              Lanjut ke Isi Bagan ({bracketSize} Slot) →
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleGenerateRandomEmpty}
                className="rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 px-3 py-1.5 text-xs font-bold text-emerald-300"
              >
                {emptyCount > 0
                  ? `🎲 Generate Nama Tim Acak (${emptyCount} kosong)`
                  : "🎲 Acak Ulang Semua Nama"}
              </button>
              <button
                type="button"
                onClick={handleShufflePositions}
                className="rounded-lg bg-slate-800 hover:bg-slate-700 border border-cyan-500/30 px-3 py-1.5 text-xs font-semibold text-cyan-300"
              >
                🔀 Acak Posisi Bagan
              </button>
              <button
                type="button"
                onClick={() => setShowBulk((v) => !v)}
                className="rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200"
              >
                📋 Tempel Massal
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                className="rounded-lg bg-rose-500/15 hover:bg-rose-500/25 px-3 py-1.5 text-xs font-semibold text-rose-300 ml-auto"
              >
                Kosongkan Semua
              </button>
            </div>

            {showBulk && (
              <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 space-y-2">
                <textarea
                  rows={4}
                  placeholder={`Tempel hingga ${bracketSize} nama tim (1 baris = 1 slot bagan)...`}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs font-mono focus:border-cyan-400 focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowBulk(false)}
                    className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-300"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={applyBulkToSlots}
                    className="rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-4 py-1.5 text-xs"
                  >
                    Masukkan ke Bagan
                  </button>
                </div>
              </div>
            )}

            {/* Status counter */}
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300">
                Isi nama tim langsung pada setiap kotak bagan di bawah:
              </span>
              <span
                className={`font-bold px-2.5 py-0.5 rounded-full ${
                  emptyCount === 0
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-amber-500/20 text-amber-300"
                }`}
              >
                Terisi {filledCount} / {bracketSize}
              </span>
            </div>

            {showValidation && emptyCount > 0 && (
              <div className="rounded-xl border border-rose-500/50 bg-rose-500/15 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
                Tidak bisa membuat room karena masih ada {emptyCount} slot bagan
                yang kosong. Silakan isi manual atau klik &quot;Generate Nama Tim Acak&quot;.
              </div>
            )}

            {/* List Bagan Babak 1 yang bisa diisi langsung */}
            <div className="max-h-[45vh] overflow-y-auto pr-1 grid sm:grid-cols-2 gap-3">
              {matchPairs.map(({ matchNo, idxA, idxB }) => {
                const emptyA = !slots[idxA]?.trim();
                const emptyB = !slots[idxB]?.trim();
                return (
                  <div
                    key={matchNo}
                    className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 space-y-2"
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-400">
                      Match {matchNo}
                    </p>
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono text-slate-500 w-6">
                          #{idxA + 1}
                        </span>
                        <input
                          type="text"
                          value={slots[idxA] ?? ""}
                          onChange={(e) => updateSlot(idxA, e.target.value)}
                          placeholder={`Nama Tim Slot ${idxA + 1}`}
                          className={`flex-1 rounded-lg bg-slate-900 border px-2.5 py-1.5 text-xs focus:outline-none ${
                            showValidation && emptyA
                              ? "border-rose-500 focus:border-rose-400 placeholder:text-rose-400/70"
                              : "border-slate-700 focus:border-cyan-400"
                          }`}
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono text-slate-500 w-6">
                          #{idxB + 1}
                        </span>
                        <input
                          type="text"
                          value={slots[idxB] ?? ""}
                          onChange={(e) => updateSlot(idxB, e.target.value)}
                          placeholder={`Nama Tim Slot ${idxB + 1}`}
                          className={`flex-1 rounded-lg bg-slate-900 border px-2.5 py-1.5 text-xs focus:outline-none ${
                            showValidation && emptyB
                              ? "border-rose-500 focus:border-rose-400 placeholder:text-rose-400/70"
                              : "border-slate-700 focus:border-cyan-400"
                          }`}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex gap-3 pt-1">
              <button
                onClick={() => setStep(1)}
                className="flex-1 rounded-lg bg-slate-800 hover:bg-slate-700 py-2.5 text-sm font-medium"
              >
                Kembali
              </button>
              <button
                onClick={handleCreate}
                disabled={submitting}
                className="flex-1 rounded-lg btn-shimmer text-slate-950 font-bold py-2.5 text-sm disabled:opacity-60"
              >
                {submitting
                  ? "Membuat Bagan..."
                  : `Luncurkan Bracket ${bracketSize}`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
