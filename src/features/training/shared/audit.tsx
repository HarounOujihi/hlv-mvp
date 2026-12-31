"use client";

import { useCallback } from "react";
import { useTranslations } from "@/lib/i18n";

type AuditKey =
  | "sessionCreate" | "sessionStatus" | "sessionCancel" | "sessionClose"
  | "slotReschedule" | "slotChangeTrainer" | "slotCancel" | "slotOverride" | "slotStart" | "slotClose"
  | "enrollmentAdd" | "enrollmentValidate" | "enrollmentWaitlist" | "enrollmentCancel" | "enrollmentRequest"
  | "attendanceMark" | "attendanceCorrect" | "certificateIssue" | "certificateRevoke"
  | "courseCreate" | "courseUpdate" | "courseStatus" | "courseDuplicate"
  | "learnerCreate" | "trainerAvailability" | "b2bStatus" | "b2bLost" | "b2bComment" | "exportCsv" | "accessDenied";

const ACTION_KEYS: Record<string, AuditKey> = {
  "session.create": "sessionCreate",
  "session.status": "sessionStatus",
  "session.cancel": "sessionCancel",
  "session.close": "sessionClose",
  "slot.reschedule": "slotReschedule",
  "slot.change_trainer": "slotChangeTrainer",
  "slot.cancel": "slotCancel",
  "slot.conflict_override": "slotOverride",
  "slot.start": "slotStart",
  "slot.close": "slotClose",
  "enrollment.add": "enrollmentAdd",
  "enrollment.validate": "enrollmentValidate",
  "enrollment.waitlist": "enrollmentWaitlist",
  "enrollment.cancel": "enrollmentCancel",
  "enrollment.request": "enrollmentRequest",
  "attendance.mark": "attendanceMark",
  "attendance.correct": "attendanceCorrect",
  "certificate.issue": "certificateIssue",
  "certificate.revoke": "certificateRevoke",
  "course.create": "courseCreate",
  "course.update": "courseUpdate",
  "course.status": "courseStatus",
  "course.duplicate": "courseDuplicate",
  "learner.create": "learnerCreate",
  "trainer.availability": "trainerAvailability",
  "b2b.status": "b2bStatus",
  "b2b.lost": "b2bLost",
  "b2b.comment": "b2bComment",
  "export.csv": "exportCsv",
  "access.denied": "accessDenied",
};

/** Audit action code → label in the viewer's language (unknown codes are shown as is). */
export function useAuditLabel(): (action: string) => string {
  const t = useTranslations("training");
  return useCallback((action: string) => {
    const k = ACTION_KEYS[action];
    return k ? t(`history.action.${k}`) : action;
  }, [t]);
}
