"use client";
import { useState } from "react";
import { provisionServer } from "../dashboard/deploy-actions";

export default function DeployForm({ nodes, eggs, userCoins }: { nodes: any[], eggs: any[], userCoins: number }) {
  // Pre-select the first node that is NOT full, or the first node in list
  const defaultNode = nodes.find(n => !n.isFull) || (nodes.length > 0 ? nodes[0] : null);
  const [selectedNodeId, setSelectedNodeId] = useState(defaultNode ? defaultNode.id : "");
  const [selectedEggId, setSelectedEggId] = useState(eggs.length > 0 ? eggs[0].id : "");
  const [isDeploying, setIsDeploying] = useState(false);

  const selectedNode = nodes.find(n => n.id === selectedNodeId);
  const allNodesFull = nodes.length > 0 && nodes.every(n => n.isFull);
  const isSelectedNodeFull = selectedNode?.isFull ?? false;
  const selectedPercent = selectedNode?.percent ?? 0;

  const activeEgg = eggs.find(e => e.id === selectedEggId);
  const pricePerHour = activeEgg ? activeEgg.price : 0;
  
  const hoursLeft = pricePerHour > 0 ? Math.floor(userCoins / pricePerHour) : 0;
  const daysLeft = (hoursLeft / 24).toFixed(1);

  const handleDeploy = async () => {
    if (allNodesFull || isSelectedNodeFull) {
      alert("⚠️ Please wait for an existing server to expire or check back soon!");
      return;
    }

    if (hoursLeft < 1) {
      alert("❌ Not enough coins! Watch an ad first.");
      return;
    }
    
    setIsDeploying(true);
    
    const formData = new FormData();
    formData.append("nodeId", selectedNodeId);
    formData.append("eggId", selectedEggId);

    const result = await provisionServer(formData);
    
    setIsDeploying(false);

    if (result?.error) {
      if (result.error.includes("Please wait for an existing server to expire")) {
        alert("⚠️ " + result.error);
      } else {
        alert("❌ ERROR: " + result.error);
      }
    } else {
      alert("✅ SUCCESS: Server deployed!");
      window.location.reload();
    }
  };

  return (
    <form className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <div className="flex justify-between items-center mb-2">
            <label className="block text-xs font-bold text-gray-500 uppercase">Node Location</label>
            {selectedNode && (
              <span className={`text-xs font-bold ${
                selectedNode.isFull || selectedPercent >= 100 
                  ? "text-red-400" 
                  : selectedPercent >= 80 
                    ? "text-amber-400" 
                    : "text-emerald-400"
              }`}>
                {selectedNode.isFull || selectedPercent >= 100 ? "100% Slots Full" : `${selectedPercent}% Slots Used`}
              </span>
            )}
          </div>
          <select 
            value={selectedNodeId}
            onChange={(e) => setSelectedNodeId(e.target.value)}
            className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-sm outline-none focus:border-indigo-500 transition text-white"
          >
            {nodes.length === 0 ? <option disabled>No Nodes Available</option> : nodes.map(node => (
              <option key={node.id} value={node.id} className={node.isFull ? "text-red-400 bg-neutral-900" : "text-white bg-neutral-900"}>
                {node.name} ({node.location}) - {node.isFull || (node.percent ?? 0) >= 100 ? "[FULL - 100% Slots]" : `(${node.percent ?? 0}% Slots Used)`}
              </option>
            ))}
          </select>

          {/* SLEEK VISUAL CAPACITY BAR */}
          {selectedNode && (
            <div className="w-full bg-white/5 rounded-full h-1 mt-2 overflow-hidden">
              <div 
                className={`h-full rounded-full transition-all duration-300 ${
                  selectedNode.isFull || selectedPercent >= 100 
                    ? "bg-red-500" 
                    : selectedPercent >= 80 
                      ? "bg-amber-500" 
                      : "bg-emerald-400"
                }`}
                style={{ width: `${Math.max(selectedPercent > 0 ? 6 : 0, Math.min(100, selectedPercent))}%` }}
              />
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-bold text-gray-500 uppercase mb-2">Server Type</label>
          <select 
            value={selectedEggId}
            onChange={(e) => setSelectedEggId(e.target.value)}
            className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-sm outline-none focus:border-indigo-500 transition text-white"
          >
            {eggs.length === 0 ? <option disabled>No Eggs Added</option> : eggs.map(egg => (
              <option key={egg.id} value={egg.id}>{egg.name} - {egg.price} Coins/hr</option>
            ))}
          </select>
        </div>
      </div>

      {/* NODE CAPACITY NOTICES (PERCENTAGE BASED, NO "15") */}
      {allNodesFull ? (
        <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-center gap-3 text-amber-300">
          <span className="text-2xl">⏳</span>
          <div>
            <p className="font-bold text-sm">All Slots Full (100%)</p>
            <p className="text-xs text-amber-300/90 mt-0.5">Please wait for an existing server to expire or check back soon!</p>
          </div>
        </div>
      ) : isSelectedNodeFull ? (
        <div className="p-3 bg-indigo-500/10 border border-indigo-500/20 rounded-xl flex justify-between items-center text-xs text-indigo-300">
          <span>Node <strong>{selectedNode?.name}</strong> has reached 100% slots capacity.</span>
          <button 
            type="button" 
            onClick={() => {
              const avail = nodes.find(n => !n.isFull);
              if (avail) setSelectedNodeId(avail.id);
            }}
            className="px-3 py-1 bg-indigo-500 hover:bg-indigo-600 text-white rounded-lg font-bold transition shadow"
          >
            Switch to Available Node
          </button>
        </div>
      ) : null}

      <div className="mt-6 p-5 bg-indigo-500/10 border border-indigo-500/20 rounded-xl">
         <div className="flex justify-between items-center mb-2">
            <span className="text-sm text-indigo-300 font-medium">Server Burn Rate:</span>
            <span className="text-sm text-white font-bold">{pricePerHour} Coins / Hour</span>
         </div>
         <div className="flex justify-between items-center">
            <span className="text-sm text-indigo-300 font-medium">Estimated Runtime:</span>
            <span className={`text-lg font-black ${hoursLeft < 24 ? 'text-red-400' : 'text-green-400'}`}>
              {hoursLeft} Hours <span className="text-sm text-gray-400 font-medium">({daysLeft} Days)</span>
            </span>
         </div>
      </div>

      <button 
        type="button" 
        onClick={handleDeploy}
        disabled={isDeploying || hoursLeft < 1 || allNodesFull || isSelectedNodeFull}
        className={`w-full font-bold py-3 rounded-xl mt-4 transition shadow-lg ${
          isDeploying || hoursLeft < 1 || allNodesFull || isSelectedNodeFull
            ? 'bg-gray-700 cursor-not-allowed text-gray-400' 
            : 'bg-indigo-500 hover:bg-indigo-600 text-white'
        }`}
      >
        {allNodesFull 
          ? 'Please wait for an existing server to expire or check back soon!' 
          : isSelectedNodeFull 
            ? 'Selected Node Full - Select Another Node'
            : isDeploying 
              ? 'Provisioning...' 
              : 'Provision Server'}
      </button>
    </form>
  );
}
