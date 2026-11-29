import { prisma } from "@/lib/prisma";
import { getPlatformSettings } from "@/lib/settings";
import { requireAdminPage } from "@/lib/admin-auth";
import { 
  saveSettings, 
  addNode, 
  deleteNode, 
  addEgg, 
  deleteEgg,
  addCoinsToUser,
  removeCoinsFromUser,
  setCoinsForUser,
  adminDeleteServer,
  adminToggleSuspendServer,
  adminCreateServer,
  adminDeleteUser,
  adminRunBillingCycle
} from "./actions";

export const dynamic = "force-dynamic";

export default async function AdminDashboard() {
  await requireAdminPage();
  const settings = await getPlatformSettings();
  const nodes = await prisma.node.findMany({
    include: { servers: true }
  });
  const eggs = await prisma.egg.findMany();
  
  // Fetch all customers with their active servers
  const users = await prisma.user.findMany({
    include: { servers: true },
    orderBy: { coins: "desc" }
  });

  // Fetch all servers across the platform
  const allServers = await prisma.server.findMany({
    include: { user: true, node: true, egg: true },
    orderBy: { id: "desc" }
  });

  const totalServersCount = allServers.length;
  const totalCoinsInCirculation = users.reduce((acc, u) => acc + (u.coins || 0), 0);

  return (
    <div className="min-h-screen bg-[#0a0a0a] p-6 lg:p-10 font-sans text-white">
      <div className="max-w-7xl mx-auto space-y-8">
        
        {/* HEADER */}
        <div className="bg-black/50 border border-white/10 p-6 rounded-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-3xl font-black tracking-tight">{process.env.NEXT_PUBLIC_SITE_NAME || "Blackflame Studio"} <span className="text-indigo-400">Admin Control</span></h1>
            <p className="text-xs text-gray-400 mt-1">Full management of Customers, Coins, Servers, Nodes & Settings</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <form action={adminRunBillingCycle}>
              <button type="submit" className="px-4 py-2.5 bg-amber-500/20 hover:bg-amber-500 border border-amber-500/40 text-amber-300 hover:text-white rounded-xl font-bold text-xs transition flex items-center gap-1.5 cursor-pointer">
                <span>⚡</span>
                <span>Run Billing / Suspend Cycle</span>
              </button>
            </form>
            <a href="/dashboard" className="px-5 py-2.5 bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/40 text-indigo-300 rounded-xl font-bold text-sm transition">
              ← Return to Dashboard
            </a>
          </div>
        </div>

        {/* METRICS ROW */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-black/40 border border-white/5 p-5 rounded-2xl">
            <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Total Customers</span>
            <div className="text-3xl font-black mt-1 text-white">{users.length}</div>
          </div>
          <div className="bg-black/40 border border-white/5 p-5 rounded-2xl">
            <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Active Servers</span>
            <div className="text-3xl font-black mt-1 text-indigo-400">{totalServersCount}</div>
          </div>
          <div className="bg-black/40 border border-white/5 p-5 rounded-2xl">
            <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Coins In System</span>
            <div className="text-3xl font-black mt-1 text-amber-400">{totalCoinsInCirculation}</div>
          </div>
          <div className="bg-black/40 border border-white/5 p-5 rounded-2xl">
            <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Active Nodes</span>
            <div className="text-3xl font-black mt-1 text-purple-400">{nodes.length}</div>
          </div>
        </div>

        {/* SECTION 1: CUSTOMER COIN & ACCOUNT MANAGEMENT */}
        <div className="bg-black/40 border border-white/5 p-6 rounded-2xl">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h2 className="text-xl font-black text-white flex items-center gap-2">
                <span>💰</span> Customer Coin Management
              </h2>
              <p className="text-xs text-gray-400">Add or remove coins from any customer, or set exact balance</p>
            </div>
            <span className="text-xs font-semibold bg-white/10 px-3 py-1 rounded-lg text-gray-300">{users.length} Registered Users</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs font-bold text-gray-400 uppercase tracking-wider">
                  <th className="pb-3 px-3">Customer</th>
                  <th className="pb-3 px-3">Email</th>
                  <th className="pb-3 px-3">Role</th>
                  <th className="pb-3 px-3">Servers</th>
                  <th className="pb-3 px-3">Current Coins</th>
                  <th className="pb-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {users.map(u => (
                  <tr key={u.id} className="hover:bg-white/[0.02] transition">
                    <td className="py-4 px-3 font-bold text-white">{u.name || "Anonymous"}</td>
                    <td className="py-4 px-3 text-xs text-gray-400 font-mono">{u.email || "No Email"}</td>
                    <td className="py-4 px-3">
                      <span className={`text-[10px] font-black px-2 py-0.5 rounded uppercase tracking-wider ${
                        u.role === "ADMIN" ? "bg-red-500/20 text-red-300 border border-red-500/30" : "bg-indigo-500/20 text-indigo-300"
                      }`}>
                        {u.role}
                      </span>
                    </td>
                    <td className="py-4 px-3 text-xs font-bold text-purple-300">{u.servers?.length || 0}</td>
                    <td className="py-4 px-3">
                      <span className="text-base font-black text-amber-300">{u.coins ?? 0}</span>
                      <span className="text-xs text-gray-500 ml-1">Coins</span>
                    </td>
                    <td className="py-4 px-3">
                      <div className="flex items-center justify-end gap-2 flex-wrap">
                        {/* ADD COINS */}
                        <form action={addCoinsToUser} className="flex items-center gap-1">
                          <input type="hidden" name="userId" value={u.id} />
                          <input 
                            name="amount" 
                            type="number" 
                            defaultValue="25" 
                            min="1" 
                            className="w-16 bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-xs text-center outline-none focus:border-green-500 text-white" 
                          />
                          <button type="submit" className="px-2.5 py-1 bg-green-500/20 hover:bg-green-500 text-green-300 hover:text-white rounded-lg text-xs font-bold transition">
                            + Add
                          </button>
                        </form>

                        {/* REMOVE COINS */}
                        <form action={removeCoinsFromUser} className="flex items-center gap-1">
                          <input type="hidden" name="userId" value={u.id} />
                          <input 
                            name="amount" 
                            type="number" 
                            defaultValue="10" 
                            min="1" 
                            className="w-16 bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-xs text-center outline-none focus:border-red-500 text-white" 
                          />
                          <button type="submit" className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-white rounded-lg text-xs font-bold transition">
                            - Remove
                          </button>
                        </form>

                        {/* DELETE USER */}
                        <form action={adminDeleteUser} >
                          <input type="hidden" name="userId" value={u.id} />
                          <button type="submit" className="px-2 py-1 bg-red-500/10 hover:bg-red-500 text-red-400 hover:text-white rounded-lg text-xs font-bold transition ml-2">
                            Delete User
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* SECTION 2: ALL CUSTOMER SERVERS (CREATE & DELETE) */}
        <div className="bg-black/40 border border-white/5 p-6 rounded-2xl">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
            <div>
              <h2 className="text-xl font-black text-white flex items-center gap-2">
                <span>🖥️</span> Customer Servers ({totalServersCount})
              </h2>
              <p className="text-xs text-gray-400">View, suspend, or delete any customer server immediately from Pterodactyl & Database</p>
            </div>
          </div>

          {/* ADMIN PROVISION SERVER DIRECTLY */}
          <div className="p-4 bg-indigo-950/20 border border-indigo-500/20 rounded-xl mb-6">
            <h3 className="text-xs font-bold text-indigo-300 uppercase tracking-wider mb-3">Admin Instant Server Provision</h3>
            <form action={adminCreateServer} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
              <input 
                name="name" 
                placeholder="Server Name (e.g. VIP Server)" 
                className="bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-xs outline-none focus:border-indigo-500 text-white"
                required 
              />
              <select name="userId" className="bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-xs outline-none focus:border-indigo-500 text-white" required>
                <option value="">Select Customer...</option>
                {users.map(u => (
                  <option key={u.id} value={u.id}>{u.name || u.email} ({u.coins} Coins)</option>
                ))}
              </select>
              <select name="nodeId" className="bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-xs outline-none focus:border-indigo-500 text-white" required>
                <option value="">Select Node...</option>
                {nodes.map(n => (
                  <option key={n.id} value={n.id}>{n.name} ({n.servers?.length}/{n.maxServers})</option>
                ))}
              </select>
              <select name="eggId" className="bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-xs outline-none focus:border-indigo-500 text-white" required>
                <option value="">Select Server Type...</option>
                {eggs.map(e => (
                  <option key={e.id} value={e.id}>{e.name} ({e.price} Coins/hr)</option>
                ))}
              </select>
              <button type="submit" className="bg-indigo-500 hover:bg-indigo-600 text-white font-bold py-2 px-4 rounded-xl text-xs transition shadow-lg shadow-indigo-500/20">
                + Provision Server
              </button>
            </form>
          </div>

          {/* SERVERS TABLE */}
          {allServers.length === 0 ? (
            <div className="p-8 text-center text-gray-500 text-sm">No active servers currently created on the platform.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-xs font-bold text-gray-400 uppercase tracking-wider">
                    <th className="pb-3 px-3">Server Name</th>
                    <th className="pb-3 px-3">Owner Customer</th>
                    <th className="pb-3 px-3">Node</th>
                    <th className="pb-3 px-3">Egg / Type</th>
                    <th className="pb-3 px-3">Status</th>
                    <th className="pb-3 px-3">Ptero ID</th>
                    <th className="pb-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {allServers.map(s => (
                    <tr key={s.id} className="hover:bg-white/[0.02] transition">
                      <td className="py-4 px-3 font-bold text-white">{s.name}</td>
                      <td className="py-4 px-3">
                        <span className="font-semibold text-xs text-indigo-300">{s.user?.name || "Unknown"}</span>
                        <p className="text-[10px] text-gray-500">{s.user?.email}</p>
                      </td>
                      <td className="py-4 px-3 text-xs font-medium text-gray-300">{s.node?.name || "DE"}</td>
                      <td className="py-4 px-3 text-xs text-gray-400">{s.egg?.name || "Generic"}</td>
                      <td className="py-4 px-3">
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded uppercase tracking-wider ${
                          s.suspended ? "bg-red-500/20 text-red-400 border border-red-500/30" : "bg-green-500/20 text-green-300 border border-green-500/30"
                        }`}>
                          {s.suspended ? "SUSPENDED" : "ACTIVE"}
                        </span>
                      </td>
                      <td className="py-4 px-3 text-xs font-mono text-gray-400">#{s.pteroId || "N/A"}</td>
                      <td className="py-4 px-3">
                        <div className="flex items-center justify-end gap-2">
                          {/* TOGGLE SUSPEND */}
                          <form action={adminToggleSuspendServer}>
                            <input type="hidden" name="serverId" value={s.id} />
                            <button type="submit" className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                              s.suspended ? "bg-green-500/20 hover:bg-green-500 text-green-300 hover:text-white" : "bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-white"
                            }`}>
                              {s.suspended ? "Unsuspend" : "Suspend"}
                            </button>
                          </form>

                          {/* DELETE SERVER */}
                          <form action={adminDeleteServer} >
                            <input type="hidden" name="serverId" value={s.id} />
                            <button type="submit" className="px-2.5 py-1 bg-red-500/20 hover:bg-red-500 text-red-300 hover:text-white rounded-lg text-xs font-bold transition">
                              Delete
                            </button>
                          </form>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* SECTION 3: INFRASTRUCTURE NODES & EGGS & MASTER SETTINGS */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          
          {/* NODES */}
          <div className="bg-black/40 border border-white/5 p-6 rounded-2xl">
            <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
              <span>🌐</span> Infrastructure Nodes
            </h2>
            <form action={addNode} className="space-y-4 mb-6">
              <div className="grid grid-cols-2 gap-3">
                <input name="name" placeholder="Name (e.g. DE-1)" className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2 outline-none focus:border-indigo-500 text-sm text-white" required />
                <input name="location" placeholder="Location (DE)" className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2 outline-none focus:border-indigo-500 text-sm text-white" required />
                <input name="ram" type="number" placeholder="Total RAM (MB)" defaultValue="6144" className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2 outline-none focus:border-indigo-500 text-sm text-white" required />
                <input name="maxServers" type="number" placeholder="Max Server Capacity" defaultValue="15" className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2 outline-none focus:border-indigo-500 text-sm text-white" required />
              </div>
              <button type="submit" className="w-full bg-indigo-500 hover:bg-indigo-600 font-bold py-2 rounded-xl transition text-sm">ADD NODE</button>
            </form>
            <div className="space-y-2">
              {nodes.map(node => {
                const currentCount = node.servers?.length || 0;
                const isFull = currentCount >= node.maxServers;
                return (
                  <div key={node.id} className="p-3 bg-white/5 rounded-xl flex justify-between items-center">
                    <div>
                      <span className="font-bold text-white">{node.name}</span> <span className="text-xs text-gray-400">({node.location})</span>
                      <p className={`text-xs ${isFull ? "text-red-400 font-bold" : "text-indigo-400"}`}>
                        Cap: {currentCount} / {node.maxServers} Servers {isFull ? "⚠️ [FULL]" : `(${node.maxServers - currentCount} Slots Free)`}
                      </p>
                    </div>
                    <form action={deleteNode}>
                        <input type="hidden" name="id" value={node.id} />
                        <button type="submit" className="text-xs font-bold text-red-400 hover:text-red-300">DROP</button>
                    </form>
                  </div>
                );
              })}
            </div>
          </div>

          {/* EGGS */}
          <div className="bg-black/40 border border-white/5 p-6 rounded-2xl">
            <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
              <span>🥚</span> Pterodactyl Eggs
            </h2>
            <form action={addEgg} className="space-y-4 mb-6">
              <input name="name" placeholder="Name (e.g. Paper MC)" className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2 outline-none focus:border-indigo-500 text-sm text-white" required />
              <div className="grid grid-cols-2 gap-3">
                <input name="pteroNestId" type="number" placeholder="Nest ID" className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2 outline-none focus:border-indigo-500 text-sm text-white" required />
                <input name="pteroEggId" type="number" placeholder="Egg ID" className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2 outline-none focus:border-indigo-500 text-sm text-white" required />
                <input name="ram" type="number" placeholder="RAM (MB)" defaultValue="1024" className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2 outline-none focus:border-indigo-500 text-sm text-white" required />
                <input name="cpu" type="number" placeholder="CPU (%)" defaultValue="100" className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2 outline-none focus:border-indigo-500 text-sm text-white" required />
                <input name="disk" type="number" placeholder="Disk (MB)" defaultValue="5120" className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2 outline-none focus:border-indigo-500 text-sm text-white" required />
                <input name="price" type="number" placeholder="Price (Coins/hr)" defaultValue="25" className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2 outline-none focus:border-indigo-500 text-sm text-white" required />
                <input name="backups" type="number" placeholder="Backups Limit" defaultValue="1" className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2 outline-none focus:border-indigo-500 text-sm text-white" required />
                <input name="databases" type="number" placeholder="Databases Limit" defaultValue="1" className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2 outline-none focus:border-indigo-500 text-sm text-white" required />
                <input name="allocations" type="number" placeholder="Port Allocations" defaultValue="1" className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2 outline-none focus:border-indigo-500 text-sm text-white" required />
                <input name="cpuPinning" type="text" placeholder="CPU Pinning (e.g. 0) Optional" className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2 outline-none focus:border-indigo-500 text-sm text-white" />
              </div>
              <button type="submit" className="w-full bg-indigo-500 hover:bg-indigo-600 font-bold py-2 rounded-xl transition text-sm">ADD EGG</button>
            </form>
            <div className="space-y-2">
              {eggs.map(egg => (
                <div key={egg.id} className="p-3 bg-white/5 rounded-xl flex justify-between items-center">
                  <div>
                    <span className="font-bold text-white">{egg.name}</span>
                    <p className="text-xs text-gray-400">{egg.ram}MB RAM | {egg.cpu}% CPU | {egg.price} Coins/hr</p>
                  </div>
                  <form action={deleteEgg}>
                      <input type="hidden" name="id" value={egg.id} />
                      <button type="submit" className="text-xs font-bold text-red-400 hover:text-red-300">DROP</button>
                  </form>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* SECTION 4: MASTER SETTINGS */}
        <div className="bg-black/40 border border-white/5 p-6 rounded-2xl">
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <span>⚙️</span> Master Platform Settings
          </h2>
          <form action={saveSettings} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Pterodactyl URL</label>
                <input name="pteroUrl" defaultValue={settings?.pteroUrl || ""} className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2 mt-1 outline-none focus:border-indigo-500 text-sm text-white" />
              </div>
              <div>
                <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">App API Key</label>
                <input name="pteroApiKey" type="password" defaultValue="" placeholder={settings?.pteroApiKey ? "•••••••••••••••• (saved - leave blank to keep)" : "ptla_xxxxxxxxxxxxxxxx"} className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2 mt-1 outline-none focus:border-indigo-500 text-sm text-white" />
              </div>
            </div>
            <div>
              <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Adsterra Direct Link</label>
              <input name="adLink" defaultValue={settings?.adLink || ""} className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2 mt-1 outline-none focus:border-indigo-500 text-sm text-white" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Coins Per Ad Watch</label>
                <input name="adCoins" type="number" defaultValue={settings?.adCoins || 10} className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2 mt-1 outline-none focus:border-indigo-500 text-sm text-white" />
              </div>
              <div>
                <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">Max Servers / User Limit</label>
                <input name="maxServers" type="number" defaultValue={settings?.maxServers || 3} className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2 mt-1 outline-none focus:border-indigo-500 text-sm text-white" />
              </div>
              <div>
                <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">☠️ Grim Reaper Delete After (Hours)</label>
                <input name="deleteAfterHours" type="number" defaultValue={settings?.deleteAfterHours || 48} className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2 mt-1 outline-none focus:border-red-500 text-sm text-red-200" />
              </div>
            </div>
            <button type="submit" className="w-full bg-indigo-500 hover:bg-indigo-600 font-bold py-3 mt-4 rounded-xl transition shadow-lg shadow-indigo-500/20 text-sm">
              SAVE MASTER SETTINGS
            </button>
          </form>
        </div>

      </div>
    </div>
  );
}
