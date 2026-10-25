"use client";
import { useState, useEffect, useRef } from "react";
import { startAdWatch, cancelAdWatch, verifyAndRewardAdWatch } from "../dashboard/ad-actions";

export default function AdButton({ adLink, adCoins }: { adLink: string, adCoins: number }) {
  const [status, setStatus] = useState<"idle" | "watching" | "ready" | "verifying" | "success">("idle");
  const [timeLeft, setTimeLeft] = useState<number>(30);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  
  // Reference to the opened ad tab/window
  const adWindowRef = useRef<Window | null>(null);

  // Monitor ad window open state and countdown
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;

    if (status === "watching") {
      interval = setInterval(() => {
        const win = adWindowRef.current;

        // ANTI-CHEAT CHECK: If the user closed the ad tab before 30 seconds
        if (!win || win.closed) {
          if (interval) clearInterval(interval);
          setStatus("idle");
          setErrorMsg("❌ You closed the ad tab too early! You must keep the ad tab open for the full 30 seconds.");
          cancelAdWatch();
          adWindowRef.current = null;
          return;
        }

        setTimeLeft((prev) => {
          if (prev <= 1) {
            setStatus("ready");
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [status]);

  const handleStartWatch = async () => {
    setErrorMsg(null);

    if (!adLink || adLink.trim() === "") {
      alert("⚠️ The Admin has not configured an Ad Link yet in the Admin panel!");
      return;
    }

    // Try to open ad tab
    const win = window.open(adLink, "_blank");
    if (!win || win.closed || typeof win.closed === "undefined") {
      setErrorMsg("⚠️ Popup was blocked by your browser! Please allow popups for this site so the ad can open.");
      return;
    }

    adWindowRef.current = win;

    // Call server to record start timestamp
    const res = await startAdWatch();
    if (res.error) {
      setErrorMsg(res.error);
      try { win.close(); } catch (e) {}
      adWindowRef.current = null;
      return;
    }

    setTimeLeft(30);
    setStatus("watching");
  };

  const handleVerify = async () => {
    setErrorMsg(null);

    // Final check: did user close the ad window before clicking verify?
    const win = adWindowRef.current;
    if (win && win.closed) {
      // User kept it open for 30s, but let's check if the server approves the elapsed time
    }

    setStatus("verifying");

    const res = await verifyAndRewardAdWatch();
    if (res.error) {
      setErrorMsg(res.error);
      setStatus("ready");
      return;
    }

    // Optionally close the ad window for the user once reward is verified
    try {
      if (adWindowRef.current && !adWindowRef.current.closed) {
        adWindowRef.current.close();
      }
    } catch (e) {
      // Cross-origin close may be ignored by some browsers, which is fine
    }
    adWindowRef.current = null;

    setStatus("success");

    setTimeout(() => {
      window.location.reload();
    }, 1500);
  };

  if (status === "success") {
    return (
      <div className="mt-4 w-full bg-green-500/20 border border-green-500/40 py-2.5 px-4 rounded-xl text-center text-sm font-bold text-green-300 animate-pulse">
        🎉 +{adCoins} Coins Verified & Added!
      </div>
    );
  }

  if (status === "verifying") {
    return (
      <button disabled className="mt-4 w-full bg-indigo-600/30 border border-indigo-500/40 py-2.5 rounded-xl text-sm text-indigo-300 font-bold cursor-not-allowed flex items-center justify-center gap-2">
        <svg className="animate-spin h-4 w-4 text-indigo-400" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
        </svg>
        Verifying Ad Visit with Server...
      </button>
    );
  }

  if (status === "ready") {
    return (
      <div className="space-y-2 mt-4">
        {errorMsg && (
          <div className="p-2 bg-red-500/10 border border-red-500/20 rounded-lg text-xs text-red-400 text-center font-medium">
            {errorMsg}
          </div>
        )}
        <button
          onClick={handleVerify}
          className="w-full bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-400 hover:to-green-500 text-white font-extrabold py-2.5 px-4 rounded-xl text-sm shadow-lg shadow-green-500/20 transition-all transform hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-2 animate-bounce"
        >
          <span>✅</span>
          <span>Verify & Claim (+{adCoins} Coins)</span>
        </button>
      </div>
    );
  }

  if (status === "watching") {
    const progressPercent = Math.round(((30 - timeLeft) / 30) * 100);
    return (
      <div className="mt-4 space-y-2">
        <div className="w-full bg-black/60 border border-amber-500/30 p-2.5 rounded-xl text-center">
          <div className="flex items-center justify-between text-xs text-amber-300 font-bold mb-1.5 px-1">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-green-400 animate-ping"></span>
              Ad Tab Open
            </span>
            <span className="font-mono bg-amber-500/20 px-2 py-0.5 rounded text-amber-200">{timeLeft}s remaining</span>
          </div>
          <div className="w-full bg-white/10 rounded-full h-1.5 overflow-hidden">
            <div 
              className="bg-amber-400 h-1.5 rounded-full transition-all duration-1000 ease-linear"
              style={{ width: `${progressPercent}%` }}
            ></div>
          </div>
          <p className="text-[11px] text-amber-200/80 mt-1.5 font-medium">
            ⚠️ Do NOT close the ad tab! If you close it early, reward is cancelled.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2 mt-4">
      {errorMsg && (
        <div className="p-2.5 bg-red-500/10 border border-red-500/20 rounded-xl text-xs text-red-400 text-center font-medium leading-relaxed">
          {errorMsg}
        </div>
      )}
      <button
        onClick={handleStartWatch}
        className="w-full bg-green-500/10 hover:bg-green-500/20 border border-green-500/20 py-2.5 rounded-xl text-sm transition shadow-lg text-green-400 font-bold hover:shadow-green-500/10 hover:border-green-500/40 active:scale-[0.99]"
      >
        Watch Ad (+{adCoins} Coins)
      </button>
      <div className="text-center">
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent("open-ad-notice"))}
          className="text-[10px] text-amber-400/80 hover:text-amber-300 underline font-medium cursor-pointer transition"
        >
          🔞 3rd-Party Ads Notice (May contain 18+ content)
        </button>
      </div>
    </div>
  );
}
