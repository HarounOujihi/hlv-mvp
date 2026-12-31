"use client";

import { useMemo } from "react";
import { useUser } from "@/data/auth";
import { useScopedList } from "@/data/scoped";
import { useDB } from "@/data/store";
import { statsFor, type EnrollmentStats } from "@/domain/rules/training";
import type { B2BRequest, Certificate, Company, Enrollment, Learner, Session } from "@/domain/types";
import { certificateSite } from "../hooks";

export interface ClientData {
  company: Company | null;
  requests: B2BRequest[];
  learners: Learner[];
  enrollments: (Enrollment & { stats: EnrollmentStats })[];
  sessions: Session[];
  certificates: Certificate[];
}

/** Everything the company contact may see: strictly their own company (user.companyId), within site scope. */
export function useClientData(): ClientData {
  const user = useUser();
  const db = useDB();
  const requests = useScopedList("b2bRequests", "client.portal");
  const learners = useScopedList("learners", "client.portal");
  const enrollments = useScopedList("enrollments", "client.portal");
  const sessions = useScopedList("sessions", "client.portal");
  const certificates = useScopedList("certificates", "client.portal", certificateSite);
  return useMemo(() => {
    const companyId = user.companyId;
    const company = companyId ? (db.companies[companyId] ?? null) : null;
    if (!companyId) return { company, requests: [], learners: [], enrollments: [], sessions: [], certificates: [] };
    const myLearners = learners.filter((l) => l.companyId === companyId).sort((a, b) => a.lastName.localeCompare(b.lastName));
    const learnerIds = new Set(myLearners.map((l) => l.id));
    const myEnrollments = enrollments.filter((e) => learnerIds.has(e.learnerId) && e.status !== "cancelled").map((e) => ({ ...e, stats: statsFor(db, e) }));
    const sessionIds = new Set(myEnrollments.map((e) => e.sessionId));
    const enrollmentIds = new Set(myEnrollments.map((e) => e.id));
    return {
      company,
      requests: requests.filter((r) => r.companyId === companyId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      learners: myLearners,
      enrollments: myEnrollments,
      sessions: sessions.filter((s) => s.companyId === companyId || sessionIds.has(s.id)).sort((a, b) => b.startDate.localeCompare(a.startDate)),
      certificates: certificates.filter((c) => enrollmentIds.has(c.enrollmentId)),
    };
  }, [user.companyId, db, requests, learners, enrollments, sessions, certificates]);
}
