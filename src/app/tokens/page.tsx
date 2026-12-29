"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { useAuth } from "@/components/ConvexClientProvider";
import { useToast } from "@/components/ToastProvider";

const PACKAGES = [1, 3, 5, 10, 25, 50, 80, 100];
const BASE_PRICE = 12000;

export default function TokensPage() {
  const router = useRouter();
  const { sessionToken, viewer } = useAuth();
  const { showToast } = useToast();
  const wallet = useQuery(
    api.tokens.getMyWallet,
    sessionToken ? { sessionToken } : "skip"
  );
  const createOrder = useMutation(api.tokens.createOrder);
  const generateUploadUrl = useMutation(api.files.generateUploadUrl);

  const [orderType, setOrderType] = useState<"package" | "manual">("package");
  const [manualQty, setManualQty] = useState(1);
  const [selectedPkg, setSelectedPkg] = useState(5);
  const [note, setNote] = useState("");
  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);

  const qty = orderType === "package" ? selectedPkg : Math.max(1, Math.floor(manualQty));
  const subtotal = qty * BASE_PRICE;
  const discount = orderType === "package" ? Math.round(subtotal * 0.05) : 0;
  const totalAfterPkg = subtotal - discount;

  const promoCheck = useQuery(
    api.tokens.validatePromoCode,
    appliedPromo
      ? { code: appliedPromo, quantity: qty, orderType }
      : "skip"
  );

  const promoDiscount = promoCheck?.valid ? promoCheck.promoDiscount ?? 0 : 0;
  const finalTotal = Math.max(0, totalAfterPkg - promoDiscount);

  function handleApplyPromo() {
    const clean = promoInput.trim().toUpperCase();
    if (!clean) {
      setAppliedPromo("");
      return;
    }
    setAppliedPromo(clean);
  }

  async function handleOrder() {
    if (!sessionToken) {
      showToast("Silakan login terlebih dahulu untuk memesan token.", "warning");
      router.push("/login");
      return;
    }
    if (appliedPromo && promoCheck && !promoCheck.valid) {
      showToast(promoCheck.message ?? "Kode promo tidak valid.", "error");
      return;
    }

    setLoading(true);
    try {
      let proofStorageId: any = undefined;
      if (proofFile) {
        if (!["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(proofFile.type.toLowerCase())) {
          throw new Error("Format file bukti harus JPG, PNG, atau WebP.");
        }
        if (proofFile.size > 3 * 1024 * 1024) {
          throw new Error("Ukuran file bukti maksimal 3 MB.");
        }
        const uploadUrl = await generateUploadUrl({
          sessionToken,
          fileType: proofFile.type,
          fileSize: proofFile.size,
        });
        const resp = await fetch(uploadUrl, {
          method: "POST",
          headers: { "Content-Type": proofFile.type || "image/jpeg" },
          body: proofFile,
        });
        if (!resp.ok) throw new Error("Gagal mengunggah bukti pembayaran.");
        const json = await resp.json();
        proofStorageId = json.storageId;
      }

      const res = await createOrder({
        sessionToken,
        orderType,
        quantity: qty,
        note: note || undefined,
        promoCode: promoCheck?.valid ? promoCheck.code : undefined,
        proofStorageId,
      });
      showToast(`Pesanan ${res.orderCode} dibuat! Mengarahkan ke room ticket.`, "success");
      setPromoInput("");
      setAppliedPromo("");
      router.push(`/tickets/${res.ticketCode}`);
    } catch (err: any) {
      showToast(err.message ?? "Gagal membuat pesanan token.", "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 space-y-10">
      <header className="space-y-2">
        <span className="text-xs font-semibold uppercase tracking-widest text-amber-300">
          Token Bracket 16 / 32 / 64 / 128+
        </span>
        <h1 className="text-3xl font-extrabold">Pesan &amp; Dompet Token</h1>
        <p className="text-sm text-slate-400">
          Harga normal Rp 12.000/token. Pilihan paket otomatis mendapat potongan 5%. Unggah bukti pembayaran QRIS agar Admin dapat memvalidasi dengan cepat.
        </p>
      </header>

      <div className="grid lg:grid-cols-[1.2fr_0.8fr] gap-6">
        <section className="glass-panel rounded-2xl p-6 space-y-6">
          <div className="flex gap-2">
            <button
              onClick={() => setOrderType("package")}
              className={`flex-1 rounded-xl py-2.5 text-sm font-bold transition ${
                orderType === "package"
                  ? "bg-amber-400 text-slate-950"
                  : "bg-slate-900 text-slate-300"
              }`}
            >
              Paket Hemat (Diskon 5%)
            </button>
            <button
              onClick={() => setOrderType("manual")}
              className={`flex-1 rounded-xl py-2.5 text-sm font-bold transition ${
                orderType === "manual"
                  ? "bg-cyan-500 text-slate-950"
                  : "bg-slate-900 text-slate-300"
              }`}
            >
              Pesan Manual
            </button>
          </div>

          {orderType === "package" ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {PACKAGES.map((p) => {
                const sub = p * BASE_PRICE;
                const tot = sub - Math.round(sub * 0.05);
                return (
                  <button
                    key={p}
                    onClick={() => setSelectedPkg(p)}
                    className={`rounded-xl border p-3 text-left transition ${
                      selectedPkg === p
                        ? "border-amber-400 bg-amber-400/15"
                        : "border-slate-800 bg-slate-900/70 hover:border-slate-600"
                    }`}
                  >
                    <p className="text-lg font-extrabold">{p} Token</p>
                    <p className="text-[11px] line-through text-slate-500">
                      Rp {sub.toLocaleString("id-ID")}
                    </p>
                    <p className="text-xs font-bold text-emerald-300">
                      Rp {tot.toLocaleString("id-ID")}
                    </p>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-2">
              <label className="text-xs uppercase tracking-wider text-slate-400">
                Masukkan Jumlah Token (Kelipatan Rp 12.000)
              </label>
              <input
                type="number"
                min={1}
                max={500}
                value={manualQty}
                onChange={(e) => setManualQty(Number(e.target.value))}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-4 py-3 text-lg font-mono focus:border-cyan-400 focus:outline-none"
              />
            </div>
          )}

          {/* Input Kode Promo */}
          <div className="space-y-2">
            <label className="text-xs text-slate-400 font-semibold">
              Kode Promo / Voucher (Opsional)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Contoh: HEMAT20"
                value={promoInput}
                onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-4 py-2 text-sm font-mono uppercase focus:border-amber-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleApplyPromo}
                className="rounded-xl bg-amber-400/20 border border-amber-400/40 text-amber-300 hover:bg-amber-400/30 px-4 py-2 text-xs font-bold"
              >
                Terapkan
              </button>
              {appliedPromo && (
                <button
                  type="button"
                  onClick={() => {
                    setPromoInput("");
                    setAppliedPromo("");
                  }}
                  className="rounded-xl bg-slate-900 border border-slate-700 text-slate-400 hover:text-rose-300 px-3 py-2 text-xs"
                >
                  Hapus
                </button>
              )}
            </div>
            {appliedPromo && promoCheck && (
              <p
                className={`text-xs font-semibold ${
                  promoCheck.valid ? "text-emerald-300" : "text-rose-400"
                }`}
              >
                {promoCheck.valid ? "✓ " : "✕ "}
                {promoCheck.message}
              </p>
            )}
          </div>

          <input
            type="text"
            placeholder="Catatan untuk Admin / nama pengirim QRIS"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full rounded-xl bg-slate-900 border border-slate-700 px-4 py-2.5 text-sm"
          />

          <div className="space-y-1.5">
            <label className="text-xs text-slate-400 font-semibold">
              Unggah Bukti Pembayaran (Gambar Screenshot QRIS / Transfer)
            </label>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-slate-300"
            />
          </div>

          <div className="rounded-xl bg-slate-950/90 border border-slate-800 p-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-400">Jumlah Token</span>
              <span className="font-bold">{qty} Token</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Subtotal (× Rp 12.000)</span>
              <span>Rp {subtotal.toLocaleString("id-ID")}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Potongan Paket (5%)</span>
              <span className="text-emerald-300">
                -Rp {discount.toLocaleString("id-ID")}
              </span>
            </div>
            {promoDiscount > 0 && promoCheck?.valid && (
              <div className="flex justify-between">
                <span className="text-amber-300">
                  Kode Promo ({promoCheck.code})
                </span>
                <span className="text-amber-300 font-semibold">
                  -Rp {promoDiscount.toLocaleString("id-ID")}
                </span>
              </div>
            )}
            <div className="border-t border-slate-800 pt-2 flex justify-between text-base font-extrabold">
              <span>Total Bayar</span>
              <span className="text-amber-300">Rp {finalTotal.toLocaleString("id-ID")}</span>
            </div>
          </div>

          <button
            onClick={handleOrder}
            disabled={loading}
            className="w-full btn-shimmer rounded-xl py-3 text-sm font-bold text-slate-950 disabled:opacity-60"
          >
            {loading
              ? "Mengirim Pesanan & Bukti..."
              : viewer
                ? "Buat Pesanan & Buka Ticket Konfirmasi"
                : "Login untuk Memesan Token"}
          </button>
        </section>

        <aside className="glass-panel rounded-2xl p-6 space-y-4 text-center flex flex-col items-center justify-center">
          <p className="text-xs uppercase tracking-widest text-cyan-400 font-semibold">
            Pembayaran Manual via QRIS
          </p>
          <div className="rounded-2xl bg-white p-3">
            <img
              src="/qris-dana.jpeg"
              alt="QRIS Pembayaran Token"
              className="w-56 h-56 object-contain rounded-lg"
            />
          </div>
          <p className="text-xs text-slate-400 max-w-xs">
            Transfer sebesar <strong className="text-amber-300">Rp {finalTotal.toLocaleString("id-ID")}</strong> lalu unggah screenshot buktinya di formulir sebelah.
          </p>
        </aside>
      </div>

      {viewer && (
        <section className="glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">Dompet Token Saya</h2>
            <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-xs font-bold text-emerald-300">
              {wallet?.activeCount ?? 0} Aktif
            </span>
          </div>

          {!wallet || wallet.tokens.length === 0 ? (
            <p className="text-sm text-slate-400">
              Belum ada token di dompet Anda.
            </p>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {wallet.tokens.map((t) => (
                <div
                  key={t._id}
                  className={`rounded-xl border p-4 flex items-center justify-between ${
                    t.status === "active"
                      ? "bg-slate-900/90 border-emerald-500/40"
                      : "bg-slate-950/60 border-slate-800 opacity-60"
                  }`}
                >
                  <div>
                    <p className="font-mono font-bold text-sm">{t.code}</p>
                    <p className="text-[11px] uppercase text-slate-400 mt-0.5">{t.status}</p>
                  </div>
                  {t.status === "active" && (
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(t.code);
                        showToast(`Token ${t.code} disalin!`, "success");
                      }}
                      className="rounded-lg bg-cyan-500/20 text-cyan-300 px-3 py-1.5 text-xs font-semibold hover:bg-cyan-500/30"
                    >
                      Salin
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </main>
  );
}
