"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { Checkbox, Segmented, Switch } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/sheet";
import { LocalizedTextInput } from "@/components/common/controls";
import { newId } from "@/data/actions";
import type { Lesson, LessonType, Locale, Question, Quiz } from "@/domain/types";
import { useEnum, useTranslations } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import arTraining from "@/messages/ar/training.json";
import enTraining from "@/messages/en/training.json";
import frTraining from "@/messages/fr/training.json";
import { defaultContent, lessonText, PDF_ASSETS, POSTER_ASSET, VIDEO_ASSETS, withLessonText } from "./model";

export const LESSON_TYPES: LessonType[] = ["article", "video", "pdf", "quiz", "assignment", "live", "in_person"];

/** Edits one lesson (and its quiz) on a copy; `onSave` hands both back to the course editor. */
export function LessonEditorSheet({ lesson, quiz, onSave, onClose }: { lesson: Lesson; quiz: Quiz | undefined; onSave: (lesson: Lesson, quiz: Quiz | undefined) => void; onClose: () => void }) {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const te = useEnum();
  const [draft, setDraft] = useState(lesson);
  const [q, setQ] = useState<Quiz | undefined>(quiz);
  const body = lessonText(draft);

  const changeType = (type: LessonType) => {
    const quizId = q?.id ?? newId("quz");
    setDraft((d) => ({ ...d, type, content: defaultContent(type, quizId), translations: undefined }));
    if (type === "quiz" && !q) setQ({ id: quizId, courseId: lesson.courseId, title: { ...draft.title }, passingScore: 70, attemptsAllowed: 3, questions: [] });
  };

  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={t("editor.lessonTitle")}
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tc("actions.cancel")}
          </Button>
          <Button
            disabled={!draft.title.fr.trim()}
            onClick={() => {
              onSave(draft, draft.type === "quiz" ? q : undefined);
              onClose();
            }}
          >
            {tc("actions.apply")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <LocalizedTextInput label={t("editor.lessonName")} required value={draft.title} onChange={(title) => setDraft((d) => ({ ...d, title }))} />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label={tc("labels.type")} className="col-span-2 sm:col-span-1">
            <Select value={draft.type} onChange={(e) => changeType(e.target.value as LessonType)}>
              {LESSON_TYPES.map((x) => (
                <option key={x} value={x}>
                  {te("lessonType", x)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("editor.duration")}>
            <Input type="number" inputMode="numeric" dir="ltr" min={1} value={draft.durationMin} onChange={(e) => setDraft((d) => ({ ...d, durationMin: Math.max(1, Number(e.target.value)) }))} />
          </Field>
          <label className="flex min-h-11 items-center gap-3 self-end text-sm font-medium text-ink-700">
            <Switch checked={draft.required} onCheckedChange={(required) => setDraft((d) => ({ ...d, required }))} />
            {tc("labels.required")}
          </label>
        </div>

        {draft.content.kind === "video" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("editor.videoAsset")}>
              <Select
                value={VIDEO_ASSETS.includes(draft.content.url) ? draft.content.url : ""}
                onChange={(e) => setDraft((d) => (d.content.kind === "video" ? { ...d, content: { ...d.content, url: e.target.value || d.content.url } } : d))}
              >
                {VIDEO_ASSETS.map((u) => (
                  <option key={u} value={u}>
                    {u.split("/").pop()}
                  </option>
                ))}
                <option value="">{t("editor.customUrl")}</option>
              </Select>
            </Field>
            <Field label={t("editor.url")}>
              <Input type="url" dir="ltr" value={draft.content.url} onChange={(e) => setDraft((d) => (d.content.kind === "video" ? { ...d, content: { ...d.content, url: e.target.value } } : d))} />
            </Field>
            <Field label={t("editor.poster")} className="sm:col-span-2">
              <Input type="url" dir="ltr" value={draft.content.posterUrl ?? POSTER_ASSET} onChange={(e) => setDraft((d) => (d.content.kind === "video" ? { ...d, content: { ...d.content, posterUrl: e.target.value } } : d))} />
            </Field>
          </div>
        )}
        {draft.content.kind === "pdf" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("editor.pdfAsset")}>
              <Select value={draft.content.url} onChange={(e) => setDraft((d) => (d.content.kind === "pdf" ? { ...d, content: { ...d.content, url: e.target.value } } : d))}>
                {PDF_ASSETS.map((a) => (
                  <option key={a.url} value={a.url}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("editor.pages")}>
              <Input type="number" inputMode="numeric" dir="ltr" min={1} value={draft.content.pages} onChange={(e) => setDraft((d) => (d.content.kind === "pdf" ? { ...d, content: { ...d.content, pages: Math.max(1, Number(e.target.value)) } } : d))} />
            </Field>
          </div>
        )}
        {draft.content.kind === "assignment" && (
          <Field label={t("editor.dueOffset")}>
            <Input type="number" inputMode="numeric" dir="ltr" min={0} value={draft.content.dueOffsetDays} onChange={(e) => setDraft((d) => (d.content.kind === "assignment" ? { ...d, content: { ...d.content, dueOffsetDays: Math.max(0, Number(e.target.value)) } } : d))} />
          </Field>
        )}
        {draft.content.kind === "live" && (
          <Field label={t("editor.meetingUrl")}>
            <Input type="url" dir="ltr" value={draft.content.meetingUrl ?? ""} onChange={(e) => setDraft((d) => (d.content.kind === "live" ? { ...d, content: { ...d.content, meetingUrl: e.target.value || undefined } } : d))} />
          </Field>
        )}
        {body && (
          <>
            <LocalizedTextInput
              label={draft.type === "article" ? t("editor.markdown") : draft.type === "video" ? t("editor.transcript") : draft.type === "assignment" ? t("editor.instructions") : t("editor.note")}
              multiline
              required={draft.type !== "video"}
              value={body}
              onChange={(text) => setDraft((d) => withLessonText(d, text))}
            />
            {draft.type === "article" && <MarkdownPreview text={body} />}
          </>
        )}
        {draft.type === "quiz" && q && <QuizBuilder quiz={q} onChange={setQ} />}
      </div>
    </Sheet>
  );
}

