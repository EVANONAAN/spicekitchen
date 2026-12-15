'use client';

export function CafeBackground() {
  return (
    <div
      aria-hidden="true"
      className="no-print pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Real looping tea-pouring video background */}
      <video
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        poster="/videos/cafe-poster.jpg"
        className="h-full w-full object-cover opacity-100"
      >
        <source src="/videos/cafe-bg.mp4" type="video/mp4" />
      </video>

      {/* Soft SpiceJet-tinted frosted veil for crisp readability across Kiosk, POS & Admin */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#1B1112]/25 via-[#FFF8F6]/75 to-[#FFF8F6]/88" />
    </div>
  );
}
