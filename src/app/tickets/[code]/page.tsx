"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { useAuth } from "@/components/ConvexClientProvider";
import { useToast } from "@/components/ToastProvider";

export default function TicketRoomPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const { sessionToken } = useAuth();
  const { showToast } = useToast();
  const data = useQuery(api.tickets.getTicketRoom, {
    ticketCode: code,
    sessionToken: sessionToken ?? undefined,
  });

  const sendMessage = useMutation(api.tickets.sendMessage);
  const updateStatus = useMutation(api.tickets.updateTicketStatus);
  const setTicketDisappearing = useMutation(api.tickets.setTicketDisappearingDays);
  const approveOrder = useMutation(api.tokens.approveOrderAndIssueTokens);
  const resetPassword = useMutation(api.users.adminResetPasswordViaTicket);
  const generateUploadUrl = useMutation(api.files.generateUploadUrl);

  const [body, setBody] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [armedApprove, setArmedApprove] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [data?.messages.length]);

  useEffect(() => {
    if (!armedApprove) return;
    const t = setTimeout(() => setArmedApprove(false), 5000);
    return () => clearTimeout(t);
  }, [armedApprove]);

  if (data === undefined) {
    return <div className="p-10 text-center text-slate-400">Memuat room chat ticket...</div>;
  }
  if (data === null) {
    return (
      <div className="p-10 text-center space-y-3">
        <p className="text-lg font-bold">Ticket #{code.toUpperCase()} tidak ditemukan.</p>
        <Link href="/tickets" className="text-cyan-400 underline text-sm">
          Kembali ke daftar ticket
        </Link>
      </div>
    );
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim() && !proofFile) {
      showToast("Tulis pesan atau lampirkan bukti pembayaran.", "warning");
      return;
    }
    setSending(true);
    try {
      let attachmentStorageId: any = undefined;
      if (proofFile) {
        if (!["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(proofFile.type.toLowerCase())) {
          throw new Error("Format lampiran harus JPG, PNG, atau WebP.");
        }
        if (proofFile.size > 3 * 1024 * 1024) {
          throw new Error("Ukuran lampiran maksimal 3 MB.");
        }
        const uploadUrl = await generateUploadUrl({
          sessionToken: sessionToken ?? undefined,
          fileType: proofFile.type,
          fileSize: proofFile.size,
        });
        const resp = await fetch(uploadUrl, {
          method: "POST",
          headers: { "Content-Type": proofFile.type || "image/jpeg" },
          body: proofFile,
        });
        if (!resp.ok) throw new Error("Gagal mengunggah gambar.");
        const json = await resp.json();
        attachmentStorageId = json.storageId;
      }

      await sendMessage({
        ticketCode: code,
        sessionToken: sessionToken ?? undefined,
        body,
        attachmentStorageId,
        isPaymentProof: Boolean(proofFile),
      });
      setBody("");
      setProofFile(null);
      if (attachmentStorageId) {
        showToast("Bukti pembayaran terkirim ke room chat!", "success");
      }
    } catch (err: any) {
      showToast(err.message ?? "Gagal mengirim pesan.", "error");
    } finally {
      setSending(false);
    }
  }

  async function handleApproveOrder() {
    if (!sessionToken || !data?.order) return;
    if (!armedApprove) {
      setArmedApprove(true);
      showToast("Klik sekali lagi dalam 5 detik untuk konfirmasi kirim token.", "warning");
      return;
    }
    try {
      const res = await approveOrder({
        sessionToken,
        orderId: data.order._id,
      });
      showToast(`${res.generatedCodes.length} token acak berhasil diterbitkan!`, "success");
      setArmedApprove(false);
    } catch (err: any) {
      showToast(err.message ?? "Gagal menyetujui order.", "error");
    }
  }

  async function handleResetPassword() {
    if (!sessionToken || !data?.owner || !data.ticket) return;
    try {
      await resetPassword({
        sessionToken,
        ticketId: data.ticket._id,
        targetUserId: data.owner._id,
      });
      showToast("Kata sandi sementara telah dikirim ke room chat!", "success");
    } catch (err: any) {
      showToast(err.message ?? "Gagal mereset kata sandi.", "error");
    }
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 space-y-5">
      <header className="glass-panel rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/tickets" className="text-xs text-cyan-400 hover:underline">
            ← Semua Ticket
          </Link>
          <h1 className="text-xl font-extrabold mt-1">{data.ticket.subject}</h1>
          <p className="text-xs text-slate-400 font-mono">
            #{data.ticket.ticketCode} • {data.ticket.category} • status: {data.ticket.status}
            {data.canManage && (data.owner?.phoneNumber || data.ticket.guestPhone) && (
              <span className="ml-2 text-emerald-300 font-bold">
                • WA: {data.owner?.phoneNumber || data.ticket.guestPhone}
              </span>
            )}
          </p>
        </div>

        {data.canManage && sessionToken && (
          <div className="flex flex-wrap gap-2">
            {data.isAdmin && data.order && data.order.status === "pending" && (
              <button
                onClick={handleApproveOrder}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  armedApprove
                    ? "bg-rose-500 text-white animate-pulse"
                    : "bg-emerald-500 hover:bg-emerald-400 text-slate-950"
                }`}
              >
                {armedApprove
                  ? "Yakin? Klik Lagi untuk Kirim!"
                  : `Approve & Kirim ${data.order.quantity} Token`}
              </button>
            )}
            {data.ticket.category === "reset_password" && data.owner && (
              <button
                onClick={handleResetPassword}
                className="rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 px-3 py-1.5 text-xs font-bold"
              >
                Kirim Sandi Sementara
              </button>
            )}
            <select
              value={data.ticket.status}
              onChange={(e) =>
                updateStatus({
                  sessionToken,
                  ticketId: data.ticket._id,
                  status: e.target.value as any,
                }).then(() => showToast("Status ticket diperbarui.", "info"))
              }
              className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs"
            >
              <option value="open">open</option>
              <option value="in_progress">in_progress</option>
              <option value="resolved">resolved</option>
              <option value="closed">closed</option>
            </select>
            <select
              value={data.ticket.disappearingDays ?? 0}
              onChange={(e) =>
                setTicketDisappearing({
                  ticketCode: code,
                  sessionToken,
                  days: Number(e.target.value),
                }).then((r) =>
                  showToast(
                    r.days === 0
                      ? "Pesan sementara ticket dimatikan."
                      : `Pesan baru di ticket akan terhapus dalam ${r.days} hari.`,
                    "info"
                  )
                )
              }
              className="rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-amber-300"
            >
              <option value={0}>Permanen</option>
              <option value={1}>1 Hari</option>
              <option value={3}>3 Hari</option>
              <option value={7}>7 Hari</option>
              <option value={30}>30 Hari</option>
              <option value={60}>60 Hari</option>
            </select>
          </div>
        )}
      </header>

      <div className="glass-panel rounded-2xl p-5 flex flex-col h-[540px]">
        <div className="flex-1 overflow-y-auto space-y-3 pr-1">
          {data.messages.map((m) => {
            const isStaff = m.senderRole === "admin" || m.senderRole === "staff";
            if (m.senderRole === "system") {
              return (
                <div key={m._id} className="text-center text-[11px] text-slate-400 py-1">
                  — {m.body} —
                </div>
              );
            }
            return (
              <div
                key={m._id}
                className={`flex flex-col max-w-[82%] ${
                  isStaff ? "ml-auto items-end" : "mr-auto items-start"
                }`}
              >
                <span className="text-[11px] text-slate-400 mb-1">
                  {m.senderName}{" "}
                  <span className="uppercase text-[10px] font-bold text-cyan-400">
                    [{m.senderRole}]
                  </span>
                </span>
                <div
                  className={`rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap space-y-2 ${
                    m.messageType === "token_grant"
                      ? "bg-emerald-500/20 border border-emerald-500/40 text-emerald-100 font-mono"
                      : m.messageType === "password_reset"
                        ? "bg-amber-400/20 border border-amber-400/40 text-amber-100 font-mono"
                        : isStaff
                          ? "bg-cyan-500/20 border border-cyan-500/30 text-slate-100"
                          : "bg-slate-900 border border-slate-700 text-slate-100"
                  }`}
                >
                  <p>{m.body}</p>
                  {m.attachmentUrl && (
                    <a href={m.attachmentUrl} target="_blank" rel="noreferrer" className="block">
                      <img
                        src={m.attachmentUrl}
                        alt="Lampiran bukti pembayaran"
                        className="max-h-56 rounded-xl border border-slate-700 mt-1"
                      />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={handleSend} className="pt-4 mt-3 border-t border-slate-800 space-y-2">
          {proofFile && (
            <div className="flex items-center justify-between rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5 text-xs text-emerald-300">
              <span>Lampiran: {proofFile.name}</span>
              <button type="button" onClick={() => setProofFile(null)}>
                ✕
              </button>
            </div>
          )}
          <div className="flex gap-2">
            <label className="cursor-pointer rounded-xl border border-slate-700 bg-slate-900 hover:border-cyan-400 px-3 py-2.5 text-xs font-semibold flex items-center">
              📎 Bukti
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
              />
            </label>
            <input
              type="text"
              placeholder="Ketik pesan..."
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-4 py-2.5 text-sm focus:border-cyan-400 focus:outline-none"
            />
            <button
              disabled={sending}
              className="rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold px-5 py-2.5 text-sm"
            >
              {sending ? "..." : "Kirim"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
