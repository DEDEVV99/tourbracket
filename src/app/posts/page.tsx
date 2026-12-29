"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Id } from "../../../convex/_generated/dataModel";
import { useAuth } from "@/components/ConvexClientProvider";
import { useToast } from "@/components/ToastProvider";

function PostCommentsBox({ postId }: { postId: Id<"posts"> }) {
  const { sessionToken, viewer } = useAuth();
  const { showToast } = useToast();
  const comments = useQuery(api.posts.listComments, { postId });
  const addComment = useMutation(api.posts.addComment);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!sessionToken) {
      showToast("Login untuk berkomentar.", "warning");
      return;
    }
    if (!body.trim()) return;
    setSending(true);
    try {
      await addComment({ sessionToken, postId, body });
      setBody("");
    } catch (err: any) {
      showToast(err.message ?? "Gagal mengirim komentar.", "error");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="pt-3 border-t border-slate-800/80 space-y-2.5">
      <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
        {(comments ?? []).length === 0 ? (
          <p className="text-[11px] text-slate-500">Belum ada komentar. Jadilah yang pertama bertanya!</p>
        ) : (
          (comments ?? []).map((c) => (
            <div
              key={c._id}
              className="rounded-xl bg-slate-950/80 border border-slate-800 px-3 py-2 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <Link
                  href={`/profile/${c.author?.username ?? "user"}`}
                  className="font-bold text-cyan-300 hover:underline"
                >
                  {c.author?.displayName ?? "User"} (@{c.author?.username ?? "user"})
                </Link>
                <span className="text-[10px] text-slate-500">
                  {new Date(c.createdAt).toLocaleDateString("id-ID")}
                </span>
              </div>
              <p className="text-slate-200 mt-1 whitespace-pre-wrap">{c.body}</p>
            </div>
          ))
        )}
      </div>

      {viewer && (
        <form onSubmit={handleSend} className="flex gap-2">
          <input
            type="text"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Tulis pertanyaan atau komentar..."
            className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs focus:border-cyan-400 focus:outline-none"
          />
          <button
            disabled={sending}
            className="rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold px-3 py-1.5 text-xs disabled:opacity-60"
          >
            Kirim
          </button>
        </form>
      )}
    </div>
  );
}