function MarkdownPreview({ text }: { text: { fr: string; en?: string; ar?: string } }) {
  const t = useTranslations("training");
  const [lang, setLang] = useState<Locale>("fr");
  const md = text[lang] ?? "";
  return (
    <div className="rounded-2xl bg-ink-50 p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-ink-500">{t("editor.preview")}</span>
        <Segmented<Locale> size="sm" value={lang} onChange={setLang} options={[{ value: "fr", label: "FR" }, { value: "en", label: "EN" }, { value: "ar", label: "ع" }]} />
      </div>
      <div lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} className="max-h-64 overflow-y-auto rounded-xl bg-white p-3 text-sm text-ink-800 [&_h1]:text-base [&_h1]:font-bold [&_h2]:font-semibold [&_li]:ms-5 [&_ol]:list-decimal [&_p]:my-1.5 [&_ul]:list-disc">
        {md ? <ReactMarkdown>{md}</ReactMarkdown> : <span className="text-ink-400">{t("editor.previewEmpty")}</span>}
      </div>
    </div>
  );
}

/** True/false option labels come from the three message bundles so the quiz stays trilingual. */
const TRUE_FALSE = [
  { fr: frTraining.quiz.true, en: enTraining.quiz.true, ar: arTraining.quiz.true },
  { fr: frTraining.quiz.false, en: enTraining.quiz.false, ar: arTraining.quiz.false },
];

