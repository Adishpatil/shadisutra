"use client";

/**
 * AmbientGradientBackground / ReactiveBackground
 * A subtle, continuously moving ambient gradient background using the Royal Navy & Gold palette:
 * - Royal Navy: #1B2A4A
 * - Gold Accent: #C9A227
 * - Soft Panel: #ECE5D3
 * - Ivory Base: #FBF8F1
 *
 * Uses large, blurred radial layers with 20s-26s slow, organic drift cycles.
 * Pure CSS GPU-accelerated transforms, zero layout shift, respects prefers-reduced-motion.
 */
export function ReactiveBackground() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none -z-10 overflow-hidden select-none"
    >
      <div className="ambient-orb ambient-orb-1" />
      <div className="ambient-orb ambient-orb-2" />
      <div className="ambient-orb ambient-orb-3" />
    </div>
  );
}
