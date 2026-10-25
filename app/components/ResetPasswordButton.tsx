"use client";
import { useState } from "react";
import { resetPanelPassword } from "../dashboard/server-actions";

export default function ResetPasswordButton({ 
  hasDeployedServers,
  panelUrl,
  userEmail
}: { 
  hasDeployedServers: boolean;
  panelUrl: string;
  userEmail: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [customPassword, setCustomPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "success" | "error"; text: string; newPass?: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasDeployedServers) {
      alert("❌ You must deploy at least one server before resetting your panel password!");
      return;
    }

    setIsLoading(true);
    setStatusMsg(null);

    const res = await resetPanelPassword(customPassword || undefined);
    setIsLoading(false);

    if (res?.error) {
      setStatusMsg({ type: "error", text: res.error });
    } else if (res?.success) {
      setStatusMsg({ 
        type: "success", 
        text: "Pterodactyl password successfully updated!",
        newPass: res.newPassword
      });
      setCustomPassword("");
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!hasDeployedServers) {
    return (
      <div className="mt-3">
        <button
          type="button"
          disabled
          className="w-full py-2 px-3 bg-white/5 border border-white/5 text-gray-500 rounded-xl text-xs font-bold cursor-not-allowed flex items-center justify-center gap-2"
          title="Password reset becomes available after deploying your first server"
        >
          <span>🔒</span> Reset Password (Deploy a server first)
        </button>
      </div>
    );
  }

  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={() => { setIsOpen(true); setStatusMsg(null); }}
        className="w-full py-2 px-3 bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/30 text-indigo-300 hover:text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-2"
      >
        <span>🔑</span> Reset Panel Password
      </button>

      {/* MODAL */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-[#121216] border border-white/10 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl relative">
            
            <div className="flex justify-between items-center border-b border-white/10 pb-3">
              <h3 className="text-lg font-black text-white flex items-center gap-2">
                <span>🔑</span> Reset Pterodactyl Password
              </h3>
              <button 
                type="button" 
                onClick={() => setIsOpen(false)}
                className="text-gray-400 hover:text-white text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-gray-400">
              This will directly update your login password on the Pterodactyl Game Panel.
            </p>

            <div className="bg-black/40 border border-white/5 p-3 rounded-xl space-y-1 text-xs">
              <p className="text-gray-400">Panel URL: <span className="text-indigo-400 font-mono">{panelUrl}</span></p>
              <p className="text-gray-400">Username/Email: <span className="text-white font-mono">{userEmail}</span></p>
            </div>

            {statusMsg && (
              <div className={`p-3 rounded-xl text-xs font-semibold ${
                statusMsg.type === "success" 
                  ? "bg-green-500/10 border border-green-500/20 text-green-300" 
                  : "bg-red-500/10 border border-red-500/20 text-red-300"
              }`}>
                <p>{statusMsg.text}</p>
                {statusMsg.newPass && (
                  <div className="mt-2 pt-2 border-t border-green-500/20 flex items-center justify-between">
                    <div>
                      <span className="text-gray-400 block text-[10px] uppercase">New Password:</span>
                      <span className="font-mono text-sm text-white font-bold select-all">{statusMsg.newPass}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(statusMsg.newPass!)}
                      className="px-3 py-1 bg-green-500 hover:bg-green-600 text-white rounded-lg text-xs font-bold transition"
                    >
                      {copied ? "Copied! ✓" : "Copy"}
                    </button>
                  </div>
                )}
              </div>
            )}

            <form onSubmit={handleReset} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">
                  New Password (Optional)
                </label>
                <input
                  type="text"
                  value={customPassword}
                  onChange={(e) => setCustomPassword(e.target.value)}
                  placeholder="Leave empty to auto-generate secure password"
                  className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white outline-none focus:border-indigo-500 transition font-mono"
                />
                <p className="text-[10px] text-gray-500 mt-1">If blank, a random 12-character strong password will be generated.</p>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="w-1/2 py-2.5 bg-white/5 hover:bg-white/10 text-gray-300 font-bold rounded-xl text-xs transition"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={isLoading}
                  className={`w-1/2 py-2.5 font-bold rounded-xl text-xs transition shadow-lg ${
                    isLoading 
                      ? "bg-gray-600 cursor-not-allowed text-gray-400" 
                      : "bg-indigo-500 hover:bg-indigo-600 text-white shadow-indigo-500/20"
                  }`}
                >
                  {isLoading ? "Updating Panel..." : "Confirm & Reset"}
                </button>
              </div>
            </form>

          </div>
        </div>
      )}
    </div>
  );
}