export function QuizBuilder({ quiz, onChange }: { quiz: Quiz; onChange: (q: Quiz) => void }) {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const setQuestion = (id: string, patch: Partial<Question>) => onChange({ ...quiz, questions: quiz.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)) });
  const addQuestion = (type: Question["type"]) => {
    const options = type === "true_false" ? TRUE_FALSE.map((label) => ({ id: newId("opt"), label })) : [{ id: newId("opt"), label: { fr: "" } }, { id: newId("opt"), label: { fr: "" } }];
    onChange({ ...quiz, questions: [...quiz.questions, { id: newId("qst"), type, prompt: { fr: "" }, options, correct: options[0] ? [options[0].id] : [], points: 1 }] });
  };

  return (
    <div className="flex flex-col gap-4 rounded-2xl bg-brand-50/50 p-3 ring-1 ring-brand-100 sm:p-4">
      <LocalizedTextInput label={t("quiz.title")} required value={quiz.title} onChange={(title) => onChange({ ...quiz, title })} />
      <div className="grid grid-cols-3 gap-3">
        <Field label={t("quiz.passingScore")} required error={!(quiz.passingScore > 0) ? t("editor.issue.quizNoPassing") : undefined}>
          <Input type="number" inputMode="numeric" dir="ltr" min={0} max={100} value={quiz.passingScore} onChange={(e) => onChange({ ...quiz, passingScore: Math.min(100, Math.max(0, Number(e.target.value))) })} />
        </Field>
        <Field label={t("quiz.attempts")}>
          <Input type="number" inputMode="numeric" dir="ltr" min={1} value={quiz.attemptsAllowed} onChange={(e) => onChange({ ...quiz, attemptsAllowed: Math.max(1, Number(e.target.value)) })} />
        </Field>
        <Field label={t("quiz.timeLimit")}>
          <Input type="number" inputMode="numeric" dir="ltr" min={0} value={quiz.timeLimitMin ?? ""} onChange={(e) => onChange({ ...quiz, timeLimitMin: Number(e.target.value) || undefined })} />
        </Field>
      </div>

      <ol className="flex flex-col gap-3">
        {quiz.questions.map((q, i) => (
          <li key={q.id} className="rounded-2xl bg-white p-3 shadow-card ring-1 ring-ink-100">
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-brand-700">{t("quiz.questionN", { n: i + 1 })}</span>
              <div className="flex items-center gap-2">
                <Select
                  value={q.type}
                  aria-label={tc("labels.type")}
                  onChange={(e) => {
                    const type = e.target.value as Question["type"];
                    const options = type === "true_false" ? TRUE_FALSE.map((label) => ({ id: newId("opt"), label })) : q.options;
                    setQuestion(q.id, { type, options, correct: options[0] ? [options[0].id] : [] });
                  }}
                >
                  {(["single", "multiple", "true_false"] as const).map((x) => (
                    <option key={x} value={x}>
                      {t(`quiz.type.${x}`)}
                    </option>
                  ))}
                </Select>
                <Button variant="ghost" size="icon-sm" aria-label={tc("actions.delete")} onClick={() => onChange({ ...quiz, questions: quiz.questions.filter((x) => x.id !== q.id) })}>
                  <Trash2 />
                </Button>
              </div>
            </div>
            <LocalizedTextInput label={t("quiz.prompt")} required value={q.prompt} onChange={(prompt) => setQuestion(q.id, { prompt })} />
            <p className="mb-1.5 mt-3 text-sm font-medium text-ink-700">{t("quiz.options")}</p>
            <ul className="flex flex-col gap-2">
              {q.options.map((o) => {
                const correct = q.correct.includes(o.id);
                return (
                  <li key={o.id} className={cn("flex items-start gap-2 rounded-xl p-2 ring-1", correct ? "bg-emerald-50 ring-emerald-200" : "ring-ink-100")}>
                    <label className="mt-8 flex size-11 shrink-0 cursor-pointer items-center justify-center" title={t("quiz.correct")}>
                      {q.type === "multiple" ? (
                        <Checkbox checked={correct} onCheckedChange={(v) => setQuestion(q.id, { correct: v === true ? [...q.correct, o.id] : q.correct.filter((x) => x !== o.id) })} aria-label={t("quiz.correct")} />
                      ) : (
                        <input type="radio" name={`correct-${q.id}`} className="size-5 accent-emerald-600" checked={correct} onChange={() => setQuestion(q.id, { correct: [o.id] })} aria-label={t("quiz.correct")} />
                      )}
                    </label>
                    <div className="min-w-0 flex-1">
                      <LocalizedTextInput label={t("quiz.option")} value={o.label} onChange={(label) => setQuestion(q.id, { options: q.options.map((x) => (x.id === o.id ? { ...x, label } : x)) })} />
                    </div>
                    {q.type !== "true_false" && q.options.length > 2 && (
                      <Button variant="ghost" size="icon-sm" className="mt-7" aria-label={tc("actions.remove")} onClick={() => setQuestion(q.id, { options: q.options.filter((x) => x.id !== o.id), correct: q.correct.filter((x) => x !== o.id) })}>
                        <Trash2 />
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
            {q.type !== "true_false" && (
              <Button variant="ghost" size="sm" className="mt-2" onClick={() => setQuestion(q.id, { options: [...q.options, { id: newId("opt"), label: { fr: "" } }] })}>
                <Plus />
                {t("quiz.addOption")}
              </Button>
            )}
            <div className="mt-3 grid gap-3 sm:grid-cols-[120px_1fr]">
              <Field label={t("quiz.points")}>
                <Input type="number" inputMode="numeric" dir="ltr" min={1} value={q.points} onChange={(e) => setQuestion(q.id, { points: Math.max(1, Number(e.target.value)) })} />
              </Field>
              <LocalizedTextInput label={t("quiz.explanation")} value={q.explanation ?? { fr: "" }} onChange={(explanation) => setQuestion(q.id, { explanation: explanation.fr || explanation.en || explanation.ar ? explanation : undefined })} />
            </div>
            {q.correct.length === 0 && <p className="mt-2 text-xs font-medium text-rose-600">{t("quiz.noCorrect")}</p>}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        {(["single", "multiple", "true_false"] as const).map((x) => (
          <Button key={x} variant="secondary" size="sm" onClick={() => addQuestion(x)}>
            <Plus />
            {t(`quiz.type.${x}`)}
          </Button>
        ))}
      </div>
    </div>
  );
}
