import type { Locale } from "@/domain/types";
import assistant from "./fr/assistant.json";
import auth from "./fr/auth.json";
import common from "./fr/common.json";
import dashboard from "./fr/dashboard.json";
import enums from "./fr/enums.json";
import hr from "./fr/hr.json";
import lms from "./fr/lms.json";
import nav from "./fr/nav.json";
import notifications from "./fr/notifications.json";
import org from "./fr/org.json";
import training from "./fr/training.json";
import news from "./fr/news.json";
import comms from "./fr/comms.json";

/** French is the source of truth for keys; `en`/`ar` must match this shape (enforced by tsc). */
export const frMessages = { common, nav, auth, enums, notifications, org, hr, training, lms, dashboard, assistant, news, comms };

export type Messages = typeof frMessages;

/** Locale is chosen at runtime by the user, so en/ar bundles load on demand. */
export async function loadMessages(locale: Locale): Promise<Messages> {
  if (locale === "en") return (await import("./en")).enMessages;
  if (locale === "ar") return (await import("./ar")).arMessages;
  return frMessages;
}
