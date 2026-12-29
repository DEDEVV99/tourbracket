"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Id } from "../../../convex/_generated/dataModel";
import { useAuth } from "@/components/ConvexClientProvider";
import { useToast } from "@/components/ToastProvider";

function MessagesInner() {
  const params = useSearchParams();
  const initialId = params.get("c") as Id<"conversations"> | null;
  const { sessionToken, viewer } = useAuth();
  const { showToast } = useToast();

  const conversations = useQuery(
    api.social.listConversations,
    sessionToken ? { sessionToken } : "skip"
  );
  const [selectedId, setSelectedId] = useState<Id<"conversations"> | null>(initialId);
  const [body, setBody] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialId) setSelectedId(initialId);
  }, [initialId]);

  const messages = useQuery(
    api.social.getMessages,
    sessionToken && selectedId ? { sessionToken, conversationId: selectedId } : "skip"
  );
  const sendMsg = useMutation(api.social.sendDirectMessage);
  const setDisappearing = useMutation(api.social.setDisappearingDays);
  const markRead = useMutation(api.social.markConversationRead);

  useEffect(() => {
    if (sessionToken && selectedId) {
      markRead({ sessionToken, conversationId: selectedId }).catch(() => {});
    }
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages?.length, selectedId, sessionToken, markRead]);

  if (!viewer) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-12 text-center space-y-4">
        <p className="text-slate-300">Silakan login untuk mengakses pesan langsung.</p>
        <Link href="/login" className="inline-block btn-shimmer rounded-xl px-5 py-2.5 text-sm font-bold text-slate-950">
          Masuk Sekarang
        </Link>
      </main>
    );
  }

  const activeConv = conversations?.find((c) => c._id === selectedId);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!sessionToken || !selectedId || !body.trim()) return;
    try {
      await sendMsg({ sessionToken, conversationId: selectedId, body });
      setBody("");
    } catch (err: any) {
      showToast(err.message ?? "Gagal mengirim pesan.", "error");
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <div className="glass-panel rounded-2xl grid md:grid-cols-[300px_1fr] min-h-[580px] overflow-hidden">
        {/* Daftar Percakapan */}
        <aside className="border-r border-slate-800 p-4 space-y-3 overflow-y-auto">
          <div className="flex items-center justify-between">
            <h1 className="font-extrabold text-lg">Pesan</h1>
            <Link href="/users" className="text-xs text-cyan-400 hover:underline">
              + Cari User
            </Link>
          </div>
          {(conversations ?? []).length === 0 ? (
            <p className="text-xs text-slate-400 py-4">
              Belum ada percakapan. Cari user untuk mulai mengobrol.
            </p>
          ) : (
            (conversations ?? []).map((c) => (
              <button
                key={c._id}
                onClick={() => setSelectedId(c._id)}
                className={`w-full text-left rounded-xl p-3 transition border ${
                  selectedId === c._id
                    ? "bg-cyan-500/15 border-cyan-500/40"
                    : "bg-slate-900/60 border-slate-800 hover:bg-slate-900"
                }`}
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-bold truncate flex items-center gap-1.5">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        c.peer?.isOnline ? "bg-emerald-400" : "bg-slate-600"
                      }`}
                    />
                    @{c.peer?.username ?? "user"}
                  </p>
                  {c.unreadCount > 0 && (
                    <span className="rounded-full bg-rose-500 text-white text-[10px] font-bold px-1.5 py-0.5">
                      {c.unreadCount}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 truncate mt-1">
                  {c.lastMessage || "Belum ada pesan"}
                </p>
              </button>
            ))
          )}
        </aside>

        {/* Area Chat */}
        <section className="flex flex-col p-4">
          {!selectedId ? (
            <div className="flex-1 flex items-center justify-center text-sm text-slate-400">
              Pilih percakapan di sebelah kiri untuk mulai mengobrol.
            </div>
          ) : (
            <>
              <div className="pb-3 mb-3 border-b border-slate-800 flex items-center justify-between">
                <div>
                  <p className="font-bold">{activeConv?.peer?.displayName}</p>
                  <p className="text-xs text-slate-400">
                    @{activeConv?.peer?.username} •{" "}
                    {activeConv?.peer?.isOnline ? (
                      <span className="text-emerald-300">Online</span>
                    ) : (
                      "Offline"
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={activeConv?.disappearingDays ?? 0}
                    onChange={(e) =>
                      sessionToken &&
                      selectedId &&
                      setDisappearing({
                        sessionToken,
                        conversationId: selectedId,
                        days: Number(e.target.value),
                      })
                        .then((r) =>
                          showToast(
                            r.days === 0
                              ? "Pesan sementara dimatikan."
                              : `Pesan baru otomatis terhapus dalam ${r.days} hari.`,
                            "info"
                          )
                        )
                        .catch((err) => showToast(err.message, "error"))
                    }
                    className="rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-[11px] text-amber-300"
                    title="Pesan Sementara"
                  >
                    <option value={0}>Pesan: Permanen</option>
                    <option value={1}>Hapus: 1 Hari</option>
                    <option value={3}>Hapus: 3 Hari</option>
                    <option value={7}>Hapus: 7 Hari</option>
                    <option value={30}>Hapus: 30 Hari</option>
                    <option value={60}>Hapus: 60 Hari</option>
                  </select>
                  {activeConv?.peer && (
                    <Link
                      href={`/profile/${activeConv.peer.username}`}
                      className="text-xs text-cyan-400 hover:underline"
                    >
                      Profil
                    </Link>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
                {(messages ?? []).map((m) => {
                  const isMine = m.senderId === viewer._id;
                  return (
                    <div
                      key={m._id}
                      className={`max-w-[78%] rounded-2xl px-4 py-2 text-sm ${
                        isMine
                          ? "ml-auto bg-cyan-500/20 border border-cyan-500/40"
                          : "mr-auto bg-slate-900 border border-slate-700"
                      }`}
                    >
                      {m.body}
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>

              <form onSubmit={handleSend} className="pt-3 mt-3 border-t border-slate-800 flex gap-2">
                <input
                  type="text"
                  placeholder="Tulis pesan..."
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-4 py-2.5 text-sm focus:border-cyan-400 focus:outline-none"
                />
                <button className="rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold px-5 py-2.5 text-sm">
                  Kirim
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </main>
  );
}

export default function MessagesPage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-slate-400">Memuat pesan...</div>}>
      <MessagesInner />
    </Suspense>
  );
}
