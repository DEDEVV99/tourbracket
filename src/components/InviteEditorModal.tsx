"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Id } from "../../convex/_generated/dataModel";
import { useAuth } from "./ConvexClientProvider";
import { useToast } from "./ToastProvider";

export function InviteEditorModal({
  roomId,
  editors,
  onClose,
}: {
  roomId: Id<"rooms">;
  editors: { _id: Id<"users">; username: string; displayName: string }[];
  onClose: () => void;
}) {
  const { sessionToken } = useAuth();
  const { showToast } = useToast();
  const invite = useMutation(api.rooms.inviteEditorByUsername);
  const remove = useMutation(api.rooms.removeEditor);
  const [username, setUsername] = useState("");

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!sessionToken) {
      showToast("Silakan login terlebih dahulu.", "error");
      return;
    }
    try {
      const res = await invite({ sessionToken, roomId, username });
      showToast(`Berhasil mengundang @${res.username} sebagai editor.`, "success");
      setUsername("");
    } catch (err: any) {
      showToast(err.message ?? "Gagal mengundang editor.", "error");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="glass-panel w-full max-w-md rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold">Kelola Editor Room</h3>
          <button onClick={onClose} className="text-xs text-slate-400 hover:text-white">
            Tutup
          </button>
        </div>

        <form onSubmit={handleInvite} className="flex gap-2">
          <input
            type="text"
            placeholder="username_teman"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm focus:border-cyan-400 focus:outline-none"
          />
          <button className="rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 px-4 py-2 text-sm font-semibold">
            Undang
          </button>
        </form>

        <div className="space-y-2 pt-2">
          <p className="text-xs uppercase tracking-wider text-slate-400">Editor Aktif</p>
          {editors.length === 0 ? (
            <p className="text-xs text-slate-500">Belum ada editor tambahan.</p>
          ) : (
            editors.map((ed) => (
              <div
                key={ed._id}
                className="flex items-center justify-between rounded-lg bg-slate-900/70 px-3 py-2 text-sm"
              >
                <span>
                  {ed.displayName} <span className="text-slate-400">@{ed.username}</span>
                </span>
                <button
                  onClick={() =>
                    sessionToken &&
                    remove({ sessionToken, roomId, editorId: ed._id }).then(() =>
                      showToast(`Editor @${ed.username} dihapus.`, "info")
                    )
                  }
                  className="text-xs text-rose-400 hover:text-rose-300"
                >
                  Hapus
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
