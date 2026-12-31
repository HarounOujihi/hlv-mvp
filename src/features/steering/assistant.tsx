"use client";

import { Bot, MessageSquarePlus, SendHorizontal, ShieldCheck, Sparkles, UserRound } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { EmptyState, PageHeader } from "@/components/common/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useUser } from "@/data/auth";
import { useCollection } from "@/data/store";
import { INTENTS, insightProvider, type AssistantAnswer, type Intent, type InsightContext } from "@/domain/rules/insights";
import { monthPeriod } from "@/domain/rules/kpi";
import { monthOf } from "@/lib/dates";
import { useFmt, useL, useTranslations } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ConfidenceBadge, InsightCard, useInsightContext, useRefText } from "./insight-ui";
import { useDemoToday } from "./period";

type Message =
  | { id: number; role: "user"; text: string }
  | { id: number; role: "assistant"; answer: AssistantAnswer; at: number };

export function AssistantPage() {
  const t = useTranslations("assistant");
  const f = useFmt();
  const user = useUser();
  const { now, asOf } = useDemoToday();
  const month = monthOf(asOf);
  const period = useMemo(() => monthPeriod(month), [month]);
  const ctx = useInsightContext(period, asOf);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const nextId = useRef(1);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messages.length) endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  if (!ctx) return <EmptyState icon={<Bot />} title={t("noScope")} />;

  const ask = (text: string, intent?: Intent) => {
    const q = text.trim();
    if (!q) return;
    const answer = intent ? insightProvider.answerIntent(ctx, intent) : insightProvider.answer(ctx, q);
    const id = nextId.current;
    nextId.current += 2;
    setMessages((m) => [...m, { id, role: "user", text: q }, { id: id + 1, role: "assistant", answer, at: now }]);
    setDraft("");
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    ask(draft);
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col">
      <PageHeader
        eyebrow={
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="size-3.5" />
            {t("assistantName")}
          </span>
        }
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          messages.length > 0 && (
            <Button variant="secondary" size="sm" onClick={() => setMessages([])}>
              <MessageSquarePlus />
              {t("newChat")}
            </Button>
          )
        }
      />

      <div className="mb-4 flex items-start gap-3 rounded-2xl bg-violet-50 px-4 py-3 text-sm text-violet-900 ring-1 ring-inset ring-violet-200">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-violet-600" />
        <div>
          <p className="font-semibold">{t("disclaimer")}</p>
          <p className="text-violet-800/80">{t("readOnly")}</p>
        </div>
      </div>

      <ol className="flex flex-col gap-4 pb-4" aria-live="polite">
        <li className="flex animate-fade-in gap-3">
          <BotAvatar />
          <div className="min-w-0 flex-1 rounded-2xl rounded-ss-md bg-white p-4 text-sm text-ink-700 shadow-card ring-1 ring-ink-100">
            {t("welcome", { name: user.fullName.split(" ")[0] ?? user.fullName, month: f.monthYear(month) })}
          </div>
        </li>
        {messages.map((m) =>
          m.role === "user" ? (
            <li key={m.id} className="flex animate-slide-up justify-end gap-3">
              <div className="max-w-[85%] rounded-2xl rounded-se-md bg-brand-600 px-4 py-2.5 text-sm text-white shadow-sm" dir="auto">
                {m.text}
              </div>
              <span className="hidden size-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700 sm:flex" aria-label={t("you")}>
                <UserRound className="size-4" />
              </span>
            </li>
          ) : (
            <li key={m.id} className="flex animate-slide-up gap-3">
              <BotAvatar />
              <AnswerBubble answer={m.answer} at={m.at} ctx={ctx} />
            </li>
          ),
        )}
      </ol>
      <div ref={endRef} />

      <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-10 -mx-4 border-t border-ink-100 bg-sand-100/95 px-4 pb-3 pt-3 backdrop-blur lg:bottom-0 lg:mx-0 lg:rounded-t-2xl lg:px-0">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-500">{t("suggestions")}</p>
        <div className="scrollbar-none -mx-4 mb-3 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-wrap lg:px-0">
          {INTENTS.map((intent) => (
            <button
              key={intent}
              type="button"
              onClick={() => ask(t(`prompts.${intent}`), intent)}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-white px-4 text-sm font-medium text-ink-700 shadow-soft ring-1 ring-inset ring-ink-200 transition hover:bg-brand-50 hover:text-brand-700 active:scale-[0.98]"
            >
              {t(`prompts.${intent}`)}
            </button>
          ))}
        </div>
        <form onSubmit={submit} className="flex items-center gap-2">
          <Input
            dir="auto"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t("inputPlaceholder")}
            aria-label={t("inputLabel")}
            className="h-12 flex-1 rounded-2xl"
            enterKeyHint="send"
          />
          <Button type="submit" size="icon" className="size-12 rounded-2xl" disabled={!draft.trim()} aria-label={t("send")}>
            <SendHorizontal className="rtl:-scale-x-100" />
          </Button>
        </form>
      </div>
    </div>
  );
}

function BotAvatar() {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-violet-500 to-brand-500 text-white shadow-soft">
      <Sparkles className="size-4" />
    </span>
  );
}

function AnswerBubble({ answer, at, ctx }: { answer: AssistantAnswer; at: number; ctx: InsightContext }) {
  const t = useTranslations("assistant");
  const tc = useTranslations("common.labels");
  const text = useRefText();
  const f = useFmt();
  const l = useL();
  const sites = useCollection("sites");
  const scope =
    ctx.sites === "all"
      ? tc("allSites")
      : [...ctx.sites]
          .map((id) => l(sites[id]?.name))
          .filter(Boolean)
          .join(", ");
  return (
    <div className="min-w-0 flex-1">
      <div className="rounded-2xl rounded-ss-md bg-white p-4 shadow-card ring-1 ring-ink-100">
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <Badge tone="violet">{t("intentDetected", { intent: t(`intents.${answer.intent ?? "unknown"}`) })}</Badge>
          {answer.intent && <ConfidenceBadge value={answer.confidence} />}
        </div>
        <div className="flex flex-col gap-1.5 text-sm text-ink-700">
          {answer.paragraphs.map((p, i) => (
            <p key={i} className={cn(i === answer.paragraphs.length - 1 && answer.insights.length > 0 && "font-medium text-ink-900")}>
              {text(p)}
            </p>
          ))}
        </div>
      </div>
      {answer.insights.length > 0 && (
        <div className="mt-2.5 flex flex-col gap-2.5">
          {answer.insights.map((i) => (
            <InsightCard key={i.id} insight={i} />
          ))}
        </div>
      )}
      <p className="mt-2 px-1 text-xs text-ink-400">{t("footer", { date: f.dateTime(at), scope })}</p>
    </div>
  );
}
