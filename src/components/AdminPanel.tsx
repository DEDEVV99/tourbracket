"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Id } from "../../convex/_generated/dataModel";
import { useAuth } from "./ConvexClientProvider";
import { useToast } from "./ToastProvider";

export function AdminPanel() {
  const { sessionToken, viewer } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState<"orders" | "tickets" | "users" | "donations" | "promos" | "logs">("orders");
  const [promoCode, setPromoCode] = useState("");
  const [promoType, setPromoType] = useState<"percent" | "fixed">("percent");
  const [promoValue, setPromoValue] = useState(10);
  const [promoMinQty, setPromoMinQty] = useState<string>("");
  const [promoMaxUses, setPromoMaxUses] = useState<string>("");
  const [promoExpiry, setPromoExpiry] = useState<string>("");
  const [directUser, setDirectUser] = useState("");
  const [directQty, setDirectQty] = useState(1);

  // Double-click confirm state untuk approve order & direct issue
  const [armedOrderId, setArmedOrderId] = useState<Id<"tokenOrders"> | null>(null);
  const [armedDirect, setArmedDirect] = useState(false);

  useEffect(() => {
    if (!armedOrderId) return;
    const t = setTimeout(() => setArmedOrderId(null), 5000);
    return () => clearTimeout(t);
  }, [armedOrderId]);

  useEffect(() => {
    if (!armedDirect) return;
    const t = setTimeout(() => setArmedDirect(false), 5000);
    return () => clearTimeout(t);
  }, [armedDirect]);

  const orders = useQuery(
    api.tokens.listOrdersForAdmin,
    sessionToken ? { sessionToken } : "skip"
  );
  const users = useQuery(
    api.users.listAllForAdmin,
    sessionToken ? { sessionToken } : "skip"
  );
  const tickets = useQuery(
    api.tickets.listMyTickets,
    sessionToken ? { sessionToken } : "skip"
  );
  const donations = useQuery(
    api.donations.listAllForAdmin,
    sessionToken && viewer?.role === "admin" ? { sessionToken } : "skip"
  );
  const promos = useQuery(
    api.tokens.listPromoCodesForAdmin,
    sessionToken && viewer?.role === "admin" ? { sessionToken } : "skip"
  );
  const logs = useQuery(
    api.users.listAuditLogs,
    sessionToken && viewer?.role === "admin" ? { sessionToken } : "skip"
  );

  const approveOrder = useMutation(api.tokens.approveOrderAndIssueTokens);
  const rejectOrder = useMutation(api.tokens.rejectOrder);
  const issueDirect = useMutation(api.tokens.issueDirectTokens);
  const setRole = useMutation(api.users.setUserRole);
  const toggleBan = useMutation(api.users.toggleBan);
  const verifyDonation = useMutation(api.donations.verifyDonation);
  const createPromo = useMutation(api.tokens.createPromoCode);
  const togglePromo = useMutation(api.tokens.togglePromoCode);
  const deletePromo = useMutation(api.tokens.deletePromoCode);

  const isAdmin = viewer?.role === "admin";

  if (!sessionToken || !viewer || (viewer.role !== "admin" && viewer.role !== "staff")) {
    return (
      <div className="glass-panel rounded-2xl p-6 text-sm text-rose-300">
        Akses khusus Staff &amp; Admin.
      </div>
    );
  }

  async function handleDirectIssue(e: React.FormEvent) {
    e.preventDefault();
    if (!directUser.trim()) {
      showToast("Masukkan username penerima terlebih dahulu.", "warning");
      return;
    }
    if (!armedDirect) {
      setArmedDirect(true);
      showToast("Klik sekali lagi dalam 5 detik untuk mengirim token.", "warning");
      return;
    }
    try {
      const res = await issueDirect({
        sessionToken: sessionToken!,
        username: directUser,
        quantity: directQty,
      });
      showToast(`Berhasil mengirim ${res.codes.length} token ke @${res.username}`, "success");
      setDirectUser("");
      setArmedDirect(false);
    } catch (err: any) {
      showToast(err.message ?? "Gagal menerbitkan token.", "error");
    }
  }

  async function handleApproveOrderClick(orderId: Id<"tokenOrders">) {
    if (armedOrderId !== orderId) {
      setArmedOrderId(orderId);
      showToast("Klik sekali lagi dalam 5 detik untuk konfirmasi kirim token.", "warning");
      return;
    }
    try {
      const res = await approveOrder({ sessionToken: sessionToken!, orderId });
      showToast(`${res.generatedCodes.length} token acak berhasil diterbitkan!`, "success");
      setArmedOrderId(null);
    } catch (err: any) {
      showToast(err.message ?? "Gagal menyetujui order.", "error");
    }
  }

  async function handleCreatePromo(e: React.FormEvent) {
    e.preventDefault();
    if (!promoCode.trim()) {
      showToast("Masukkan kode promo terlebih dahulu.", "warning");
      return;
    }
    try {
      const expiresAt = promoExpiry
        ? new Date(promoExpiry + "T23:59:59").getTime()
        : undefined;
      const res = await createPromo({
        sessionToken: sessionToken!,
        code: promoCode,
        discountType: promoType,
        discountValue: Number(promoValue),
        minQty: promoMinQty ? Number(promoMinQty) : undefined,
        maxUses: promoMaxUses ? Number(promoMaxUses) : undefined,
        expiresAt,
      });
      showToast(`Kode promo ${res.code} berhasil dibuat!`, "success");
      setPromoCode("");
      setPromoMinQty("");
      setPromoMaxUses("");
      setPromoExpiry("");
    } catch (err: any) {
      showToast(err.message ?? "Gagal membuat kode promo.", "error");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {[
          { key: "orders", label: "Antrean Token" },
          { key: "tickets", label: "Semua Ticket" },
          { key: "users", label: "Kelola Pengguna" },
          ...(isAdmin
            ? [
                { key: "donations", label: "Donasi QRIS" },
                { key: "promos", label: "Kode Promo" },
                { key: "logs", label: "Audit Log" },
              ]
            : []),
        ].map((item) => (
          <button
            key={item.key}
            onClick={() => setTab(item.key as any)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
              tab === item.key
                ? "bg-cyan-500 text-slate-950"
                : "glass-panel text-slate-300 hover:text-white"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "orders" && (
        <div className="space-y-5">
          {isAdmin && (
            <form
              onSubmit={handleDirectIssue}
              className="glass-panel rounded-2xl p-5 flex flex-wrap gap-3 items-end"
            >
              <div className="flex-1 min-w-[180px]">
                <label className="text-xs text-slate-400">Kirim Token Manual ke Username</label>
                <input
                  type="text"
                  placeholder="username_user"
                  value={directUser}
                  onChange={(e) => setDirectUser(e.target.value)}
                  className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm"
                />
              </div>
              <div className="w-28">
                <label className="text-xs text-slate-400">Jumlah</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={directQty}
                  onChange={(e) => setDirectQty(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm"
                />
              </div>
              <button
                className={`rounded-lg font-bold px-4 py-2 text-sm transition ${
                  armedDirect
                    ? "bg-rose-500 hover:bg-rose-400 text-white animate-pulse"
                    : "bg-amber-400 hover:bg-amber-300 text-slate-950"
                }`}
              >
                {armedDirect ? "Yakin? Klik Lagi!" : "Terbitkan Token"}
              </button>
            </form>
          )}

          <div className="glass-panel rounded-2xl p-6 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2 pr-4">Kode</th>
                  <th className="py-2 pr-4">Pembeli</th>
                  <th className="py-2 pr-4">Jumlah</th>
                  <th className="py-2 pr-4">Total</th>
                  <th className="py-2 pr-4">Bukti</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {(orders ?? []).map((o) => (
                  <tr key={o._id}>
                    <td className="py-3 pr-4 font-mono text-cyan-300">{o.orderCode}</td>
                    <td className="py-3 pr-4">@{o.buyerUsername}</td>
                    <td className="py-3 pr-4">
                      {o.quantity} ({o.orderType})
                    </td>
                    <td className="py-3 pr-4">Rp {o.finalTotal.toLocaleString("id-ID")}</td>
                    <td className="py-3 pr-4">
                      {o.proofUrl ? (
                        <a
                          href={o.proofUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-emerald-300 underline"
                        >
                          Lihat Bukti
                        </a>
                      ) : (
                        <span className="text-xs text-slate-500">Belum ada</span>
                      )}
                    </td>
                    <td className="py-3 pr-4 uppercase text-xs font-semibold">{o.status}</td>
                    <td className="py-3 flex flex-wrap gap-2">
                      {o.ticketCode && (
                        <Link
                          href={`/tickets/${o.ticketCode}`}
                          className="rounded bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-xs"
                        >
                          Chat
                        </Link>
                      )}
                      {isAdmin && o.status === "pending" && (
                        <>
                          <button
                            onClick={() => handleApproveOrderClick(o._id)}
                            className={`rounded px-2.5 py-1 text-xs font-semibold transition ${
                              armedOrderId === o._id
                                ? "bg-amber-400 text-slate-950 animate-pulse"
                                : "bg-emerald-500/20 text-emerald-300"
                            }`}
                          >
                            {armedOrderId === o._id
                              ? "Yakin? Klik Lagi!"
                              : "Approve & Kirim"}
                          </button>
                          <button
                            onClick={() =>
                              rejectOrder({ sessionToken, orderId: o._id }).then(() =>
                                showToast(`Order ${o.orderCode} ditolak.`, "info")
                              )
                            }
                            className="rounded bg-rose-500/20 text-rose-300 px-2.5 py-1 text-xs"
                          >
                            Tolak
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "tickets" && (
        <div className="glass-panel rounded-2xl p-6 space-y-3">
          {(tickets ?? []).map((t) => (
            <Link
              key={t._id}
              href={`/tickets/${t.ticketCode}`}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-900/70 hover:bg-slate-900 border border-slate-800 p-4 transition"
            >
              <div>
                <p className="text-xs font-mono text-cyan-400">
                  #{t.ticketCode} • {t.category} • @{t.ownerUsername}
                </p>
                <p className="font-semibold">{t.subject}</p>
              </div>
              <span className="rounded-full bg-slate-800 px-3 py-1 text-xs uppercase font-bold text-slate-300">
                {t.status}
              </span>
            </Link>
          ))}
        </div>
      )}

      {tab === "users" && (
        <div className="glass-panel rounded-2xl p-6 space-y-2.5">
          {(users ?? []).map((u) => (
            <div
              key={u._id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-900/70 px-4 py-3 text-sm"
            >
              <div>
                <p className="font-semibold">
                  {u.displayName} <span className="text-cyan-400">@{u.username}</span>
                  {u.isBanned && (
                    <span className="ml-2 text-xs text-rose-400 font-bold">[BANNED]</span>
                  )}
                </p>
                <p className="text-xs text-slate-400">{u.email}</p>
              </div>
              <div className="flex items-center gap-2">
                {isAdmin ? (
                  <>
                    <select
                      value={u.role}
                      onChange={(e) =>
                        setRole({
                          sessionToken,
                          userId: u._id,
                          role: e.target.value as any,
                        }).then(() =>
                          showToast(`Role @${u.username} diubah.`, "success")
                        )
                      }
                      className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1 text-xs"
                    >
                      <option value="user">user</option>
                      <option value="staff">staff</option>
                      <option value="admin">admin</option>
                    </select>
                    <button
                      onClick={() =>
                        toggleBan({ sessionToken, userId: u._id })
                          .then(() => showToast("Status akun diperbarui.", "info"))
                          .catch((err) => showToast(err.message, "error"))
                      }
                      className="rounded-lg bg-rose-500/15 text-rose-300 px-2.5 py-1 text-xs"
                    >
                      {u.isBanned ? "Unban" : "Ban"}
                    </button>
                  </>
                ) : (
                  <span className="rounded bg-slate-800 px-2.5 py-1 text-xs uppercase">
                    {u.role}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "donations" && isAdmin && (
        <div className="glass-panel rounded-2xl p-6 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-2">Nama</th>
                <th className="py-2">Nominal</th>
                <th className="py-2">Status</th>
                <th className="py-2">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {(donations ?? []).map((d) => (
                <tr key={d._id}>
                  <td className="py-2.5">{d.donorName}</td>
                  <td className="py-2.5">Rp {d.amount.toLocaleString("id-ID")}</td>
                  <td className="py-2.5 capitalize">{d.status}</td>
                  <td className="py-2.5 flex gap-2">
                    {d.status === "pending" && (
                      <>
                        <button
                          onClick={() =>
                            verifyDonation({
                              sessionToken,
                              donationId: d._id,
                              decision: "verified",
                            }).then(() => showToast("Donasi diverifikasi.", "success"))
                          }
                          className="rounded bg-emerald-500/20 text-emerald-300 px-2 py-1 text-xs"
                        >
                          Verifikasi
                        </button>
                        <button
                          onClick={() =>
                            verifyDonation({
                              sessionToken,
                              donationId: d._id,
                              decision: "rejected",
                            }).then(() => showToast("Donasi ditolak.", "info"))
                          }
                          className="rounded bg-rose-500/20 text-rose-300 px-2 py-1 text-xs"
                        >
                          Tolak
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

            {tab === "promos" && isAdmin && (
        <div className="space-y-5">
          <form onSubmit={handleCreatePromo} className="glass-panel rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-amber-300">
              Buat Kode Promo / Voucher Baru
            </h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Kode Promo</label>
                <input
                  type="text"
                  placeholder="mis. HEMAT20"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm font-mono uppercase focus:border-amber-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Tipe Diskon</label>
                <select
                  value={promoType}
                  onChange={(e) => setPromoType(e.target.value as "percent" | "fixed")}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm focus:border-amber-400 focus:outline-none"
                >
                  <option value="percent">Persentase (%)</option>
                  <option value="fixed">Nominal Tetap (Rp)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Nilai Diskon {promoType === "percent" ? "(%)" : "(Rp)"}
                </label>
                <input
                  type="number"
                  min={1}
                  max={promoType === "percent" ? 90 : 1000000}
                  value={promoValue}
                  onChange={(e) => setPromoValue(Number(e.target.value))}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm font-mono focus:border-amber-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Minimal Token (Opsional)</label>
                <input
                  type="number"
                  min={1}
                  placeholder="Kosong = bebas"
                  value={promoMinQty}
                  onChange={(e) => setPromoMinQty(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm font-mono focus:border-amber-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Kuota Pakai (Opsional)</label>
                <input
                  type="number"
                  min={1}
                  placeholder="Kosong = tak terbatas"
                  value={promoMaxUses}
                  onChange={(e) => setPromoMaxUses(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm font-mono focus:border-amber-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Berakhir Tanggal (Opsional)</label>
                <input
                  type="date"
                  value={promoExpiry}
                  onChange={(e) => setPromoExpiry(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm focus:border-amber-400 focus:outline-none"
                />
              </div>
            </div>
            <button
              type="submit"
              className="rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold px-5 py-2 text-xs"
            >
              + Simpan Kode Promo
            </button>
          </form>

          <div className="space-y-2.5">
            {!promos ? (
              <p className="text-sm text-slate-400">Memuat daftar kode promo...</p>
            ) : promos.length === 0 ? (
              <p className="text-sm text-slate-400">Belum ada kode promo yang dibuat.</p>
            ) : (
              promos.map((p) => (
                <div
                  key={p._id}
                  className="glass-panel rounded-xl p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-extrabold text-amber-300 text-sm">
                        {p.code}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          p.isActive
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {p.isActive ? "Aktif" : "Nonaktif"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">
                      Potongan:{" "}
                      <strong>
                        {p.discountType === "percent"
                          ? `${p.discountValue}%`
                          : `Rp ${p.discountValue.toLocaleString("id-ID")}`}
                      </strong>
                      {p.minQty ? ` • Min ${p.minQty} token` : ""}
                      {" • "}Terpakai: {p.usedCount}
                      {p.maxUses ? `/${p.maxUses}` : ""}
                      {p.expiresAt
                        ? ` • Exp: ${new Date(p.expiresAt).toLocaleDateString("id-ID")}`
                        : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() =>
                        togglePromo({ sessionToken: sessionToken!, promoId: p._id })
                          .then((res) =>
                            showToast(
                              `Kode ${p.code} ${res.isActive ? "diaktifkan" : "dinonaktifkan"}.`,
                              "info"
                            )
                          )
                          .catch((err) => showToast(err.message, "error"))
                      }
                      className="rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold"
                    >
                      {p.isActive ? "Nonaktifkan" : "Aktifkan"}
                    </button>
                    <button
                      onClick={() =>
                        deletePromo({ sessionToken: sessionToken!, promoId: p._id })
                          .then(() => showToast(`Kode ${p.code} dihapus.`, "info"))
                          .catch((err) => showToast(err.message, "error"))
                      }
                      className="rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 px-3 py-1.5 text-xs font-semibold"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === "logs" && isAdmin && (
        <div className="glass-panel rounded-2xl p-6 space-y-2 max-h-[500px] overflow-y-auto">
          {(logs ?? []).map((l) => (
            <div key={l._id} className="rounded-lg bg-slate-900/70 px-3 py-2 text-xs">
              <span className="font-mono text-amber-300">[{l.action}]</span>{" "}
              <span className="text-cyan-300">@{l.actorUsername}</span> — {l.detail}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
