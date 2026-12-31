"use client";

import type { Draft } from "immer";
import { recipients } from "@/domain/rules/audience";
import type { Announcement, DB, Id } from "@/domain/types";
import { appendNotification } from "@/data/actions";

/**
 * Publish inside a commit/mutate recipe: status, publishedAt and one notification per
 * recipient (the author excluded). Used by the composer, the scheduler and the demo API.
 */
export function publishInDraft(draft: Draft<DB>, annId: Id, at: string): number {
  const ann = draft.announcements[annId];
  if (!ann) return 0;
  ann.status = "published";
  ann.publishedAt = at;
  ann.scheduledFor = undefined;
  const author = draft.users[ann.authorId];
  const urgent = ann.category === "urgent" || ann.priority === "important";
  // `recipients` only reads the draft (immer drafts are readable as plain objects).
  const list = recipients(draft as unknown as DB, ann.audience as Announcement["audience"]).filter((u) => u.id !== ann.authorId);
  for (const u of list) {
    appendNotification(draft, {
      userId: u.id,
      type: "announcement",
      title: { key: urgent ? "comms.notif.announcementUrgentTitle" : "comms.notif.announcementTitle", params: { author: author?.fullName ?? "HLV" } },
      body: { key: "comms.notif.announcementBody", params: { title: { ...ann.title } } },
      link: `/news/view/?id=${annId}`,
      severity: ann.category === "urgent" ? "critical" : urgent ? "warning" : "info",
    });
  }
  return list.length;
}
