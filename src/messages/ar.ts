import type { Messages } from ".";
import assistant from "./ar/assistant.json";
import auth from "./ar/auth.json";
import common from "./ar/common.json";
import dashboard from "./ar/dashboard.json";
import enums from "./ar/enums.json";
import hr from "./ar/hr.json";
import lms from "./ar/lms.json";
import nav from "./ar/nav.json";
import notifications from "./ar/notifications.json";
import org from "./ar/org.json";
import training from "./ar/training.json";
import news from "./ar/news.json";
import comms from "./ar/comms.json";

export const arMessages: Messages = { common, nav, auth, enums, notifications, org, hr, training, lms, dashboard, assistant, news, comms };
