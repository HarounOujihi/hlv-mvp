"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { useUser } from "@/data/auth";
import { useCollection } from "@/data/store";
import { useMessageRef } from "@/lib/i18n";
import { showSystemNotification } from "@/lib/platform";
import { installDemoApi } from "./demo";
import { installScheduler } from "./scheduler";

/**
 * Live delivery (plans/15 §4): every notification created for the signed-in account after
 * this tab opened pops up as a toast, plus a system notification when the tab is hidden.
 * Fed by the shared store, so writes from other tabs (cross-tab sync) pop up too.
 */
export function NotificationCenter() {
  const user = useUser();
  const notifications = useCollection("notifications");
  const render = useMessageRef();
  const router = useRouter();
  const t = useTranslations("comms.center");
  const seen = useRef<Set<string> | null>(null);
  const seenFor = useRef<string | null>(null);

  useEffect(() => installScheduler(), []);
  useEffect(() => installDemoApi(), []);

  useEffect(() => {
    const mine = Object.values(notifications).filter((n) => n.userId === user.id);
    // First pass (or account switch): remember what already exists, show nothing.
    if (!seen.current || seenFor.current !== user.id) {
      seen.current = new Set(mine.map((n) => n.id));
      seenFor.current = user.id;
      return;
    }
    const fresh = mine.filter((n) => !seen.current?.has(n.id));
    for (const n of fresh) seen.current.add(n.id);
    const unread = fresh.filter((n) => !n.read).slice(-3);
    for (const n of unread) {
      const title = render(n.title);
      const body = render(n.body);
      const open = () => router.push(n.link);
      const show = n.severity === "critical" ? toast.error : n.severity === "warning" ? toast.warning : toast.info;
      show(title, { id: n.id, description: body, duration: 7000, action: { label: t("open"), onClick: open } });
      if (document.hidden) showSystemNotification(title, body, n.id, open);
    }
  }, [notifications, user.id, render, router, t]);

  return null;
}
