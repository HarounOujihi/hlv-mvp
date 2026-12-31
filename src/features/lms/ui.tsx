"use client";

import {
  BookOpen, ChefHat, ClipboardCheck, ConciergeBell, FileText, Handshake, Languages, MonitorPlay, PenLine, PlayCircle, ShieldCheck, Star,
  Table, Users, type LucideIcon,
} from "lucide-react";
import Markdown, { type Components } from "react-markdown";
import type { ReactNode } from "react";
import { useTranslations } from "use-intl";
import { Badge } from "@/components/ui/badge";
import { useCollection } from "@/data/store";
import type { Course, LessonType } from "@/domain/types";
import { cn } from "@/lib/utils";

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  "concierge-bell": ConciergeBell,
  "chef-hat": ChefHat,
  "shield-check": ShieldCheck,
  languages: Languages,
  table: Table,
  users: Users,
  handshake: Handshake,
};

/** Course cover: category-coloured gradient with its icon and code (covers are gradient keys in the MVP). */
export function CourseCover({ course, className, compact }: { course: Course; className?: string; compact?: boolean }) {
  const categories = useCollection("categories");
  const cat = categories[course.categoryId];
  const color = cat?.color ?? "#0f7b7b";
  const Icon = (cat && CATEGORY_ICONS[cat.icon]) || BookOpen;
  return (
    <div
      className={cn("relative isolate flex shrink-0 overflow-hidden rounded-2xl text-white", compact ? "size-12 items-center justify-center" : "h-28 flex-col justify-between p-3", className)}
      style={{ background: `linear-gradient(135deg, ${color}, color-mix(in oklab, ${color} 55%, #0e1116))` }}
      aria-hidden
    >
      <span className="absolute -end-6 -top-6 -z-10 size-24 rounded-full bg-white/10" />
      <span className="absolute -bottom-10 end-6 -z-10 size-20 rounded-full bg-white/10" />
      {compact ? (
        <Icon className="size-5" />
      ) : (
        <>
          <Icon className="size-6 opacity-90" />
          <span dir="ltr" className="self-start rounded-md bg-black/20 px-1.5 py-0.5 text-[11px] font-bold tracking-wide">
            {course.code}
          </span>
        </>
      )}
    </div>
  );
}

const LESSON_ICONS: Record<LessonType, LucideIcon> = {
  video: PlayCircle,
  pdf: FileText,
  article: BookOpen,
  quiz: ClipboardCheck,
  assignment: PenLine,
  live: MonitorPlay,
  in_person: Users,
};

export function LessonIcon({ type, className }: { type: LessonType; className?: string }) {
  const Icon = LESSON_ICONS[type];
  return <Icon className={className} />;
}

/** Wraps lesson content: FR fallback inside another UI language gets a badge + `lang="fr" dir="ltr"`. */
export function ContentBlock({ fallback, children, className }: { fallback: boolean; children: ReactNode; className?: string }) {
  const t = useTranslations("common");
  return (
    <div className={className}>
      {fallback && (
        <Badge tone="warning" className="mb-3">
          <Languages className="size-3.5" />
          {t("contentFallback")}
        </Badge>
      )}
      <div lang={fallback ? "fr" : undefined} dir={fallback ? "ltr" : undefined}>
        {children}
      </div>
    </div>
  );
}

const MD: Components = {
  h1: ({ children }) => <h2 className="mb-3 mt-6 text-xl font-bold text-ink-900 first:mt-0">{children}</h2>,
  h2: ({ children }) => <h2 className="mb-3 mt-6 text-xl font-bold text-ink-900 first:mt-0">{children}</h2>,
  h3: ({ children }) => <h3 className="mb-2 mt-5 text-base font-semibold text-brand-800">{children}</h3>,
  p: ({ children }) => <p className="my-3 leading-relaxed text-ink-700">{children}</p>,
  ul: ({ children }) => <ul className="my-3 flex list-disc flex-col gap-1.5 ps-5 text-ink-700 marker:text-brand-500">{children}</ul>,
  ol: ({ children }) => <ol className="my-3 flex list-decimal flex-col gap-1.5 ps-5 text-ink-700 marker:font-semibold marker:text-brand-600">{children}</ol>,
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold text-ink-900">{children}</strong>,
  em: ({ children }) => <em className="text-ink-800">{children}</em>,
  blockquote: ({ children }) => <blockquote className="my-4 rounded-e-xl border-s-4 border-accent-400 bg-accent-50/60 px-4 py-2 text-ink-700">{children}</blockquote>,
  a: ({ children, href }) => (
    <a href={href} className="font-medium text-brand-700 underline underline-offset-2" target="_blank" rel="noreferrer">
      {children}
    </a>
  ),
  code: ({ children }) => <code className="rounded bg-ink-100 px-1 py-0.5 text-[0.9em]">{children}</code>,
  table: ({ children }) => (
    <div className="my-4 overflow-x-auto rounded-xl ring-1 ring-ink-200">
      <table className="w-full text-sm">{children}</table>
    </div>
  ),
  th: ({ children }) => <th className="bg-ink-50 px-3 py-2 text-start font-semibold">{children}</th>,
  td: ({ children }) => <td className="border-t border-ink-100 px-3 py-2">{children}</td>,
};

export function MarkdownView({ markdown }: { markdown: string }) {
  return (
    <div className="text-[15px] sm:text-base">
      <Markdown components={MD}>{markdown}</Markdown>
    </div>
  );
}

/** 1–5 stars (input when `onChange` is given). */
export function Stars({ value, onChange, label, size = "md" }: { value: number; onChange?: (v: number) => void; label?: string; size?: "sm" | "md" }) {
  const cls = size === "sm" ? "size-4" : "size-8";
  return (
    <div className="flex items-center gap-1" role={onChange ? "radiogroup" : "img"} aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => {
        const on = n <= Math.round(value);
        const star = <Star className={cn(cls, on ? "fill-amber-400 text-amber-400" : "text-ink-200")} />;
        return onChange ? (
          <button key={n} type="button" role="radio" aria-checked={n === value} aria-label={String(n)} onClick={() => onChange(n)} className="flex size-11 items-center justify-center rounded-xl transition active:scale-90">
            {star}
          </button>
        ) : (
          <span key={n}>{star}</span>
        );
      })}
    </div>
  );
}