export default function PostsPage() {
  const { viewer, sessionToken } = useAuth();
  const { showToast } = useToast();

  const [limit, setLimit] = useState(20);
  const posts = useQuery(api.posts.listFeed, {
    sessionToken: sessionToken ?? undefined,
    limit,
  });
  const quota = useQuery(api.posts.getMyPostQuota, {
    sessionToken: sessionToken ?? undefined,
  });
  const myRooms = useQuery(
    api.rooms.listMine,
    sessionToken ? { sessionToken } : "skip"
  );

  const createPost = useMutation(api.posts.createPost);
  const toggleLike = useMutation(api.posts.toggleLike);
  const incrementShare = useMutation(api.posts.incrementShare);
  const deletePost = useMutation(api.posts.deletePost);
  const generateUploadUrl = useMutation(api.files.generateUploadUrl);

  const [caption, setCaption] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [linkedRoomId, setLinkedRoomId] = useState<string>("");
  const [tokenCode, setTokenCode] = useState("");
  const [posting, setPosting] = useState(false);
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (!sessionToken) {
      showToast("Silakan login untuk membuat postingan.", "warning");
      return;
    }
    if (!caption.trim()) {
      showToast("Isi caption postingan terlebih dahulu.", "warning");
      return;
    }
    if (quota?.requiresToken && !tokenCode.trim()) {
      showToast(
        "Kuota 5 postingan gratis habis. Pilih/masukkan 1 Token aktif.",
        "warning"
      );
      return;
    }

    setPosting(true);
    try {
      let imageStorageId: Id<"_storage"> | undefined = undefined;
      if (imageFile) {
        if (!["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(imageFile.type.toLowerCase())) {
          throw new Error("Format gambar harus JPG, PNG, atau WebP.");
        }
        if (imageFile.size > 3 * 1024 * 1024) {
          throw new Error("Ukuran gambar maksimal 3 MB.");
        }
        const uploadUrl = await generateUploadUrl({
          sessionToken,
          fileType: imageFile.type,
          fileSize: imageFile.size,
        });
        const res = await fetch(uploadUrl, {
          method: "POST",
          headers: { "Content-Type": imageFile.type },
          body: imageFile,
        });
        if (!res.ok) throw new Error("Gagal mengunggah gambar.");
        const json = await res.json();
        imageStorageId = json.storageId;
      }

      const result = await createPost({
        sessionToken,
        caption,
        imageStorageId,
        linkedRoomId: linkedRoomId ? (linkedRoomId as Id<"rooms">) : undefined,
        tokenCode: quota?.requiresToken ? tokenCode.trim().toUpperCase() : undefined,
      });

      setCaption("");
      setImageFile(null);
      setLinkedRoomId("");
      setTokenCode("");
      showToast(
        result.usedToken
          ? "Postingan promosi diterbitkan (1 Token digunakan)."
          : "Postingan promosi berhasil diterbitkan!",
        "success"
      );
    } catch (err: any) {
      showToast(err.message ?? "Gagal menerbitkan postingan.", "error");
    } finally {
      setPosting(false);
    }
  }

  async function handleShare(postId: Id<"posts">) {
    try {
      const url = `${window.location.origin}/posts#${postId}`;
      await navigator.clipboard.writeText(url);
      await incrementShare({ postId, sessionToken: sessionToken ?? undefined });
      showToast("Link postingan disalin!", "success");
    } catch {
      showToast("Gagal menyalin link postingan.", "error");
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 space-y-6">
      <header className="space-y-1">
        <span className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
          Komunitas &amp; Promosi
        </span>
        <h1 className="text-3xl font-extrabold">Postingan Turnamen</h1>
        <p className="text-xs text-slate-400">
          Promosikan turnamen Anda, tanya jawab di komentar, like, dan bagikan ke pemain lain.
        </p>
      </header>

      {/* Form Buat Postingan */}
      {viewer ? (
        <form onSubmit={handlePublish} className="glass-panel rounded-2xl p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-slate-200">
              Buat Postingan Promosi (@{viewer.username})
            </span>
            {quota && (
              <span
                className={`rounded-full px-2.5 py-0.5 font-bold ${
                  quota.isAdmin
                    ? "bg-purple-500/20 text-purple-300"
                    : quota.requiresToken
                    ? "bg-amber-500/20 text-amber-300"
                    : "bg-emerald-500/20 text-emerald-300"
                }`}
              >
                {quota.isAdmin
                  ? "Admin: Tanpa Batas"
                  : quota.requiresToken
                  ? `Gratis Habis (${quota.usedCount}/5) • Wajib 1 Token`
                  : `Postingan Gratis: ${quota.usedCount}/${quota.freeLimit}`}
              </span>
            )}
          </div>

          <textarea
            rows={3}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Tulis info turnamen, jadwal, hadiah, atau syarat pendaftaran..."
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-4 py-2.5 text-sm focus:border-cyan-400 focus:outline-none"
          />

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                Sematkan Turnamen (Opsional)
              </label>
              <select
                value={linkedRoomId}
                onChange={(e) => setLinkedRoomId(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs focus:border-cyan-400 focus:outline-none"
              >
                <option value="">-- Tidak menyematkan turnamen --</option>
                {(myRooms ?? []).map((r) => (
                  <option key={r._id} value={r._id}>
                    #{r.code} • {r.title} ({r.bracketSize} slot)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                Poster / Gambar (Opsional, max 3MB)
              </label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs text-slate-300"
              />
            </div>
          </div>

          {quota?.requiresToken && (
            <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-amber-300">
                  Postingan ke-{quota.usedCount + 1} membutuhkan 1 Token ({quota.activeTokens.length} aktif)
                </span>
                <Link href="/tokens" className="text-cyan-300 underline">
                  Beli Token
                </Link>
              </div>
              <input
                type="text"
                value={tokenCode}
                onChange={(e) => setTokenCode(e.target.value.toUpperCase())}
                placeholder="Masukkan kode token (TBRK-XXXX-XXXX)"
                className="w-full rounded-lg bg-slate-950 border border-amber-400/40 px-3 py-2 text-xs font-mono"
              />
              {quota.activeTokens.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {quota.activeTokens.slice(0, 4).map((t) => (
                    <button
                      key={t._id}
                      type="button"
                      onClick={() => setTokenCode(t.code)}
                      className="rounded bg-slate-900 px-2 py-0.5 text-[10px] font-mono text-amber-200 hover:bg-slate-800"
                    >
                      Pakai {t.code}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end">
            <button
              disabled={posting}
              className="btn-shimmer rounded-xl px-5 py-2 text-xs font-bold text-slate-950 disabled:opacity-60"
            >
              {posting ? "Menerbitkan..." : "Posting Sekarang"}
            </button>
          </div>
        </form>
      ) : (
        <div className="glass-panel rounded-2xl p-5 text-center space-y-2">
          <p className="text-sm text-slate-300">
            Login untuk membuat postingan promosi turnamen, like, dan bertanya di komentar.
          </p>
          <Link
            href="/login"
            className="inline-block btn-shimmer rounded-xl px-5 py-2 text-xs font-bold text-slate-950"
          >
            Masuk Sekarang
          </Link>
        </div>
      )}

      {/* Feed Postingan */}
      <section className="space-y-4">
        {!posts ? (
          <p className="text-sm text-slate-400">Memuat postingan...</p>
        ) : posts.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-8">
            Belum ada postingan promosi. Jadilah yang pertama memposting!
          </p>
        ) : (
          posts.map((p) => (
            <article
              key={p._id}
              id={p._id}
              className="glass-panel rounded-2xl p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <Link
                  href={`/profile/${p.author?.username ?? "user"}`}
                  className="flex items-center gap-3 group"
                >
                  <div className="h-10 w-10 rounded-full bg-slate-800 border border-slate-700 overflow-hidden flex items-center justify-center font-bold text-cyan-300">
                    {p.author?.avatarUrl ? (
                      <img
                        src={p.author.avatarUrl}
                        alt={p.author.displayName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      (p.author?.displayName ?? "U").slice(0, 1).toUpperCase()
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-bold group-hover:text-cyan-300 transition">
                      {p.author?.displayName ?? "User"}
                      {p.author?.role && p.author.role !== "user" && (
                        <span className="ml-1.5 rounded bg-cyan-500/20 px-1.5 py-0.5 text-[9px] uppercase text-cyan-300">
                          {p.author.role}
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      @{p.author?.username ?? "user"} •{" "}
                      {new Date(p.createdAt).toLocaleString("id-ID")}
                    </p>
                  </div>
                </Link>

                {p.canDelete && sessionToken && (
                  <button
                    onClick={() =>
                      deletePost({ sessionToken, postId: p._id })
                        .then(() => showToast("Postingan dihapus.", "info"))
                        .catch((err) => showToast(err.message, "error"))
                    }
                    className="text-[11px] text-rose-400 hover:underline"
                  >
                    Hapus
                  </button>
                )}
              </div>

              <p className="text-sm text-slate-100 whitespace-pre-wrap leading-relaxed">
                {p.caption}
              </p>

              {p.imageUrl && (
                <img
                  src={p.imageUrl}
                  alt="Poster postingan"
                  className="w-full max-h-96 object-cover rounded-xl border border-slate-800"
                />
              )}

              {p.linkedRoom && (
                <Link
                  href={`/room/${p.linkedRoom.code}`}
                  className="block rounded-xl bg-slate-950/80 border border-cyan-500/30 hover:border-cyan-400 p-3.5 transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-mono uppercase text-cyan-400">
                        Turnamen Tersemat • #{p.linkedRoom.code}
                      </p>
                      <p className="text-sm font-bold">{p.linkedRoom.title}</p>
                      <p className="text-[11px] text-slate-400">
                        {p.linkedRoom.game} • {p.linkedRoom.bracketSize} Slot •{" "}
                        {p.linkedRoom.status.toUpperCase()}
                      </p>
                    </div>
                    <span className="rounded-lg bg-cyan-500/15 px-3 py-1.5 text-xs font-bold text-cyan-300 shrink-0">
                      Buka Bracket →
                    </span>
                  </div>
                </Link>
              )}

              <div className="flex items-center gap-2 pt-2 border-t border-slate-800/80 text-xs">
                <button
                  onClick={() => {
                    if (!sessionToken) {
                      showToast("Login untuk menyukai postingan.", "warning");
                      return;
                    }
                    toggleLike({ sessionToken, postId: p._id });
                  }}
                  className={`flex-1 rounded-xl py-2 font-semibold transition ${
                    p.isLiked
                      ? "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                      : "bg-slate-900/80 text-slate-300 hover:bg-slate-800"
                  }`}
                >
                  {p.isLiked ? "❤️" : "🤍"} Like ({p.likeCount})
                </button>
                <button
                  onClick={() =>
                    setOpenComments((prev) => ({ ...prev, [p._id]: !prev[p._id] }))
                  }
                  className="flex-1 rounded-xl bg-slate-900/80 hover:bg-slate-800 text-slate-300 py-2 font-semibold transition"
                >
                  💬 Komentar ({p.commentCount})
                </button>
                <button
                  onClick={() => handleShare(p._id)}
                  className="flex-1 rounded-xl bg-slate-900/80 hover:bg-slate-800 text-slate-300 py-2 font-semibold transition"
                >
                  🔗 Share ({p.shareCount})
                </button>
              </div>

              {openComments[p._id] && <PostCommentsBox postId={p._id} />}
            </article>
          ))
        )}

        {(posts?.length ?? 0) >= limit && (
          <div className="text-center">
            <button
              onClick={() => setLimit((n) => n + 20)}
              className="rounded-xl border border-slate-700 bg-slate-900 hover:border-cyan-400 px-5 py-2 text-xs font-semibold"
            >
              Muat Lebih Banyak Postingan
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
