"use client";

import { ArrowDown, ArrowUp, CircleAlert, Eye, GripVertical, Pencil, Plus, Rocket, Save, Trash2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/input";
import { Checkbox, Menu, MenuContent, MenuItem, MenuTrigger, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/sheet";
import { LocalizedTextInput } from "@/components/common/controls";
import { ForbiddenState, NotFoundState, PageHeader } from "@/components/common/page";
import { newId } from "@/data/actions";
import { useScope, useUser } from "@/data/auth";
import { isVisible, useScopedRecord } from "@/data/scoped";
import { useDB } from "@/data/store";
import type { Course, CourseModule, Id, Lesson, LessonType, LocalizedText, Quiz } from "@/domain/types";
import { useEnum, useFmt, useL, useTranslations } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { LESSON_ICONS } from "../sessions/content-tabs";
import { href } from "../shared/lib";
import { CourseCover, CoveragePills } from "../shared/ui";
import { saveBundle, setCourseStatus } from "./actions";
import { LearnerPreview } from "./learner-preview";
import { LESSON_TYPES, LessonEditorSheet } from "./lesson-editor";
import { bundleOf, defaultContent, languageCoverage, publishIssues, totalMinutes, type CourseBundle } from "./model";

export function CourseEditorPage() {
  const params = useSearchParams();
  const id = params.get("id");
  const res = useScopedRecord("courses", id, "catalog.manage");
  if (!id) return <CourseEditor initial={null} />;
  if (res.status === "missing") return <NotFoundState backHref="/training/catalog/" />;
  if (res.status === "forbidden") return <ForbiddenState />;
  return <CourseEditor initial={res.record} />;
}

function CourseEditor({ initial }: { initial: Course | null }) {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const te = useEnum();
  const l = useL();
  const f = useFmt();
  const db = useDB();
  const user = useUser();
  const router = useRouter();
  const scope = useScope("catalog.manage");
  const [b, setB] = useState<CourseBundle>(() => {
    if (initial) return structuredClone(bundleOf(db, initial));
    const cat = Object.values(db.categories)[0];
    const course: Course = {
      id: newId("crs"), code: "", title: { fr: "" }, categoryId: cat?.id ?? "", activity: "formation_pro", modality: "presentiel", level: "debutant",
      durationHours: 7, objectives: [{ fr: "" }], targetAudience: { fr: "" }, description: { fr: "" }, coverUrl: `gradient:${cat?.id.replace("cat_", "") ?? "default"}`,
      status: "draft", ownerUserId: user.id, siteIds: Object.values(db.sites).filter((s) => s.status === "active" && isVisible(scope, s.id)).map((s) => s.id),
      certificateTemplateId: Object.keys(db.certificateTemplates)[0], passingScore: 70, minAttendancePct: 80, contentLocales: ["fr"],
    };
    return { course, modules: [], lessons: [], quizzes: {} };
  });
  const [dirty, setDirty] = useState(false);
  const [tab, setTab] = useState("details");
  const [preview, setPreview] = useState(false);
  const [editingLesson, setEditingLesson] = useState<Id | null>(null);
  const [editingModule, setEditingModule] = useState<CourseModule | null>(null);
  const [touched, setTouched] = useState(false);
  const c = b.course;
  const coverage = useMemo(() => languageCoverage(b), [b]);
  const issues = publishIssues(b);
  const codeTaken = Object.values(db.courses).some((x) => x.id !== c.id && x.code.trim().toLowerCase() === c.code.trim().toLowerCase());
  const detailsValid = !!c.code.trim() && !codeTaken && !!c.title.fr.trim() && c.siteIds.length > 0;

  const update = (fn: (b: CourseBundle) => CourseBundle) => {
    setB(fn);
    setDirty(true);
  };
  const setCourse = (p: Partial<Course>) => update((x) => ({ ...x, course: { ...x.course, ...p } }));

  const save = (thenPublish = false): boolean => {
    setTouched(true);
    if (!detailsValid) {
      setTab("details");
      toast.error(t("editor.fixErrors"));
      return false;
    }
    const isNew = !initial;
    const res = saveBundle(user, { ...b, course: { ...c, code: c.code.trim().toUpperCase() } }, isNew);
    if (!res.ok) {
      toast.error(tc("states.forbiddenTitle"));
      return false;
    }
    setDirty(false);
    if (thenPublish) setCourseStatus(user, { ...c, status: "draft" }, "published");
    toast.success(thenPublish ? t("course.published") : tc("states.saved"));
    if (isNew || thenPublish) router.push(href.course(c.id));
    return true;
  };
  const publish = () => {
    if (issues.length) {
      setTab("program");
      toast.error(t("editor.cannotPublish"), { description: issues.map((i) => t(`editor.issue.${i}`)).join(" · ") });
      return;
    }
    save(true);
  };

  // ───────────── Program operations ─────────────
  const addModule = () => {
    const m: CourseModule = { id: newId("mod"), courseId: c.id, order: b.modules.length + 1, title: { fr: t("editor.newModule", { n: b.modules.length + 1 }) } };
    update((x) => ({ ...x, modules: [...x.modules, m] }));
    setEditingModule(m);
  };
  const moveModule = (id: Id, dir: -1 | 1) =>
    update((x) => {
      const i = x.modules.findIndex((m) => m.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= x.modules.length) return x;
      const modules = [...x.modules];
      [modules[i], modules[j]] = [modules[j] as CourseModule, modules[i] as CourseModule];
      return { ...x, modules };
    });
  const removeModule = (id: Id) =>
    update((x) => {
      const gone = x.lessons.filter((l) => l.moduleId === id);
      const quizzes = { ...x.quizzes };
      for (const l of gone) if (l.content.kind === "quiz") delete quizzes[l.content.quizId];
      return { ...x, modules: x.modules.filter((m) => m.id !== id), lessons: x.lessons.filter((l) => l.moduleId !== id), quizzes };
    });
  const addLesson = (moduleId: Id, type: LessonType) => {
    const quizId = newId("quz");
    const lesson: Lesson = { id: newId("les"), courseId: c.id, moduleId, order: 0, title: { fr: "" }, type, durationMin: type === "quiz" ? 15 : 20, required: true, content: defaultContent(type, quizId) };
    update((x) => ({ ...x, lessons: [...x.lessons, lesson], quizzes: type === "quiz" ? { ...x.quizzes, [quizId]: { id: quizId, courseId: c.id, title: { fr: "" }, passingScore: c.passingScore ?? 70, attemptsAllowed: 3, questions: [] } } : x.quizzes }));
    setEditingLesson(lesson.id);
  };
  const moveLesson = (id: Id, dir: -1 | 1) =>
    update((x) => {
      const lesson = x.lessons.find((l) => l.id === id);
      if (!lesson) return x;
      const siblings = x.lessons.filter((l) => l.moduleId === lesson.moduleId);
      const i = siblings.findIndex((l) => l.id === id);
      const other = siblings[i + dir];
      if (!other) return x;
      const lessons = [...x.lessons];
      const a = lessons.indexOf(lesson);
      const bIdx = lessons.indexOf(other);
      [lessons[a], lessons[bIdx]] = [other, lesson];
      return { ...x, lessons };
    });
  const removeLesson = (id: Id) =>
    update((x) => {
      const lesson = x.lessons.find((l) => l.id === id);
      const quizzes = { ...x.quizzes };
      if (lesson?.content.kind === "quiz") delete quizzes[lesson.content.quizId];
      return { ...x, lessons: x.lessons.filter((l) => l.id !== id), quizzes };
    });
  const saveLesson = (lesson: Lesson, quiz: Quiz | undefined) =>
    update((x) => {
      const prev = x.lessons.find((l) => l.id === lesson.id);
      const quizzes = { ...x.quizzes };
      if (prev?.content.kind === "quiz" && lesson.content.kind !== "quiz") delete quizzes[prev.content.quizId];
      if (quiz) quizzes[quiz.id] = quiz;
      return { ...x, lessons: x.lessons.map((l) => (l.id === lesson.id ? lesson : l)), quizzes };
    });

  const lessonBeingEdited = b.lessons.find((l) => l.id === editingLesson);
  const category = db.categories[c.categoryId];
  const sites = Object.values(db.sites).filter((s) => s.status === "active");

  return (
    <div className="pb-24 lg:pb-0">
      <PageHeader
        backHref={initial ? href.course(initial.id) : "/training/catalog/"}
        eyebrow={initial ? t("editor.editEyebrow") : t("editor.newEyebrow")}
        title={l(c.title) || t("editor.untitled")}
        actions={
          <>
            <Button size="sm" variant="secondary" onClick={() => setPreview(true)}>
              <Eye />
              {t("preview.action")}
            </Button>
            {c.status === "draft" && (
              <Button size="sm" variant="secondary" onClick={publish}>
                <Rocket />
                {t("course.publish")}
              </Button>
            )}
            <Button size="sm" onClick={() => save()} className="hidden lg:inline-flex">
              <Save />
              {tc("actions.save")}
            </Button>
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <CoveragePills coverage={coverage} />
          <Badge tone={c.status === "published" ? "success" : "neutral"}>{te("courseStatus", c.status)}</Badge>
          <span className="text-ink-500">{t("editor.totalDuration", { d: f.hours(totalMinutes(b.lessons) / 60) })}</span>
          {dirty && <Badge tone="warning">{t("editor.unsaved")}</Badge>}
        </div>
      </PageHeader>

      {issues.length > 0 && c.status === "draft" && (
        <div className="mb-4 flex items-start gap-2 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-semibold">{t("editor.publishChecklist")}</p>
            <ul className="mt-1 list-disc ps-5 text-xs">
              {issues.map((i) => (
                <li key={i}>{t(`editor.issue.${i}`)}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="details">{t("editor.tabs.details")}</TabsTrigger>
          <TabsTrigger value="program">
            {t("editor.tabs.program")}
            <span className="rounded-full bg-ink-100 px-1.5 text-xs tabular">{b.lessons.length}</span>
          </TabsTrigger>
          <TabsTrigger value="settings">{t("editor.tabs.settings")}</TabsTrigger>
        </TabsList>

        <TabsContent value="details">
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardContent className="flex flex-col gap-4">
                <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
                  <Field label={t("editor.code")} required error={touched && !c.code.trim() ? tc("validation.required") : codeTaken ? t("editor.codeTaken") : undefined}>
                    <Input dir="ltr" value={c.code} onChange={(e) => setCourse({ code: e.target.value.toUpperCase() })} placeholder="SOF-200" className="font-mono" />
                  </Field>
                  <LocalizedTextInput label={t("editor.titleLabel")} required value={c.title} onChange={(title) => setCourse({ title })} />
                </div>
                {touched && !c.title.fr.trim() && <p className="-mt-2 text-xs font-medium text-rose-600">{tc("validation.required")}</p>}
                <LocalizedTextInput label={t("editor.description")} multiline value={c.description} onChange={(description) => setCourse({ description })} />
                <LocalizedTextInput label={t("course.audience")} value={c.targetAudience} onChange={(targetAudience) => setCourse({ targetAudience })} />
                <LocalizedTextInput label={t("course.prerequisites")} value={c.prerequisites ?? { fr: "" }} onChange={(prerequisites) => setCourse({ prerequisites })} />
                <div>
                  <p className="mb-2 text-sm font-medium text-ink-700">{t("course.objectives")}</p>
                  <ol className="flex flex-col gap-3">
                    {c.objectives.map((o, i) => (
                      <li key={i} className="flex items-end gap-2">
                        <div className="min-w-0 flex-1">
                          <LocalizedTextInput label={t("editor.objectiveN", { n: i + 1 })} value={o} onChange={(v) => setCourse({ objectives: c.objectives.map((x, j) => (j === i ? v : x)) })} />
                        </div>
                        <Button variant="ghost" size="icon" aria-label={tc("actions.remove")} onClick={() => setCourse({ objectives: c.objectives.filter((_, j) => j !== i) })}>
                          <Trash2 />
                        </Button>
                      </li>
                    ))}
                  </ol>
                  <Button variant="ghost" size="sm" className="mt-2" onClick={() => setCourse({ objectives: [...c.objectives, { fr: "" } as LocalizedText] })}>
                    <Plus />
                    {t("editor.addObjective")}
                  </Button>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CourseCover course={{ id: c.id, code: c.code || "—" }} category={category} className="h-32" />
              <CardContent className="grid grid-cols-2 gap-3">
                <Field label={t("editor.category")} className="col-span-2">
                  <Select value={c.categoryId} onChange={(e) => setCourse({ categoryId: e.target.value, coverUrl: `gradient:${e.target.value.replace("cat_", "")}` })}>
                    {Object.values(db.categories).map((x) => (
                      <option key={x.id} value={x.id}>
                        {l(x.name)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={t("catalog.activity")} className="col-span-2">
                  <Select value={c.activity} onChange={(e) => setCourse({ activity: e.target.value as Course["activity"] })}>
                    {(["formation_pro", "formation_initiale", "b2b"] as const).map((x) => (
                      <option key={x} value={x}>
                        {te("courseActivity", x)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={t("sessions.filter.modality")}>
                  <Select value={c.modality} onChange={(e) => setCourse({ modality: e.target.value as Course["modality"] })}>
                    {(["presentiel", "distanciel", "hybride"] as const).map((x) => (
                      <option key={x} value={x}>
                        {te("modality", x)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={t("editor.level")}>
                  <Select value={c.level} onChange={(e) => setCourse({ level: e.target.value as Course["level"] })}>
                    {(["debutant", "intermediaire", "avance"] as const).map((x) => (
                      <option key={x} value={x}>
                        {te("level", x)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={t("editor.hours")}>
                  <Input type="number" inputMode="decimal" dir="ltr" min={1} value={c.durationHours} onChange={(e) => setCourse({ durationHours: Math.max(1, Number(e.target.value)) })} />
                </Field>
                <Field label={t("editor.priceTnd")}>
                  <Input type="number" inputMode="decimal" dir="ltr" min={0} value={c.priceMillimes != null ? c.priceMillimes / 1000 : ""} onChange={(e) => setCourse({ priceMillimes: e.target.value === "" ? undefined : Math.round(Number(e.target.value) * 1000) })} />
                </Field>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="program">
          <div className="flex flex-col gap-3">
            {b.modules.map((m, mi) => {
              const lessons = b.lessons.filter((x) => x.moduleId === m.id);
              return (
                <Card key={m.id} className="animate-fade-in">
                  <CardHeader className="items-center">
                    <div className="flex min-w-0 items-center gap-2">
                      <GripVertical className="size-4 shrink-0 text-ink-300" />
                      <CardTitle className="truncate">
                        <span className="me-1.5 text-brand-600 tabular">{mi + 1}.</span>
                        {l(m.title)}
                      </CardTitle>
                    </div>
                    <div className="flex shrink-0 items-center">
                      <Button variant="ghost" size="icon-sm" aria-label={t("editor.moveUp")} disabled={mi === 0} onClick={() => moveModule(m.id, -1)}>
                        <ArrowUp />
                      </Button>
                      <Button variant="ghost" size="icon-sm" aria-label={t("editor.moveDown")} disabled={mi === b.modules.length - 1} onClick={() => moveModule(m.id, 1)}>
                        <ArrowDown />
                      </Button>
                      <Button variant="ghost" size="icon-sm" aria-label={tc("actions.edit")} onClick={() => setEditingModule(m)}>
                        <Pencil />
                      </Button>
                      <Button variant="ghost" size="icon-sm" aria-label={tc("actions.delete")} onClick={() => removeModule(m.id)}>
                        <Trash2 />
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-2">
                    {lessons.length === 0 && <p className="mb-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">{t("editor.issue.emptyModule")}</p>}
                    <ul className="flex flex-col gap-1.5">
                      {lessons.map((lesson, li) => {
                        const Icon = LESSON_ICONS[lesson.type];
                        const quiz = lesson.content.kind === "quiz" ? b.quizzes[lesson.content.quizId] : undefined;
                        const missing = !lesson.title.fr.trim() || (lesson.content.kind === "quiz" && (!quiz || quiz.questions.length === 0));
                        return (
                          <li key={lesson.id} className={cn("flex min-h-14 items-center gap-2 rounded-xl bg-ink-50 px-2 py-1.5", missing && "ring-1 ring-amber-300")}>
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-ink-600 shadow-soft">
                              <Icon className="size-4" />
                            </span>
                            <button type="button" onClick={() => setEditingLesson(lesson.id)} className="min-w-0 flex-1 text-start">
                              <span className="block truncate text-sm font-medium text-ink-900">{l(lesson.title) || t("editor.untitledLesson")}</span>
                              <span className="block text-xs text-ink-500">
                                {te("lessonType", lesson.type)} · {t("course.minutes", { n: lesson.durationMin })}
                                {quiz && ` · ${t("quiz.questionsCount", { n: quiz.questions.length })}`}
                                {!lesson.required && ` · ${t("course.optional")}`}
                              </span>
                            </button>
                            <div className="flex shrink-0 items-center">
                              <Button variant="ghost" size="icon-sm" aria-label={t("editor.moveUp")} disabled={li === 0} onClick={() => moveLesson(lesson.id, -1)}>
                                <ArrowUp />
                              </Button>
                              <Button variant="ghost" size="icon-sm" aria-label={t("editor.moveDown")} disabled={li === lessons.length - 1} onClick={() => moveLesson(lesson.id, 1)}>
                                <ArrowDown />
                              </Button>
                              <Button variant="ghost" size="icon-sm" aria-label={tc("actions.delete")} onClick={() => removeLesson(lesson.id)}>
                                <Trash2 />
                              </Button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                    <Menu>
                      <MenuTrigger asChild>
                        <Button variant="ghost" size="sm" className="mt-2">
                          <Plus />
                          {t("editor.addLesson")}
                        </Button>
                      </MenuTrigger>
                      <MenuContent align="start">
                        {LESSON_TYPES.map((type) => {
                          const Icon = LESSON_ICONS[type];
                          return (
                            <MenuItem key={type} onSelect={() => addLesson(m.id, type)}>
                              <Icon />
                              {te("lessonType", type)}
                            </MenuItem>
                          );
                        })}
                      </MenuContent>
                    </Menu>
                  </CardContent>
                </Card>
              );
            })}
            <Button variant="secondary" onClick={addModule} className="self-start">
              <Plus />
              {t("editor.addModule")}
            </Button>
          </div>
        </TabsContent>

        <TabsContent value="settings">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t("editor.sitesTitle")}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                {sites.map((s) => {
                  const on = c.siteIds.includes(s.id);
                  return (
                    <label key={s.id} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-3 ring-1 ring-ink-100 hover:bg-ink-50">
                      <Checkbox checked={on} onCheckedChange={(v) => setCourse({ siteIds: v === true ? [...c.siteIds, s.id] : c.siteIds.filter((x) => x !== s.id) })} />
                      <span className="size-2.5 rounded-full" style={{ background: s.color }} />
                      <span className="text-sm font-medium text-ink-800">{l(s.name)}</span>
                    </label>
                  );
                })}
                {touched && c.siteIds.length === 0 && <p className="text-xs font-medium text-rose-600">{t("editor.siteRequired")}</p>}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>{t("editor.certificateTitle")}</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-3">
                <Field label={t("course.minAttendance")}>
                  <Input type="number" inputMode="numeric" dir="ltr" min={0} max={100} value={c.minAttendancePct} onChange={(e) => setCourse({ minAttendancePct: Math.min(100, Math.max(0, Number(e.target.value))) })} />
                </Field>
                <Field label={t("course.passingScore")}>
                  <Input type="number" inputMode="numeric" dir="ltr" min={0} max={100} value={c.passingScore ?? ""} onChange={(e) => setCourse({ passingScore: e.target.value === "" ? undefined : Math.min(100, Math.max(0, Number(e.target.value))) })} />
                </Field>
                <Field label={t("course.template")} className="col-span-2">
                  <Select value={c.certificateTemplateId ?? ""} onChange={(e) => setCourse({ certificateTemplateId: e.target.value || undefined })}>
                    {Object.values(db.certificateTemplates).map((x) => (
                      <option key={x.id} value={x.id}>
                        {l(x.name)}
                      </option>
                    ))}
                  </Select>
                </Field>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      <div className="fixed inset-x-0 bottom-20 z-30 border-t border-ink-100 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
        <Button block onClick={() => save()}>
          <Save />
          {tc("actions.save")}
        </Button>
      </div>

      {lessonBeingEdited && (
        <LessonEditorSheet
          key={lessonBeingEdited.id}
          lesson={lessonBeingEdited}
          quiz={lessonBeingEdited.content.kind === "quiz" ? b.quizzes[lessonBeingEdited.content.quizId] : undefined}
          onSave={saveLesson}
          onClose={() => setEditingLesson(null)}
        />
      )}
      {editingModule && (
        <ModuleSheet
          module={editingModule}
          onClose={() => setEditingModule(null)}
          onSave={(m) => update((x) => ({ ...x, modules: x.modules.map((y) => (y.id === m.id ? m : y)) }))}
        />
      )}
      {preview && <LearnerPreview bundle={b} open onOpenChange={setPreview} />}
    </div>
  );
}

function ModuleSheet({ module, onClose, onSave }: { module: CourseModule; onClose: () => void; onSave: (m: CourseModule) => void }) {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const [draft, setDraft] = useState(module);
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={t("editor.moduleTitle")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tc("actions.cancel")}
          </Button>
          <Button
            disabled={!draft.title.fr.trim()}
            onClick={() => {
              onSave(draft);
              onClose();
            }}
          >
            {tc("actions.apply")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <LocalizedTextInput label={t("editor.moduleName")} required value={draft.title} onChange={(title) => setDraft((d) => ({ ...d, title }))} />
        <LocalizedTextInput label={t("editor.description")} multiline value={draft.description ?? { fr: "" }} onChange={(description) => setDraft((d) => ({ ...d, description }))} />
      </div>
    </Sheet>
  );
}
