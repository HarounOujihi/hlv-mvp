"use client";

import {
  Ban, BarChart3, CalendarDays, DoorOpen, Gauge, LayoutDashboard, MapPin, Pencil, Phone, Plus, Power, Presentation, RotateCcw, TriangleAlert, UserRoundX, Users,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { ConfirmSheet, LocalizedTextInput } from "@/components/common/controls";
import { KpiCard } from "@/components/common/kpi";
import { EmptyState, ForbiddenState, InfoList, InfoRow, NotFoundState, PageHeader, Section } from "@/components/common/page";
import { StatusBadge } from "@/components/common/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/input";
import { Avatar, Switch, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/sheet";
import { commit, newId } from "@/data/actions";
import { useUser } from "@/data/auth";
import { useScopedRecord } from "@/data/scoped";
import { useDB, useFlags } from "@/data/store";
import { can } from "@/domain/permissions";
import type { Department, DepartmentKind, Id, LocalizedText, Room, Site } from "@/domain/types";
import { canAccess } from "@/features/nav/routes";
import { today } from "@/lib/clock";
import { useEnum, useFmt, useL } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ActivityPicker, draftOf, IdentityFields, SettingsFields, useSiteValidation, type SiteDraft } from "./site-form";
import { siteCodeError, siteImpact, siteSelf, siteStats } from "./shared";
import { AuditTimeline } from "./ui";

const DEPARTMENT_KINDS: DepartmentKind[] = ["direction", "rh", "formation", "administration", "restauration", "evenementiel", "technique", "pedagogie", "autre"];
const ROOM_KINDS: Room["kind"][] = ["classroom", "kitchen", "restaurant", "lab", "meeting"];

export function SiteDetailPage() {
  return (
    <Suspense>
      <SiteDetail />
    </Suspense>
  );
}

function SiteDetail() {
  const id = useSearchParams().get("id");
  const res = useScopedRecord("sites", id, "site.read", siteSelf);
  if (res.status === "missing") return <NotFoundState backHref="/sites/" />;
  if (res.status === "forbidden") return <ForbiddenState />;
  return <SiteView site={res.record} />;
}

function SiteView({ site }: { site: Site }) {
  const t = useTranslations("org.siteView");
  const tc = useTranslations("common.labels");
  const l = useL();
  const f = useFmt();
  const user = useUser();
  const db = useDB();
  const canManage = can(user, "site.manage", site.id);
  const canAudit = can(user, "audit.read", site.id);
  const [editOpen, setEditOpen] = useState(false);
  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [reactivateOpen, setReactivateOpen] = useState(false);
  const impact = useMemo(() => siteImpact(db, site.id), [db, site.id]);

  const deactivate = (reason: string) => {
    const after: Site = { ...site, status: "inactive", deactivatedAt: today(), deactivationReason: reason };
    const res = commit(user, { perm: "site.manage", action: "site.deactivate", entityType: "site", entityId: site.id, siteId: site.id, before: { status: site.status }, after: { status: "inactive", deactivatedAt: after.deactivatedAt }, reason, meta: { employees: impact.employees, upcomingSessions: impact.upcoming, pendingLeave: impact.pendingLeave } }, (d) => {
      d.sites[site.id] = after;
    });
    if (res.ok) toast.success(t("deactivated"));
  };

  const reactivate = () => {
    const res = commit(user, { perm: "site.manage", action: "site.reactivate", entityType: "site", entityId: site.id, siteId: site.id, before: { status: site.status, deactivatedAt: site.deactivatedAt }, after: { status: "active" } }, (d) => {
      const s = d.sites[site.id];
      if (!s) return;
      s.status = "active";
      delete s.deactivatedAt;
      delete s.deactivationReason;
    });
    if (res.ok) toast.success(t("reactivated"));
  };

  return (
    <div className="animate-fade-in">
      <PageHeader
        backHref="/sites/"
        eyebrow={<bdi>{site.code}</bdi>}
        title={
          <span className="flex items-center gap-3">
            <span className="size-3 shrink-0 rounded-full" style={{ background: site.color }} />
            {l(site.name)}
          </span>
        }
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            <MapPin className="size-4" /> {l(site.city)} <StatusBadge group="siteStatus" value={site.status} />
          </span>
        }
        actions={
          canManage && (
            <>
              <Button variant="secondary" onClick={() => setEditOpen(true)}>
                <Pencil /> {t("edit")}
              </Button>
              {site.status === "active" ? (
                <Button variant="danger-soft" onClick={() => setDeactivateOpen(true)}>
                  <Power /> {t("deactivate")}
                </Button>
              ) : (
                <Button variant="soft" onClick={() => setReactivateOpen(true)}>
                  <RotateCcw /> {t("reactivate")}
                </Button>
              )}
            </>
          )
        }
      />

      {site.status === "inactive" && (
        <div className="mb-5 flex gap-3 rounded-2xl bg-ink-100 p-4 text-sm text-ink-700">
          <Ban className="size-5 shrink-0 text-ink-500" />
          <div>
            <p className="font-semibold">{t("inactiveBanner", { date: site.deactivatedAt ? f.date(site.deactivatedAt) : "—" })}</p>
            {site.deactivationReason && (
              <p dir="auto" className="mt-0.5 text-ink-600">
                {site.deactivationReason}
              </p>
            )}
            <p className="mt-1 text-ink-500">{t("inactiveHint")}</p>
          </div>
        </div>
      )}

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">{tc("overview")}</TabsTrigger>
          <TabsTrigger value="departments">{t("tabs.departments")}</TabsTrigger>
          <TabsTrigger value="rooms">{t("tabs.rooms")}</TabsTrigger>
          <TabsTrigger value="settings">{t("tabs.settings")}</TabsTrigger>
          {canAudit && <TabsTrigger value="history">{tc("history")}</TabsTrigger>}
        </TabsList>
        <TabsContent value="overview">
          <Overview site={site} />
        </TabsContent>
        <TabsContent value="departments">
          <Departments site={site} />
        </TabsContent>
        <TabsContent value="rooms">
          <Rooms site={site} />
        </TabsContent>
        <TabsContent value="settings">
          <SettingsTab site={site} canManage={canManage} />
        </TabsContent>
        {canAudit && (
          <TabsContent value="history">
            <History site={site} />
          </TabsContent>
        )}
      </Tabs>

      {canManage && <EditSiteSheet site={site} open={editOpen} onOpenChange={setEditOpen} />}

      {impact.ongoing.length > 0 ? (
        <Sheet
          open={deactivateOpen}
          onOpenChange={setDeactivateOpen}
          title={t("blockedTitle")}
          description={t("blockedBody", { n: impact.ongoing.length })}
          size="sm"
          footer={
            <Button variant="secondary" onClick={() => setDeactivateOpen(false)}>
              {t("understood")}
            </Button>
          }
        >
          <ul className="flex flex-col gap-2">
            {impact.ongoing.map((s) => (
              <li key={s.id}>
                <Link href={`/training/session/?id=${s.id}`} className="flex items-center gap-3 rounded-xl bg-rose-50 p-3 ring-1 ring-rose-100 hover:bg-rose-100">
                  <Presentation className="size-4 shrink-0 text-rose-600" />
                  <span className="min-w-0 flex-1">
                    <bdi className="block font-mono text-xs text-rose-700">{s.code}</bdi>
                    <span className="block truncate text-sm font-medium text-ink-900">{l(db.courses[s.courseId]?.title)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Sheet>
      ) : (
        <ConfirmSheet open={deactivateOpen} onOpenChange={setDeactivateOpen} title={t("deactivateTitle", { name: l(site.name) })} description={t("deactivateBody")} tone="danger" requireReason confirmLabel={t("deactivate")} onConfirm={deactivate}>
          <div className="mb-3 grid grid-cols-2 gap-2">
            <ImpactTile label={t("impact.upcoming")} value={impact.upcoming} />
            <ImpactTile label={t("impact.employees")} value={impact.employees} />
            <ImpactTile label={t("impact.pendingLeave")} value={impact.pendingLeave} />
            <ImpactTile label={t("impact.accounts")} value={impact.accounts} />
          </div>
          <p className="text-xs text-ink-500">{t("impact.note")}</p>
        </ConfirmSheet>
      )}
      <ConfirmSheet open={reactivateOpen} onOpenChange={setReactivateOpen} title={t("reactivateTitle", { name: l(site.name) })} description={t("reactivateBody")} confirmLabel={t("reactivate")} onConfirm={reactivate} />
    </div>
  );
}

function ImpactTile({ label, value }: { label: string; value: number }) {
  return (
    <div className={cn("rounded-xl p-3 ring-1", value > 0 ? "bg-amber-50 ring-amber-200" : "bg-ink-50 ring-ink-100")}>
      <div className="text-xl font-bold tabular text-ink-900">{value}</div>
      <div className="text-xs text-ink-600">{label}</div>
    </div>
  );
}

// ───────────── Overview ─────────────
function Overview({ site }: { site: Site }) {
  const t = useTranslations("org.siteView");
  const tf = useTranslations("org.siteForm");
  const te = useEnum();
  const f = useFmt();
  const db = useDB();
  const user = useUser();
  const flags = useFlags();
  const stats = useMemo(() => siteStats(db, site.id, today()), [db, site.id]);
  const accounts = useMemo(
    () => Object.values(db.users).filter((u) => u.roleAssignments.some((a) => a.scope.sites !== "all" && a.scope.sites.includes(site.id))),
    [db.users, site.id],
  );
  const showAccounts = can(user, "user.manage");
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label={t("kpi.headcount")} value={f.number(stats.headcount)} icon={<Users />} />
        <KpiCard label={t("kpi.ongoing")} value={f.number(stats.ongoing)} icon={<Presentation />} tone="accent" deltaLabel={t("kpi.upcoming", { n: stats.upcoming })} />
        <KpiCard label={t("kpi.fill")} value={f.pct(stats.fill)} icon={<Gauge />} tone="emerald" />
        <KpiCard label={t("kpi.absence")} value={f.pct(stats.absence, 1)} icon={<UserRoundX />} tone="amber" deltaLabel={t("kpi.last30")} higherIsBetter={false} />
      </div>
      {(stats.headcount === 0 && stats.ongoing === 0 && stats.upcoming === 0) && (
        <EmptyState icon={<BarChart3 />} title={t("noData")} body={t("noDataHint")} />
      )}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{t("identity")}</CardTitle>
          </CardHeader>
          <CardContent>
            <InfoList>
              <InfoRow label={tf("address")}>
                <span dir="auto">{site.address || "—"}</span>
              </InfoRow>
              <InfoRow label={tf("phone")}>
                {site.phone ? (
                  <a href={`tel:${site.phone.replace(/\s/g, "")}`} className="inline-flex items-center gap-1.5 text-brand-700" dir="ltr">
                    <Phone className="size-3.5" /> {site.phone}
                  </a>
                ) : (
                  "—"
                )}
              </InfoRow>
              <InfoRow label={tf("openedAt")}>{f.date(site.openedAt)}</InfoRow>
              <InfoRow label={t("activities")}>
                <span className="flex flex-wrap justify-end gap-1">
                  {site.activities.map((a) => (
                    <Badge key={a} tone="brand">
                      {te("activity", a)}
                    </Badge>
                  ))}
                </span>
              </InfoRow>
            </InfoList>
            {canAccess(user, "/dashboard/site/", flags) && (
              <Button asChild variant="soft" className="mt-4">
                <Link href={`/dashboard/site/?site=${site.id}`}>
                  <LayoutDashboard /> {t("openDashboard")}
                </Link>
              </Button>
            )}
          </CardContent>
        </Card>
        {showAccounts && (
          <Card>
            <CardHeader>
              <CardTitle>{t("accounts", { n: accounts.length })}</CardTitle>
            </CardHeader>
            <CardContent>
              {accounts.length === 0 ? (
                <p className="text-sm text-ink-500">{t("noAccounts")}</p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {accounts.slice(0, 8).map((u) => (
                    <li key={u.id}>
                      <Link href={`/users/view/?id=${u.id}`} className={cn("flex items-center gap-2.5 rounded-xl p-2 hover:bg-ink-50", !u.active && "opacity-60")}>
                        <Avatar name={u.fullName} color={u.avatarColor} size="sm" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-ink-900">{u.fullName}</span>
                          <span className="block truncate text-xs text-ink-500">{[...new Set(u.roleAssignments.map((a) => te("role", a.role)))].join(", ")}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

// ───────────── Departments ─────────────
interface DepDraft {
  id: Id | null;
  kind: DepartmentKind;
  name: LocalizedText;
  managerUserId: Id | "";
}

function Departments({ site }: { site: Site }) {
  const t = useTranslations("org.departments");
  const ta = useTranslations("common.actions");
  const te = useEnum();
  const l = useL();
  const db = useDB();
  const user = useUser();
  const canManage = can(user, "department.manage", site.id);
  const [draft, setDraft] = useState<DepDraft | null>(null);
  const [closing, setClosing] = useState<Department | null>(null);
  const [target, setTarget] = useState<Id>("");

  const deps = useMemo(() => Object.values(db.departments).filter((d) => d.siteId === site.id).sort((a, b) => Number(b.active) - Number(a.active) || a.kind.localeCompare(b.kind)), [db.departments, site.id]);
  const headcount = useMemo(() => {
    const m = new Map<Id, number>();
    for (const e of Object.values(db.employees)) if (e.siteId === site.id && e.status !== "left") m.set(e.departmentId, (m.get(e.departmentId) ?? 0) + 1);
    return m;
  }, [db.employees, site.id]);
  const managers = useMemo(() => {
    const empIds = new Set(Object.values(db.employees).filter((e) => e.siteId === site.id && e.status !== "left").map((e) => e.id));
    return Object.values(db.users).filter((u) => u.active && u.employeeId && empIds.has(u.employeeId)).sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [db.employees, db.users, site.id]);

  const depLabel = (d: Pick<Department, "kind" | "name">) => (d.name?.fr ? l(d.name) : te("departmentKind", d.kind));

  const save = () => {
    if (!draft) return;
    const name = draft.name.fr.trim() ? draft.name : undefined;
    if (draft.id) {
      const before = db.departments[draft.id];
      if (!before) return;
      const after: Department = { ...before, kind: draft.kind, name, managerUserId: draft.managerUserId || undefined };
      commit(user, { perm: "department.manage", action: "department.update", entityType: "department", entityId: before.id, siteId: site.id, before, after }, (d) => {
        d.departments[before.id] = after;
      });
    } else {
      const id = newId("dep");
      const after: Department = { id, siteId: site.id, kind: draft.kind, name, managerUserId: draft.managerUserId || undefined, active: true };
      commit(user, { perm: "department.manage", action: "department.create", entityType: "department", entityId: id, siteId: site.id, after }, (d) => {
        d.departments[id] = after;
      });
    }
    toast.success(t("saved"));
    setDraft(null);
  };

  const close = (dep: Department, reason: string) => {
    const moved = Object.values(db.employees).filter((e) => e.departmentId === dep.id && e.status !== "left").map((e) => e.id);
    commit(user, { perm: "department.manage", action: "department.deactivate", entityType: "department", entityId: dep.id, siteId: site.id, before: { active: true }, after: { active: false }, reason, meta: { reassigned: moved.length, to: target || undefined } }, (d) => {
      const x = d.departments[dep.id];
      if (x) x.active = false;
      for (const id of moved) {
        const e = d.employees[id];
        if (e && target) e.departmentId = target;
      }
    });
    toast.success(t("closed"));
    setClosing(null);
  };

  const reopen = (dep: Department) => {
    commit(user, { perm: "department.manage", action: "department.reactivate", entityType: "department", entityId: dep.id, siteId: site.id, before: { active: false }, after: { active: true } }, (d) => {
      const x = d.departments[dep.id];
      if (x) x.active = true;
    });
  };

  const closingCount = closing ? (headcount.get(closing.id) ?? 0) : 0;
  const targets = deps.filter((d) => d.active && d.id !== closing?.id);

  return (
    <Section
      title={t("title")}
      description={t("subtitle")}
      actions={
        canManage && (
          <Button size="sm" onClick={() => setDraft({ id: null, kind: "autre", name: { fr: "" }, managerUserId: "" })}>
            <Plus /> {ta("add")}
          </Button>
        )
      }
    >
      {deps.length === 0 ? (
        <EmptyState title={t("empty")} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {deps.map((d) => {
            const manager = d.managerUserId ? db.users[d.managerUserId] : undefined;
            const n = headcount.get(d.id) ?? 0;
            return (
              <li key={d.id} className={cn("rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100", !d.active && "opacity-60")}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-ink-900">{depLabel(d)}</div>
                    <div className="text-xs text-ink-500">{te("departmentKind", d.kind)}</div>
                  </div>
                  {d.active ? <Badge tone="brand">{t("people", { n })}</Badge> : <Badge>{t("inactive")}</Badge>}
                </div>
                <div className="mt-3 flex items-center gap-2 text-sm text-ink-600">
                  {manager ? (
                    <>
                      <Avatar name={manager.fullName} color={manager.avatarColor} size="xs" />
                      <span className="truncate">{manager.fullName}</span>
                    </>
                  ) : (
                    <span className="text-ink-400">{t("noManager")}</span>
                  )}
                </div>
                {canManage && (
                  <div className="mt-3 flex gap-2 border-t border-ink-100 pt-3">
                    <Button size="sm" variant="ghost" onClick={() => setDraft({ id: d.id, kind: d.kind, name: d.name ?? { fr: "" }, managerUserId: d.managerUserId ?? "" })}>
                      <Pencil /> {ta("edit")}
                    </Button>
                    {d.active ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-rose-600"
                        onClick={() => {
                          setTarget("");
                          setClosing(d);
                        }}
                      >
                        <Power /> {t("deactivate")}
                      </Button>
                    ) : (
                      <Button size="sm" variant="ghost" onClick={() => reopen(d)}>
                        <RotateCcw /> {t("reactivate")}
                      </Button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Sheet
        open={!!draft}
        onOpenChange={(o) => !o && setDraft(null)}
        title={draft?.id ? t("editTitle") : t("newTitle")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDraft(null)}>
              {ta("cancel")}
            </Button>
            <Button onClick={save}>{ta("save")}</Button>
          </>
        }
      >
        {draft && (
          <div className="flex flex-col gap-4">
            <Field label={t("kind")} htmlFor="dep-kind" required>
              <Select id="dep-kind" value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: DEPARTMENT_KINDS.find((k) => k === e.target.value) ?? "autre" })}>
                {DEPARTMENT_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {te("departmentKind", k)}
                  </option>
                ))}
              </Select>
            </Field>
            <LocalizedTextInput label={t("customName")} value={draft.name} onChange={(name) => setDraft({ ...draft, name })} />
            <Field label={t("manager")} htmlFor="dep-manager" hint={t("managerHint")}>
              <Select id="dep-manager" value={draft.managerUserId} onChange={(e) => setDraft({ ...draft, managerUserId: e.target.value })}>
                <option value="">{t("noManager")}</option>
                {managers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        )}
      </Sheet>

      <ConfirmSheet
        open={!!closing}
        onOpenChange={(o) => !o && setClosing(null)}
        title={closing ? t("deactivateTitle", { name: depLabel(closing) }) : ""}
        description={closingCount > 0 ? t("reassignBody", { n: closingCount }) : t("deactivateBody")}
        tone="danger"
        requireReason
        confirmLabel={t("deactivate")}
        onConfirm={(reason) => {
          if (!closing) return;
          if (closingCount > 0 && !target) {
            toast.error(t("targetRequired"));
            return;
          }
          close(closing, reason);
        }}
      >
        {closingCount > 0 && (
          <Field label={t("reassignTo")} htmlFor="dep-target" required className="mb-2">
            <Select id="dep-target" value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">—</option>
              {targets.map((d) => (
                <option key={d.id} value={d.id}>
                  {depLabel(d)}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </ConfirmSheet>
    </Section>
  );
}

// ───────────── Rooms ─────────────
interface RoomDraft {
  id: Id | null;
  name: LocalizedText;
  kind: Room["kind"];
  capacity: number;
  equipment: string;
  active: boolean;
}

function Rooms({ site }: { site: Site }) {
  const t = useTranslations("org.rooms");
  const ta = useTranslations("common.actions");
  const tv = useTranslations("common.validation");
  const te = useEnum();
  const l = useL();
  const db = useDB();
  const user = useUser();
  const canManage = can(user, "site.manage", site.id);
  const [draft, setDraft] = useState<RoomDraft | null>(null);
  const [touched, setTouched] = useState(false);
  const rooms = useMemo(() => Object.values(db.rooms).filter((r) => r.siteId === site.id).sort((a, b) => Number(b.active) - Number(a.active) || l(a.name).localeCompare(l(b.name))), [db.rooms, site.id, l]);
  const invalid = draft ? !draft.name.fr.trim() || !(draft.capacity >= 1 && draft.capacity <= 500) : false;

  const save = () => {
    setTouched(true);
    if (!draft || invalid) return;
    const fields = { name: draft.name, kind: draft.kind, capacity: draft.capacity, equipment: draft.equipment.split(",").map((s) => s.trim()).filter(Boolean), active: draft.active };
    if (draft.id) {
      const before = db.rooms[draft.id];
      if (!before) return;
      const after: Room = { ...before, ...fields };
      commit(user, { perm: "site.manage", action: "room.update", entityType: "room", entityId: before.id, siteId: site.id, before, after }, (d) => {
        d.rooms[before.id] = after;
      });
    } else {
      const id = newId("room");
      const after: Room = { id, siteId: site.id, ...fields };
      commit(user, { perm: "site.manage", action: "room.create", entityType: "room", entityId: id, siteId: site.id, after }, (d) => {
        d.rooms[id] = after;
      });
    }
    toast.success(t("saved"));
    setDraft(null);
    setTouched(false);
  };

  return (
    <Section
      title={t("title")}
      description={t("subtitle", { n: rooms.filter((r) => r.active).length })}
      actions={
        canManage && (
          <Button size="sm" onClick={() => setDraft({ id: null, name: { fr: "" }, kind: "classroom", capacity: site.settings.defaultSessionCapacity, equipment: "", active: true })}>
            <Plus /> {ta("add")}
          </Button>
        )
      }
    >
      {rooms.length === 0 ? (
        <EmptyState icon={<DoorOpen />} title={t("empty")} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rooms.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                disabled={!canManage}
                onClick={() => setDraft({ id: r.id, name: r.name, kind: r.kind, capacity: r.capacity, equipment: r.equipment.join(", "), active: r.active })}
                className={cn("block w-full rounded-2xl bg-white p-4 text-start shadow-card ring-1 ring-ink-100 transition enabled:hover:ring-brand-200", !r.active && "opacity-60")}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-ink-900">{l(r.name)}</div>
                    <div className="text-xs text-ink-500">{te("roomKind", r.kind)}</div>
                  </div>
                  <span className="flex shrink-0 items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-sm font-semibold text-brand-700">
                    <Users className="size-3.5" /> {r.capacity}
                  </span>
                </div>
                {r.equipment.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1">
                    {r.equipment.map((e) => (
                      <Badge key={e}>
                        <span dir="auto">{e}</span>
                      </Badge>
                    ))}
                  </div>
                )}
                {!r.active && <Badge className="mt-2">{t("inactive")}</Badge>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <Sheet
        open={!!draft}
        onOpenChange={(o) => {
          if (!o) {
            setDraft(null);
            setTouched(false);
          }
        }}
        title={draft?.id ? t("editTitle") : t("newTitle")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDraft(null)}>
              {ta("cancel")}
            </Button>
            <Button onClick={save}>{ta("save")}</Button>
          </>
        }
      >
        {draft && (
          <div className="flex flex-col gap-4">
            <LocalizedTextInput label={t("name")} required value={draft.name} onChange={(name) => setDraft({ ...draft, name })} />
            {touched && !draft.name.fr.trim() && <p className="-mt-2 text-xs font-medium text-rose-600">{tv("required")}</p>}
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("kind")} htmlFor="room-kind">
                <Select id="room-kind" value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: ROOM_KINDS.find((k) => k === e.target.value) ?? "classroom" })}>
                  {ROOM_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {te("roomKind", k)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t("capacity")} htmlFor="room-cap" required error={touched && !(draft.capacity >= 1 && draft.capacity <= 500) ? tv("min", { min: 1 }) : undefined}>
                <Input id="room-cap" type="number" inputMode="numeric" dir="ltr" min={1} max={500} value={draft.capacity} onChange={(e) => setDraft({ ...draft, capacity: Number(e.target.value) })} />
              </Field>
            </div>
            <Field label={t("equipment")} htmlFor="room-eq" hint={t("equipmentHint")}>
              <Input id="room-eq" dir="auto" value={draft.equipment} onChange={(e) => setDraft({ ...draft, equipment: e.target.value })} />
            </Field>
            <label className="flex items-center justify-between gap-3 rounded-xl bg-ink-50 p-3">
              <span className="text-sm font-medium text-ink-800">{t("active")}</span>
              <Switch checked={draft.active} onCheckedChange={(active) => setDraft({ ...draft, active })} />
            </label>
          </div>
        )}
      </Sheet>
    </Section>
  );
}

// ───────────── Settings ─────────────
function SettingsTab({ site, canManage }: { site: Site; canManage: boolean }) {
  const t = useTranslations("org.siteView");
  const tf = useTranslations("org.siteForm");
  const ta = useTranslations("common.actions");
  const l = useL();
  const f = useFmt();
  const db = useDB();
  const user = useUser();
  const [editing, setEditing] = useState<Site["settings"] | null>(null);
  const schedule = db.workSchedules[site.settings.workScheduleId];
  const invalid = editing ? !(editing.defaultSessionCapacity >= 1 && editing.defaultSessionCapacity <= 200) || !(editing.attendanceGraceMinutes >= 0 && editing.attendanceGraceMinutes <= 60) : false;

  const save = () => {
    if (!editing || invalid) return;
    const after = editing;
    commit(user, { perm: "site.manage", action: "site.update", entityType: "site", entityId: site.id, siteId: site.id, before: { settings: site.settings }, after: { settings: after } }, (d) => {
      const s = d.sites[site.id];
      if (s) s.settings = after;
    });
    toast.success(t("saved"));
    setEditing(null);
  };

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>{t("tabs.settings")}</CardTitle>
          <p className="mt-0.5 text-sm text-ink-500">{t("settingsHint")}</p>
        </div>
        {canManage && (
          <Button size="sm" variant="secondary" onClick={() => setEditing(site.settings)}>
            <Pencil /> {ta("edit")}
          </Button>
        )}
      </CardHeader>
      <CardContent>
        <InfoList>
          <InfoRow label={tf("schedule")}>{schedule ? `${l(schedule.name)} · ${f.hours(schedule.weeklyHours)}` : "—"}</InfoRow>
          <InfoRow label={tf("capacity")}>{f.number(site.settings.defaultSessionCapacity)}</InfoRow>
          <InfoRow label={tf("grace")}>{t("minutes", { n: site.settings.attendanceGraceMinutes })}</InfoRow>
          <InfoRow label={tf("holidays")}>
            {site.settings.localHolidays.length === 0 ? (
              "—"
            ) : (
              <span className="flex flex-wrap justify-end gap-1">
                {site.settings.localHolidays.map((d) => (
                  <Badge key={d} tone="warning">
                    <CalendarDays className="size-3" /> {f.date(d)}
                  </Badge>
                ))}
              </span>
            )}
          </InfoRow>
        </InfoList>
      </CardContent>
      <Sheet
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        title={t("editSettings")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>
              {ta("cancel")}
            </Button>
            <Button onClick={save} disabled={invalid}>
              {ta("save")}
            </Button>
          </>
        }
      >
        {editing && <SettingsFields value={editing} onChange={setEditing} errors={{}} />}
      </Sheet>
    </Card>
  );
}

// ───────────── Edit identity + activities ─────────────
function EditSiteSheet({ site, open, onOpenChange }: { site: Site; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useTranslations("org.siteView");
  const ta = useTranslations("common.actions");
  const db = useDB();
  const user = useUser();
  const validate = useSiteValidation();
  const [draft, setDraft] = useState<SiteDraft>(() => draftOf(site));
  const [touched, setTouched] = useState(false);
  const errors = validate(draft, siteCodeError(draft.code, db.sites, site.id));

  const save = () => {
    setTouched(true);
    if (Object.keys(errors).length) return;
    const before = draftOf(site);
    const after: Site = { ...site, ...draft };
    commit(user, { perm: "site.manage", action: "site.update", entityType: "site", entityId: site.id, siteId: site.id, before, after: draft }, (d) => {
      d.sites[site.id] = after;
    });
    toast.success(t("saved"));
    onOpenChange(false);
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        if (o) {
          setDraft(draftOf(site));
          setTouched(false);
        }
        onOpenChange(o);
      }}
      title={t("editTitle")}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {ta("cancel")}
          </Button>
          <Button onClick={save}>{ta("save")}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <IdentityFields draft={draft} onChange={setDraft} errors={touched ? errors : {}} codeLocked />
        <div>
          <h4 className="mb-2 text-sm font-semibold text-ink-900">{t("activities")}</h4>
          <ActivityPicker value={draft.activities} onChange={(activities) => setDraft({ ...draft, activities })} error={touched ? errors.activities : undefined} />
        </div>
        {draft.activities.length < site.activities.length && (
          <p className="flex gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
            <TriangleAlert className="size-4 shrink-0" /> {t("activitiesRemoved")}
          </p>
        )}
      </div>
    </Sheet>
  );
}

// ───────────── History ─────────────
function History({ site }: { site: Site }) {
  const t = useTranslations("org.siteView");
  const audit = useDB().audit;
  const entries = useMemo(
    () => Object.values(audit).filter((e) => (e.entityType === "site" && e.entityId === site.id) || ((e.entityType === "department" || e.entityType === "room") && e.siteId === site.id)),
    [audit, site.id],
  );
  if (entries.length === 0) return <EmptyState title={t("noHistory")} />;
  return (
    <Card>
      <CardContent>
        <AuditTimeline entries={entries} />
      </CardContent>
    </Card>
  );
}
