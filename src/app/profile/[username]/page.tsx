"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { AdminPanel } from "@/components/AdminPanel";
import { useAuth } from "@/components/ConvexClientProvider";
import { useToast } from "@/components/ToastProvider";

export default function ProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = use(params);
  const router = useRouter();
  const { sessionToken, viewer } = useAuth();
  const { showToast } = useToast();
  const profile = useQuery(api.users.getByUsername, {
    username,
    sessionToken: sessionToken ?? undefined,
  });

  const updateProfile = useMutation(api.users.updateProfile);
  const changePassword = useMutation(api.auth.changePassword);
  const generateUploadUrl = useMutation(api.files.generateUploadUrl);
  const toggleFollow = useMutation(api.social.toggleFollow);
  const toggleNotif = useMutation(api.social.toggleRoomNotification);
  const getOrCreateConv = useMutation(api.social.getOrCreateConversation);

  const [editOpen, setEditOpen] = useState(false);
  const [profileTab, setProfileTab] = useState<"tournaments" | "posts">("tournaments");
  const userPosts = useQuery(api.posts.listFeed, {
    authorUsername: username,
    sessionToken: sessionToken ?? undefined,
    limit: 30,
  });
  const [displayName, setDisplayName] = useState("");
  const [nextUsername, setNextUsername] = useState("");
  const [bio, setBio] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const [curPwd, setCurPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setNextUsername(profile.username);
      setBio(profile.bio ?? "");
    }
  }, [profile]);

  if (profile === undefined) {
    return <div className="p-10 text-center text-slate-400">Memuat profil...</div>;
  }
  if (profile === null) {
    return (
      <div className="p-10 text-center text-slate-400">
        Pengguna @{username} tidak ditemukan.
      </div>
    );
  }

  const isSelf = viewer?._id === profile._id;

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!sessionToken) return;
    setSaving(true);
    try {
      let avatarStorageId: any = undefined;
      if (avatarFile) {
        if (!["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(avatarFile.type.toLowerCase())) {
          throw new Error("Format avatar harus JPG, PNG, atau WebP.");
        }
        if (avatarFile.size > 3 * 1024 * 1024) {
          throw new Error("Ukuran avatar maksimal 3 MB.");
        }
        const uploadUrl = await generateUploadUrl({
          sessionToken,
          fileType: avatarFile.type,
          fileSize: avatarFile.size,
        });
        const resp = await fetch(uploadUrl, {
          method: "POST",
          headers: { "Content-Type": avatarFile.type || "image/jpeg" },
          body: avatarFile,
        });
        const json = await resp.json();
        avatarStorageId = json.storageId;
      }
      const res = await updateProfile({
        sessionToken,
        displayName,
        username: nextUsername,
        bio,
        avatarStorageId,
      });
      showToast("Profil berhasil diperbarui!", "success");
      setEditOpen(false);
      setAvatarFile(null);
      if (res.username !== username) {
        router.push(`/profile/${res.username}`);
      }
    } catch (err: any) {
      showToast(err.message ?? "Gagal menyimpan profil.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handlePwdChange(e: React.FormEvent) {
    e.preventDefault();
    if (!sessionToken) return;
    try {
      await changePassword({
        sessionToken,
        currentPassword: curPwd,
        newPassword: newPwd,
      });
      showToast("Kata sandi berhasil diperbarui.", "success");
      setCurPwd("");
      setNewPwd("");
    } catch (err: any) {
      showToast(err.message ?? "Gagal mengganti kata sandi.", "error");
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 space-y-8">
      <section className="glass-panel rounded-2xl p-6 flex flex-col sm:flex-row items-center gap-6">
        <div className="relative h-24 w-24 rounded-full bg-gradient-to-br from-cyan-400 to-emerald-400 p-0.5 shrink-0">
          <div className="h-full w-full rounded-full bg-slate-950 flex items-center justify-center text-3xl font-bold uppercase overflow-hidden">
            {profile.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={profile.displayName}
                className="h-full w-full object-cover"
              />
            ) : (
              profile.displayName[0]
            )}
          </div>
          <span
            className={`absolute bottom-1 right-1 h-4 w-4 rounded-full border-2 border-slate-950 ${
              profile.isOnline ? "bg-emerald-400" : "bg-slate-600"
            }`}
          />
        </div>
        <div className="text-center sm:text-left space-y-1 flex-1">
          <div className="flex items-center justify-center sm:justify-start gap-2">
            <h1 className="text-2xl font-bold">{profile.displayName}</h1>
            <span className="rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 px-2.5 py-0.5 text-[11px] font-bold uppercase">
              {profile.role}
            </span>
          </div>
          <p className="text-sm text-cyan-400">@{profile.username}</p>
          {profile.bio && <p className="text-sm text-slate-300 max-w-lg">{profile.bio}</p>}
          <p className="text-xs text-slate-400 pt-1">
            <strong>{profile.followerCount}</strong> Pengikut •{" "}
            <strong>{profile.followingCount}</strong> Mengikuti
            {profile.activeTokenCount !== null && (
              <>
                {" "}•{" "}
                <span className="text-amber-300 font-semibold">
                  {profile.activeTokenCount} Token Aktif
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 justify-center">
          {isSelf ? (
            <>
              <button
                onClick={() => setEditOpen((v) => !v)}
                className="rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 px-4 py-2 text-xs font-semibold"
              >
                Edit Profil
              </button>
              <Link
                href="/tokens"
                className="rounded-xl btn-shimmer px-4 py-2 text-xs font-bold text-slate-950"
              >
                Dompet Token
              </Link>
            </>
          ) : (
            viewer && (
              <>
                <button
                  onClick={() =>
                    sessionToken &&
                    toggleFollow({ sessionToken, targetUserId: profile._id })
                      .then((res) =>
                        showToast(
                          res.isFollowing
                            ? "Berhasil follow! Notifikasi turnamen baru ON."
                            : "Berhenti mengikuti.",
                          "info"
                        )
                      )
                      .catch((e) => showToast(e.message, "error"))
                  }
                  className={`rounded-xl px-4 py-2 text-xs font-bold ${
                    profile.isFollowing
                      ? "bg-slate-800 text-slate-200"
                      : "bg-cyan-500 text-slate-950"
                  }`}
                >
                  {profile.isFollowing ? "Following" : "Follow"}
                </button>
                {profile.isFollowing && (
                  <button
                    onClick={() =>
                      sessionToken &&
                      toggleNotif({ sessionToken, targetUserId: profile._id }).then(
                        (r) =>
                          showToast(
                            r.notifyOnNewRoom
                              ? "Notifikasi turnamen baru dihidupkan."
                              : "Notifikasi turnamen baru dimatikan.",
                            "info"
                          )
                      )
                    }
                    className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-xs font-semibold text-amber-300"
                  >
                    {profile.notifyOnNewRoom ? "🔔 Notif ON" : "🔕 Notif OFF"}
                  </button>
                )}
                <button
                  onClick={() =>
                    sessionToken &&
                    getOrCreateConv({ sessionToken, targetUserId: profile._id })
                      .then((res) => router.push(`/messages?c=${res.conversationId}`))
                      .catch((e) => showToast(e.message, "error"))
                  }
                  className="rounded-xl bg-emerald-500/20 border border-emerald-500/40 px-4 py-2 text-xs font-bold text-emerald-300"
                >
                  Kirim Pesan
                </button>
              </>
            )
          )}
        </div>
      </section>

      {isSelf && editOpen && (
        <form onSubmit={handleSaveProfile} className="glass-panel rounded-2xl p-6 space-y-4">
          <h2 className="text-lg font-bold">Edit Profil</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Nama Tampilan"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Username"
              value={nextUsername}
              onChange={(e) => setNextUsername(e.target.value)}
              required
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm"
            />
          </div>
          <textarea
            rows={2}
            placeholder="Bio singkat..."
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm"
          />
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setAvatarFile(e.target.files?.[0] ?? null)}
            className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-slate-300"
          />
          <button
            disabled={saving}
            className="rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold px-5 py-2 text-sm"
          >
            {saving ? "Menyimpan..." : "Simpan Perubahan"}
          </button>
        </form>
      )}

      {isSelf && (
        <section className="glass-panel rounded-2xl p-6 space-y-3">
          <h2 className="text-lg font-bold">Keamanan — Ganti Kata Sandi</h2>
          {viewer?.mustChangePassword && (
            <p className="text-xs text-amber-300">
              Anda sedang memakai kata sandi sementara dari Admin. Segera ganti dengan kata sandi baru Anda.
            </p>
          )}
          <form onSubmit={handlePwdChange} className="grid sm:grid-cols-3 gap-3">
            <input
              type="password"
              placeholder="Sandi saat ini / sementara"
              value={curPwd}
              onChange={(e) => setCurPwd(e.target.value)}
              required
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm"
            />
            <input
              type="password"
              placeholder="Sandi baru (min. 6 karakter)"
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              required
              className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm"
            />
            <button className="rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold py-2 text-sm">
              Simpan Sandi
            </button>
          </form>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-xl font-bold">Riwayat Turnamen</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          {profile.rooms.length === 0 ? (
            <p className="text-sm text-slate-400">Belum ada turnamen yang dibuat.</p>
          ) : (
            profile.rooms.map((r) => (
              <Link
                key={r._id}
                href={`/room/${r.code}`}
                className="glass-panel glass-panel-glow rounded-xl p-4 transition"
              >
                <p className="text-xs font-mono text-cyan-400">
                  #{r.code} • {r.bracketSize} Slot
                </p>
                <p className="font-bold">{r.title}</p>
                <p className="text-xs text-slate-400">
                  {r.game} • {r.status}
                </p>
              </Link>
            ))
          )}
        </div>
      </section>

      {isSelf && (viewer?.role === "admin" || viewer?.role === "staff") && (
        <section className="space-y-3 pt-4">
          <h2 className="text-xl font-bold text-amber-300">
            Panel {viewer.role.toUpperCase()}
          </h2>
          <AdminPanel />
        </section>
      )}
    </main>
  );
}
