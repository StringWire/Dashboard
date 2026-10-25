"use client";
import { useState, useEffect } from "react";

export default function AdNoticeModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [hasAgreed, setHasAgreed] = useState(false);

  useEffect(() => {
    // Check if user has acknowledged the ad notice in this session
    const ack = sessionStorage.getItem("bf_ad_notice_acknowledged");
    if (!ack) {
      setIsOpen(true);
    }

    // Allow re-opening via custom event (e.g. clicking info link)
    const handleReopen = () => {
      setIsOpen(true);
    };

    window.addEventListener("open-ad-notice", handleReopen);
    return () => window.removeEventListener("open-ad-notice", handleReopen);
  }, []);

  const handleAccept = () => {
    sessionStorage.setItem("bf_ad_notice_acknowledged", "true");
    localStorage.setItem("bf_ad_notice_acknowledged_date", Date.now().toString());
    setIsOpen(false);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md transition-all duration-300">
      <div className="relative bg-[#0d0d0d] border border-amber-500/40 rounded-3xl p-6 md:p-8 max-w-lg w-full text-white shadow-2xl shadow-amber-500/10 overflow-hidden">
        {/* Neon top border accent */}
        <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-amber-500 via-rose-500 to-indigo-500"></div>

        {/* Warning Icon & Badge */}
        <div className="flex items-center gap-3 mb-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-2xl shadow-inner">
            ⚠️
          </div>
          <div>
            <span className="text-[10px] font-black tracking-widest uppercase bg-amber-500/20 text-amber-300 px-2.5 py-0.5 rounded-full border border-amber-500/30">
              Content Advisory Notice
            </span>
            <h2 className="text-xl font-black text-white mt-0.5 tracking-tight">
              Third-Party Advertisements
            </h2>
          </div>
        </div>

        {/* Highlighted Advisory Box */}
        <div className="bg-amber-500/10 border border-amber-500/20 rounded-2xl p-4 mb-4">
          <p className="text-xs text-amber-200/90 leading-relaxed font-medium">
            <strong className="text-amber-300 font-bold">Important Notice:</strong> Advertisements shown on this platform are provided by independent <span className="underline decoration-amber-400 font-bold">third-party ad networks</span> to support free game and bot server hosting.
          </p>
          <p className="text-xs text-rose-300/90 leading-relaxed font-semibold mt-2">
            🔞 Because ads are served by external networks, they may occasionally contain <span className="underline decoration-rose-400 font-bold">adult (18+), dating, mature, or sensitive content</span>.
          </p>
        </div>

        {/* Advisory Bullet Points */}
        <div className="space-y-2.5 mb-6 text-xs text-zinc-300">
          <div className="flex items-start gap-2">
            <span className="text-amber-400 mt-0.5">🌐</span>
            <span>
              <strong className="text-white">External Delivery:</strong> Blackflame Studio does not host, control, or endorse specific ad content shown by third-party CPM networks.
            </span>
          </div>
          <div className="flex items-start gap-2">
            <span className="text-rose-400 mt-0.5">🔞</span>
            <span>
              <strong className="text-white">Mature Material Warning:</strong> When clicking &quot;Watch Ad&quot; to earn free coins, ad popups/tabs may display mature 18+ content.
            </span>
          </div>
          <div className="flex items-start gap-2">
            <span className="text-indigo-400 mt-0.5">🛡️</span>
            <span>
              <strong className="text-white">User Discretion:</strong> If you are a minor or prefer not to see mature advertisements, please exercise caution when interacting with ad links.
            </span>
          </div>
        </div>

        {/* Confirmation Checkbox */}
        <label className="flex items-center gap-3 p-3 bg-white/5 border border-white/10 rounded-xl cursor-pointer hover:bg-white/10 transition mb-5">
          <input
            type="checkbox"
            checked={hasAgreed}
            onChange={(e) => setHasAgreed(e.target.checked)}
            className="w-4 h-4 rounded text-amber-500 focus:ring-amber-500 border-white/20 bg-black cursor-pointer"
          />
          <span className="text-xs text-zinc-200 font-medium select-none">
            I understand that ads are served by 3rd parties and may contain adult/18+ material.
          </span>
        </label>

        {/* Action Button */}
        <button
          onClick={handleAccept}
          disabled={!hasAgreed}
          className={`w-full py-3.5 px-4 rounded-xl font-black text-sm tracking-wide transition-all shadow-lg flex items-center justify-center gap-2 ${
            hasAgreed
              ? "bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-white shadow-amber-500/20 hover:scale-[1.01] active:scale-[0.99] cursor-pointer"
              : "bg-white/10 text-zinc-500 cursor-not-allowed border border-white/5"
          }`}
        >
          <span>I Understand & Continue</span>
          <span>→</span>
        </button>

        <p className="text-[10px] text-zinc-500 text-center mt-3 font-medium">
          Blackflame Studio • Free Community Infrastructure
        </p>
      </div>
    </div>
  );
}
