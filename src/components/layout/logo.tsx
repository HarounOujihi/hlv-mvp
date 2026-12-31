import { useId } from "react";
import { cn } from "@/lib/utils";

/** HLV mark: a wave over a sun — sea + hospitality. */
export function Logo({ className }: { className?: string }) {
  // Unique per instance: a duplicate id inside a hidden (display:none) copy would blank the gradient.
  const gid = useId();
  return (
    <svg viewBox="0 0 48 48" className={cn("size-9", className)} aria-hidden>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#36b6b1" />
          <stop offset="1" stopColor="#0f7b7b" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="14" fill={`url(#${gid})`} />
      <circle cx="31" cy="17" r="6" fill="#fda181" />
      <path d="M8 30c4-4 8-4 12 0s8 4 12 0 6-3 8-1.5V40H8z" fill="#fff" opacity=".95" />
      <path d="M8 25c4-4 8-4 12 0s8 4 12 0 6-3 8-1.5" stroke="#fff" strokeWidth="2.5" fill="none" strokeLinecap="round" opacity=".55" />
    </svg>
  );
}

export function Wordmark({ className, light }: { className?: string; light?: boolean }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <Logo />
      <span className="flex flex-col leading-none">
        <span className={cn("text-lg font-extrabold tracking-tight", light ? "text-white" : "text-ink-900")}>HLV</span>
        <span className={cn("text-[10px] font-semibold uppercase tracking-[0.18em]", light ? "text-white/60" : "text-ink-400")}>Hammamet · Sousse</span>
      </span>
    </span>
  );
}
