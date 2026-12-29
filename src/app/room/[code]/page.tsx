"use client";

import { use, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { InviteEditorModal } from "@/components/InviteEditorModal";
import { useAuth } from "@/components/ConvexClientProvider";
import { useToast } from "@/components/ToastProvider";

function ConfettiBurst({ active }: { active: boolean }) {
  if (!active) return null;
  const colors = ["#38bdf8", "#10b981", "#f59e0b", "#a78bfa", "#f43f5e"];
  return (
    <>
      {Array.from({ length: 28 }).map((_, i) => (
        <span
          key={i}
          className="confetti-piece"
          style={{
            left: `${(i * 3.7) % 100}%`,
            backgroundColor: colors[i % colors.length],
            animationDuration: `${2.2 + (i % 5) * 0.45}s`,
            animationDelay: `${(i % 6) * 0.12}s`,
          }}
        />
      ))}
    </>
  );
}

type MatchDoc = {
  _id: any;
  round: number;
  position: number;
  playerA?: string;
  playerB?: string;
  eliminatedSlot?: "A" | "B";
  winner?: string;
  status: string;
};

type LayoutNode = {
  match: MatchDoc;
  x: number;
  y: number;
  side: "left" | "right" | "final";
};

type ConnectorLine = {
  key: string;
  d: string;
  color: string;
};

const BOX_W = 200;
const BOX_H = 56;
const COL_GAP = 42;
const ROW_GAP = 14;
const HEADER_H = 44;
const PAD_X = 24;

function computeBracketLayout(matches: MatchDoc[]) {
  const maxRound = Math.max(1, ...matches.map((m) => m.round));
  const roundMap = new Map<number, MatchDoc[]>();
  for (let r = 1; r <= maxRound; r++) {
    roundMap.set(
      r,
      matches.filter((m) => m.round === r).sort((a, b) => a.position - b.position)
    );
  }

  const r1Count = (roundMap.get(1) ?? []).length;
  const leftR1Count = Math.max(1, Math.ceil(r1Count / 2));
  const sideRounds = Math.max(1, maxRound - 1);
  const contentH = Math.max(240, leftR1Count * (BOX_H + ROW_GAP));
  const centerGap = BOX_W + COL_GAP * 2;
  const totalW = PAD_X * 2 + sideRounds * (BOX_W + COL_GAP) * 2 + centerGap;
  const totalH = HEADER_H + contentH + 30;

  const nodes: LayoutNode[] = [];
  const leftCenters = new Map<string, { x: number; y: number }>();
  const rightCenters = new Map<string, { x: number; y: number }>();
  const headers: { label: string; x: number; color: string }[] = [];

  for (let r = 1; r < maxRound; r++) {
    const rMatches = roundMap.get(r) ?? [];
    const half = Math.ceil(rMatches.length / 2);
    const leftList = rMatches.slice(0, half);
    const rightList = rMatches.slice(half);

    const lx = PAD_X + (r - 1) * (BOX_W + COL_GAP);
    const rx = totalW - PAD_X - r * BOX_W - (r - 1) * COL_GAP;

    headers.push({ label: `BRACKET A • R${r}`, x: lx + BOX_W / 2, color: "#0ea5e9" });
    headers.push({ label: `BRACKET B • R${r}`, x: rx + BOX_W / 2, color: "#10b981" });

    const stepL = contentH / Math.max(1, leftList.length);
    leftList.forEach((m, i) => {
      const y = HEADER_H + i * stepL + (stepL - BOX_H) / 2;
      nodes.push({ match: m, x: lx, y, side: "left" });
      leftCenters.set(`${r}-${i}`, { x: lx, y: y + BOX_H / 2 });
    });

    const stepR = contentH / Math.max(1, rightList.length);
    rightList.forEach((m, i) => {
      const y = HEADER_H + i * stepR + (stepR - BOX_H) / 2;
      nodes.push({ match: m, x: rx, y, side: "right" });
      rightCenters.set(`${r}-${i}`, { x: rx, y: y + BOX_H / 2 });
    });
  }

  const finalX = (totalW - BOX_W) / 2;
  const finalY = HEADER_H + (contentH - BOX_H) / 2;
  headers.push({ label: "GRAND FINAL", x: finalX + BOX_W / 2, color: "#f59e0b" });

  const finalMatches = roundMap.get(maxRound) ?? [];
  if (finalMatches[0]) {
    nodes.push({ match: finalMatches[0], x: finalX, y: finalY, side: "final" });
  }

  const lines: ConnectorLine[] = [];
  for (let r = 1; r < maxRound - 1; r++) {
    const rMatches = roundMap.get(r) ?? [];
    const half = Math.ceil(rMatches.length / 2);

    // Left connectors
    for (let i = 0; i < half; i++) {
      const src = leftCenters.get(`${r}-${i}`);
      const dst = leftCenters.get(`${r + 1}-${Math.floor(i / 2)}`);
      if (!src || !dst) continue;
      const sx = src.x + BOX_W;
      const midX = sx + COL_GAP / 2;
      lines.push({
        key: `L-${r}-${i}`,
        d: `M ${sx} ${src.y} H ${midX} V ${dst.y} H ${dst.x}`,
        color: "#0ea5e9",
      });
    }

    // Right connectors
    const rCount = rMatches.length - half;
    for (let i = 0; i < rCount; i++) {
      const src = rightCenters.get(`${r}-${i}`);
      const dst = rightCenters.get(`${r + 1}-${Math.floor(i / 2)}`);
      if (!src || !dst) continue;
      const sx = src.x;
      const dx = dst.x + BOX_W;
      const midX = sx - COL_GAP / 2;
      lines.push({
        key: `R-${r}-${i}`,
        d: `M ${sx} ${src.y} H ${midX} V ${dst.y} H ${dx}`,
        color: "#10b981",
      });
    }
  }

  // Semifinals to Grand Final
  const fy = finalY + BOX_H / 2;
  const lastLeft = leftCenters.get(`${maxRound - 1}-0`);
  if (lastLeft) {
    const sx = lastLeft.x + BOX_W;
    const midX = (sx + finalX) / 2;
    lines.push({
      key: "L-final",
      d: `M ${sx} ${lastLeft.y} H ${midX} V ${fy} H ${finalX}`,
      color: "#f59e0b",
    });
  }
  const lastRight = rightCenters.get(`${maxRound - 1}-0`);
  if (lastRight) {
    const dx = finalX + BOX_W;
    const midX = (lastRight.x + dx) / 2;
    lines.push({
      key: "R-final",
      d: `M ${lastRight.x} ${lastRight.y} H ${midX} V ${fy} H ${dx}`,
      color: "#f59e0b",
    });
  }

  return { nodes, lines, headers, totalW, totalH, finalX, finalY };
}

function exportSplitBracketPng(
  room: { title: string; game: string; code: string; bracketSize: number; champion?: string },
  matches: MatchDoc[],
  isLight: boolean
) {
  const layout = computeBracketLayout(matches);
  const topOffset = 88;
  const canvas = document.createElement("canvas");
  canvas.width = layout.totalW;
  canvas.height = layout.totalH + topOffset + 40;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.fillStyle = isLight ? "#f8fafc" : "#060b18";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Title
  ctx.fillStyle = isLight ? "#0f172a" : "#f8fafc";
  ctx.font = "bold 28px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(room.title, canvas.width / 2, 42);
  ctx.fillStyle = "#0ea5e9";
  ctx.font = "bold 14px monospace";
  ctx.fillText(
    `${room.game}  •  #${room.code}  •  ${room.bracketSize} SLOT`,
    canvas.width / 2,
    68
  );

  // Lines
  ctx.lineWidth = 2;
  for (const line of layout.lines) {
    ctx.strokeStyle = line.color;
    const parts = line.d.split(" ");
    ctx.beginPath();
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < parts.length; i++) {
      const cmd = parts[i];
      if (cmd === "M") {
        cx = Number(parts[++i]);
        cy = Number(parts[++i]) + topOffset;
        ctx.moveTo(cx, cy);
      } else if (cmd === "H") {
        cx = Number(parts[++i]);
        ctx.lineTo(cx, cy);
      } else if (cmd === "V") {
        cy = Number(parts[++i]) + topOffset;
        ctx.lineTo(cx, cy);
      }
    }
    ctx.stroke();
  }

  // Headers
  ctx.font = "bold 11px monospace";
  ctx.textAlign = "center";
  for (const h of layout.headers) {
    ctx.fillStyle = h.color;
    ctx.fillText(h.label, h.x, topOffset + 22);
  }

  // Boxes
  for (const node of layout.nodes) {
    const x = node.x;
    const y = node.y + topOffset;
    const m = node.match;
    const stroke =
      node.side === "final" ? "#f59e0b" : node.side === "left" ? "#0ea5e9" : "#10b981";
    ctx.fillStyle = isLight ? "#ffffff" : "#0f172a";
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.75;
    ctx.fillRect(x, y, BOX_W, BOX_H);
    ctx.strokeRect(x, y, BOX_W, BOX_H);

    ctx.beginPath();
    ctx.moveTo(x, y + BOX_H / 2);
    ctx.lineTo(x + BOX_W, y + BOX_H / 2);
    ctx.strokeStyle = isLight ? "#cbd5e1" : "#1e293b";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.font = "bold 12px sans-serif";
    const aText = (m.playerA ?? "TBD").slice(0, 22);
    ctx.fillStyle =
      m.eliminatedSlot === "A"
        ? "#94a3b8"
        : m.winner && m.winner === m.playerA
        ? "#10b981"
        : isLight
        ? "#0f172a"
        : "#f1f5f9";
    ctx.fillText(aText, x + 10, y + 19);

    const bText = (m.playerB ?? "TBD").slice(0, 22);
    ctx.fillStyle =
      m.eliminatedSlot === "B"
        ? "#94a3b8"
        : m.winner && m.winner === m.playerB
        ? "#10b981"
        : isLight
        ? "#0f172a"
        : "#f1f5f9";
    ctx.fillText(bText, x + 10, y + 45);
  }

  if (room.champion) {
    ctx.fillStyle = "#f59e0b";
    ctx.font = "bold 16px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      `🏆 JUARA: ${room.champion}`,
      layout.finalX + BOX_W / 2,
      layout.finalY + topOffset + BOX_H + 34
    );
  }

  ctx.fillStyle = "#64748b";
  ctx.font = "12px monospace";
  ctx.textAlign = "center";
  ctx.fillText("Dibuat dengan TourBracket", canvas.width / 2, canvas.height - 16);

  const link = document.createElement("a");
  link.download = `bracket-${room.code}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

export default function RoomPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const { sessionToken } = useAuth();
  const { showToast } = useToast();
  const data = useQuery(api.rooms.getByCode, {
    code,
    sessionToken: sessionToken ?? undefined,
  });
  const eliminate = useMutation(api.matches.eliminatePlayer);
  const undoElimination = useMutation(api.matches.undoElimination);

  const [showInvite, setShowInvite] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const [searchTeam, setSearchTeam] = useState("");
  const [zoom, setZoom] = useState(0.75);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragging = useRef({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (data?.room.champion) {
      setCelebrate(true);
      const t = setTimeout(() => setCelebrate(false), 4500);
      return () => clearTimeout(t);
    }
  }, [data?.room.champion]);

  const layout = useMemo(
    () => (data ? computeBracketLayout(data.matches) : null),
    [data]
  );

  if (data === undefined || !layout) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-12 text-center text-slate-400">
        Memuat bagan turnamen...
      </main>
    );
  }
  if (!data) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold">Room Tidak Ditemukan</h1>
        <p className="text-sm text-slate-400">
          Kode room <span className="font-mono text-cyan-400">#{code}</span> tidak tersedia.
        </p>
        <Link href="/tournaments" className="text-cyan-400 underline text-sm">
          Kembali ke daftar turnamen
        </Link>
      </main>
    );
  }

  const { room, matches, canEdit, isOwner, editors } = data;

  async function handleEliminate(matchId: any, slot: "A" | "B") {
    if (!sessionToken) return;
    try {
      await eliminate({ sessionToken, matchId, eliminatedSlot: slot });
      showToast("Tim dicoret & pemenang otomatis maju!", "success");
    } catch (err: any) {
      showToast(err.message ?? "Gagal mencoret tim.", "error");
    }
  }

  async function handleUndo(matchId: any) {
    if (!sessionToken) return;
    try {
      await undoElimination({ sessionToken, matchId });
      showToast("Coretan dibatalkan.", "info");
    } catch (err: any) {
      showToast(err.message ?? "Gagal membatalkan.", "error");
    }
  }

  function handlePointerDown(e: React.PointerEvent) {
    if ((e.target as HTMLElement).closest("button")) return;
    dragging.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  }
  function handlePointerMove(e: React.PointerEvent) {
    if (!dragging.current.active) return;
    setPan({
      x: dragging.current.origX + (e.clientX - dragging.current.startX),
      y: dragging.current.origY + (e.clientY - dragging.current.startY),
    });
  }
  function handlePointerUp() {
    dragging.current.active = false;
  }

  function toggleFullscreen() {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  return (
    <main className="mx-auto max-w-[1600px] px-4 py-8 space-y-5">
      <ConfettiBurst active={celebrate} />

      <header className="glass-panel rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono text-cyan-400 font-bold">#{room.code}</span>
            <span className="rounded-full bg-slate-800 px-2 py-0.5 text-slate-300">
              {room.bracketSize} Slot
            </span>
            <span
              className={`rounded-full px-2 py-0.5 font-bold uppercase ${
                room.status === "live"
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "bg-amber-500/20 text-amber-300"
              }`}
            >
              {room.status}
            </span>
          </div>
          <h1 className="text-2xl font-extrabold">{room.title}</h1>
          <p className="text-xs text-slate-400">
            {room.game} •{" "}
            {canEdit
              ? "Klik nama tim yang KALAH untuk mencoretnya."
              : "Mode Penonton (Real-Time)"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              const isLight = document.documentElement.classList.contains("light");
              exportSplitBracketPng(room, matches, isLight);
              showToast("Gambar bagan PNG berhasil diunduh!", "success");
            }}
            className="rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-3.5 py-2 text-xs"
          >
            📥 Download Bagan PNG
          </button>
          <button
            onClick={() => {
              navigator.clipboard.writeText(window.location.href);
              showToast("Link room disalin!", "success");
            }}
            className="rounded-xl border border-slate-700 bg-slate-900 hover:border-cyan-400 px-3.5 py-2 text-xs font-semibold"
          >
            🔗 Share Link
          </button>
          {isOwner && (
            <button
              onClick={() => setShowInvite(true)}
              className="rounded-xl border border-cyan-500/40 bg-cyan-500/15 text-cyan-300 px-3.5 py-2 text-xs font-semibold"
            >
              + Editor
            </button>
          )}
        </div>
      </header>

      {room.champion && (
        <div className="rounded-2xl bg-gradient-to-r from-amber-500/20 via-emerald-500/15 to-cyan-500/20 border border-amber-400/40 p-4 text-center">
          <p className="text-xs uppercase tracking-widest text-amber-300 font-bold">
            Champion Turnamen
          </p>
          <p className="text-2xl font-extrabold text-amber-200 mt-0.5">
            🏆 {room.champion}
          </p>
        </div>
      )}

      {/* Toolbar */}
      <div className="glass-panel rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
        <input
          type="text"
          value={searchTeam}
          onChange={(e) => setSearchTeam(e.target.value)}
          placeholder="Cari nama tim di bagan..."
          className="w-56 rounded-xl bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs focus:border-cyan-400 focus:outline-none"
        />
        <div className="flex items-center gap-1.5 text-xs">
          <button
            onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.1).toFixed(2))))}
            className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1 font-bold hover:border-cyan-400"
          >
            −
          </button>
          <span className="w-12 text-center font-mono text-slate-300">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2))))}
            className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1 font-bold hover:border-cyan-400"
          >
            +
          </button>
          <button
            onClick={() => {
              setZoom(0.75);
              setPan({ x: 0, y: 0 });
            }}
            className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1 hover:border-cyan-400"
          >
            Reset
          </button>
          <button
            onClick={toggleFullscreen}
            className="rounded-lg bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 px-2.5 py-1 font-semibold"
          >
            ⛶ Fullscreen
          </button>
        </div>
      </div>

      {/* Arena Bracket SVG Orthogonal Tree */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className="glass-panel rounded-3xl overflow-hidden h-[68vh] min-h-[480px] relative cursor-grab active:cursor-grabbing select-none"
      >
        <div
          style={{
            width: layout.totalW,
            height: layout.totalH,
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: "top left",
          }}
          className="relative"
        >
          {/* SVG Garis Konektor Bagan */}
          <svg
            width={layout.totalW}
            height={layout.totalH}
            className="absolute inset-0 pointer-events-none"
          >
            {layout.lines.map((line) => (
              <path
                key={line.key}
                d={line.d}
                fill="none"
                stroke={line.color}
                strokeWidth="2.2"
                strokeOpacity="0.85"
                strokeLinejoin="round"
              />
            ))}
          </svg>

          {/* Header Kolom Ronde */}
          {layout.headers.map((h, i) => (
            <div
              key={i}
              style={{
                left: h.x - 85,
                top: 12,
                width: 170,
                color: h.color,
              }}
              className="absolute text-center text-[11px] font-extrabold uppercase tracking-wider"
            >
              {h.label}
            </div>
          ))}

          {/* Match Boxes */}
          {layout.nodes.map(({ match, x, y, side }) => {
            const q = searchTeam.trim().toLowerCase();
            const isSearchHit =
              q &&
              ((match.playerA ?? "").toLowerCase().includes(q) ||
                (match.playerB ?? "").toLowerCase().includes(q));
            const borderColor = isSearchHit
              ? "border-amber-400 ring-2 ring-amber-400/50"
              : side === "final"
              ? "border-amber-400/80 shadow-lg shadow-amber-500/10"
              : side === "left"
              ? "border-cyan-500/55"
              : "border-emerald-500/55";

            return (
              <div
                key={match._id}
                style={{ left: x, top: y, width: BOX_W, height: BOX_H }}
                className={`absolute rounded-lg bg-slate-900 border-2 overflow-hidden flex flex-col justify-between shadow-md ${borderColor}`}
              >
                {(["A", "B"] as const).map((slot) => {
                  const name = slot === "A" ? match.playerA : match.playerB;
                  const isElim = match.eliminatedSlot === slot;
                  const isWin = Boolean(name && match.winner && match.winner === name);
                  const canClick = Boolean(
                    canEdit && match.playerA && match.playerB && !match.eliminatedSlot
                  );
                  return (
                    <button
                      key={slot}
                      disabled={!canClick}
                      onClick={() => canClick && handleEliminate(match._id, slot)}
                      className={`h-1/2 w-full px-2.5 flex items-center justify-between text-[11px] text-left transition ${
                        slot === "A" ? "border-b border-slate-800/80" : ""
                      } ${
                        isElim
                          ? "bg-rose-500/10 text-slate-500 line-through"
                          : isWin
                          ? "bg-emerald-500/20 text-emerald-300 font-bold"
                          : canClick
                          ? "hover:bg-rose-500/20 text-slate-100 cursor-pointer"
                          : "text-slate-200 cursor-default"
                      }`}
                    >
                      <span className="truncate">{name ?? "TBD"}</span>
                      {isElim && (
                        <span className="text-[9px] font-bold text-rose-400 ml-1">OUT</span>
                      )}
                      {isWin && (
                        <span className="text-[9px] font-bold text-emerald-400 ml-1">WIN</span>
                      )}
                    </button>
                  );
                })}

                {canEdit && match.eliminatedSlot && (
                  <button
                    onClick={() => handleUndo(match._id)}
                    title="Batalkan coretan"
                    className="absolute -right-2 -top-2 h-5 w-5 rounded-full bg-amber-400 text-slate-950 font-bold text-[10px] flex items-center justify-center shadow hover:bg-amber-300"
                  >
                    ↺
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {showInvite && (
        <InviteEditorModal roomId={room._id} editors={editors} onClose={() => setShowInvite(false)} />
      )}
    </main>
  );
}