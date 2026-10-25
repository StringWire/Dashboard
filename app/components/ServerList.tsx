"use client";
import { useState } from "react";
import { deleteUserServer, unsuspendUserServer } from "../dashboard/server-actions";

export default function ServerList({ servers }: { servers: any[] }) {
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  const [isUnsuspending, setIsUnsuspending] = useState<string | null>(null);

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure? This will PERMANENTLY delete your server and all its files!")) return;
    
    setIsDeleting(id);
    const result = await deleteUserServer(id);
    
    if (result?.error) {
      alert("❌ Error: " + result.error);
      setIsDeleting(null);
    } else {
      alert("✅ Server successfully deleted!");
      window.location.reload();
    }
  };

  const handleUnsuspend = async (id: string, cost: number) => {
    if (!confirm(`Reactivate this server for ${cost} coins?`)) return;

    setIsUnsuspending(id);
    const result = await unsuspendUserServer(id);

    if (result?.error) {
      alert("❌ " + result.error);
      setIsUnsuspending(null);
    } else {
      alert("✅ Server successfully reactivated!");
      window.location.reload();
    }
  };

  if (servers.length === 0) return null;

  return (
    <div className="mt-8">
      <h3 className="text-xl font-bold text-white mb-4">Your Active Servers</h3>
      <div className="space-y-4">
        {servers.map(server => (
          <div key={server.id} className="bg-white/5 border border-white/10 p-5 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <div className="flex items-center gap-3">
                <h4 className="text-lg font-bold text-white">{server.name}</h4>
                <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                  server.suspended 
                    ? "bg-red-500/20 text-red-400 border border-red-500/30 animate-pulse" 
                    : "bg-green-500/20 text-green-300 border border-green-500/30"
                }`}>
                  {server.suspended ? "SUSPENDED" : "ACTIVE"}
                </span>
              </div>
              <p className="text-xs text-gray-400 mt-1">
                Cost: <span className="text-amber-400 font-bold">{server.egg?.price || 10} Coins/hr</span>
                {server.suspended && (
                  <span className="text-red-400 ml-2 font-medium">⚠️ Suspended due to insufficient coin balance</span>
                )}
              </p>
            </div>
            
            <div className="flex items-center gap-2.5 w-full sm:w-auto">
              {/* REACTIVATE / UNSUSPEND BUTTON FOR USER */}
              {server.suspended && (
                <button
                  onClick={() => handleUnsuspend(server.id, server.egg?.price || 10)}
                  disabled={isUnsuspending === server.id}
                  className="flex-1 sm:flex-none bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-white border border-emerald-500/30 px-4 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/10 cursor-pointer"
                >
                  <span>⚡</span>
                  <span>{isUnsuspending === server.id ? "Reactivating..." : `Reactivate (${server.egg?.price || 10} Coins)`}</span>
                </button>
              )}

              {/* DELETE BUTTON */}
              <button 
                onClick={() => handleDelete(server.id)}
                disabled={isDeleting === server.id}
                className="flex-1 sm:flex-none bg-red-500/20 hover:bg-red-500 text-red-300 hover:text-white border border-red-500/30 px-4 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isDeleting === server.id ? "Deleting..." : "Delete Server"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
