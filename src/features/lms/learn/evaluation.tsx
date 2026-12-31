"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { useUser } from "@/data/auth";
import type { Enrollment, Evaluation } from "@/domain/types";
import { submitEvaluation } from "../actions";
import { Stars } from "../ui";

const CRITERIA = ["content", "trainer", "organisation", "overall"] as const;

/** Satisfaction form (1–5 stars per criterion + comment), one per enrolment. */
export function EvaluationSheet({ open, onOpenChange, enrollment }: { open: boolean; onOpenChange: (o: boolean) => void; enrollment: Enrollment }) {
  const t = useTranslations("lms.learn.evaluation");
  const tc = useTranslations("common.actions");
  const user = useUser();
  const [ratings, setRatings] = useState<Evaluation["ratings"]>({ content: 0, trainer: 0, organisation: 0, overall: 0 });
  const [comment, setComment] = useState("");
  const complete = CRITERIA.every((c) => ratings[c] > 0);

  const submit = () => {
    if (!complete) return;
    const r = submitEvaluation(user, enrollment, ratings, comment);
    if (!r.ok) return toast.error(t("forbidden"));
    toast.success(t("thanks"));
    onOpenChange(false);
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("title")}
      description={t("subtitle")}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {tc("cancel")}
          </Button>
          <Button onClick={submit} disabled={!complete}>
            {t("submit")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {CRITERIA.map((c) => (
          <div key={c} className="flex flex-col gap-1">
            <span className="text-sm font-medium text-ink-700">{t(`criteria.${c}`)}</span>
            <Stars value={ratings[c]} onChange={(v) => setRatings({ ...ratings, [c]: v })} label={t(`criteria.${c}`)} />
          </div>
        ))}
        <Field label={t("comment")} htmlFor="eval-comment">
          <Textarea id="eval-comment" value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t("commentPlaceholder")} />
        </Field>
      </div>
    </Sheet>
  );
}
