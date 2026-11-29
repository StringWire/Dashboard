'use client';
import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME || "Blackflame Studio";
const MANAGED_BY = process.env.NEXT_PUBLIC_MANAGED_BY || "String Wire Gamer";

function LoginCard() {
  const searchParams = useSearchParams();
  const error = searchParams.get("error");
  const isGuildError = error === "MustJoinDiscord" || error === "AccessDenied";

  const [hasAgreedToAds, setHasAgreedToAds] = useState(false);
  const [showWarningError, setShowWarningError] = useState(false);

  const handleLogin = async () => {
    if (!hasAgreedToAds) {
      setShowWarningError(true);
      return;
    }

    try {
      sessionStorage.setItem("bf_ad_notice_acknowledged", "true");
      localStorage.setItem("bf_ad_notice_acknowledged_date", Date.now().toString());
    } catch (e) {}

    const fingerprintData = [
      navigator.userAgent,
      screen.width + "x" + screen.height,
      new Date().getTimezoneOffset(),
      navigator.language
    ].join('|');
    
    const browserHash = btoa(fingerprintData);

    signIn('discord', { 
      callbackUrl: '/dashboard' 
    }, { 
      browserHash
    });
  };

  return (
    <main className="relative z-10 flex flex-col items-center p-8 sm:p-12 rounded-3xl bg-white/[0.03] border border-white/10 backdrop-blur-2xl shadow-2xl max-w-md w-full text-center">
      <div className="mb-6 p-4 bg-white/5 rounded-2xl border border-white/10">
        <h2 className="text-sm font-black tracking-[0.3em] text-blue-400 uppercase">System Node</h2>
      </div>

      <h1 className="text-4xl sm:text-5xl font-bold tracking-tighter mb-4">
        {SITE_NAME.toUpperCase()}<span className="text-blue-500">.</span>
      </h1>
      
      <p className="text-zinc-400 leading-relaxed mb-6 text-sm">
        Professional hosting infrastructure. <br/>
        Secure your session to continue.
      </p>

      {/* DISCORD GATEKEEPER ERROR BANNER */}
      {isGuildError && (
        <div className="mb-6 p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-left w-full animate-shake">
          <div className="flex items-center gap-2 text-red-400 font-bold text-sm mb-1.5">
            <span className="text-base">⚠️</span>
            <span>Discord Server Required</span>
          </div>
          <p className="text-xs text-zinc-300 leading-relaxed mb-3">
            You must be a member of the official {SITE_NAME} Discord server before logging in!
          </p>
          <a
            href={process.env.NEXT_PUBLIC_DISCORD_INVITE_URL || "https://discord.gg/"}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 w-full py-2.5 px-3 bg-[#5865F2] hover:bg-[#4752C4] text-white rounded-xl text-xs font-bold transition shadow-lg shadow-indigo-500/25"
          >
            <span>👉</span>
            <span>Join Our Discord Server</span>
          </a>
        </div>
      )}

      {/* MANDATORY 18+ THIRD-PARTY ADS CHECKMARK AGREEMENT */}
      <div className={`w-full mb-5 p-4 rounded-2xl text-left transition-all duration-200 border ${
        showWarningError && !hasAgreedToAds
          ? "bg-red-500/15 border-red-500/60 shadow-lg shadow-red-500/20 animate-shake"
          : hasAgreedToAds
            ? "bg-amber-500/10 border-amber-500/40 shadow-md shadow-amber-500/10"
            : "bg-white/[0.04] border-white/10 hover:border-amber-500/30"
      }`}>
        <div className="flex items-center gap-2 text-amber-400 font-bold text-xs mb-1.5">
          <span className="text-sm">🔞</span>
          <span className="uppercase tracking-wider">Third-Party Ads & 18+ Advisory</span>
        </div>
        
        <p className="text-[11px] text-zinc-300 leading-relaxed mb-3">
          Advertisements on this platform are shown by external 3rd-party networks to keep hosting free. <strong className="text-amber-300">Ads may contain adult (18+), dating, or mature content.</strong>
        </p>

        {/* The Mandatory Checkbox */}
        <label className="flex items-start gap-3 p-2.5 bg-black/40 rounded-xl cursor-pointer border border-white/10 hover:border-white/20 transition select-none">
          <input
            type="checkbox"
            id="adAgreementCheckbox"
            checked={hasAgreedToAds}
            onChange={(e) => {
              setHasAgreedToAds(e.target.checked);
              if (e.target.checked) setShowWarningError(false);
            }}
            className="w-4 h-4 mt-0.5 rounded text-amber-500 focus:ring-amber-500 border-white/30 bg-zinc-900 cursor-pointer accent-amber-500"
          />
          <span className="text-xs text-white font-medium leading-snug">
            I understand ads are shown by 3rd parties and may contain adult / 18+ content.
          </span>
        </label>

        {showWarningError && !hasAgreedToAds && (
          <p className="text-[11px] text-red-400 font-bold mt-2 flex items-center gap-1">
            <span>⚠️</span>
            <span>You must check the box above before you can log in!</span>
          </p>
        )}
      </div>

      {/* LOGIN BUTTON (LOCKED UNTIL CHECKED) */}
      <button
        type="button"
        id="loginButton"
        onClick={handleLogin}
        disabled={!hasAgreedToAds}
        className={`group relative flex h-14 w-full items-center justify-center gap-3 rounded-xl font-bold text-white transition-all shadow-lg ${
          hasAgreedToAds
            ? "bg-[#5865F2] hover:bg-[#4752C4] hover:scale-[1.02] active:scale-[0.98] shadow-indigo-500/25 cursor-pointer opacity-100"
            : "bg-[#5865F2]/40 border border-white/5 opacity-50 cursor-not-allowed"
        }`}
      >
        <span className="text-base sm:text-lg">
          {hasAgreedToAds ? "Login with Discord" : "Check Box Above to Login"}
        </span>
        {hasAgreedToAds && (
          <div className="absolute inset-0 rounded-xl bg-white/20 opacity-0 group-hover:opacity-100 transition-opacity"></div>
        )}
      </button>

      <div className="mt-8 flex flex-col gap-2">
        <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-medium">
          Managed by {MANAGED_BY}
        </p>
      </div>
    </main>
  );
}

export default function Home() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#050505] font-sans text-white overflow-hidden p-4">
      {/* Background Neon Glows */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-blue-600/20 rounded-full blur-[120px] animate-pulse"></div>
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-purple-600/20 rounded-full blur-[120px] animate-pulse"></div>

      <Suspense fallback={
        <div className="text-zinc-500 text-sm font-bold">Loading {SITE_NAME}...</div>
      }>
        <LoginCard />
      </Suspense>
    </div>
  );
}
