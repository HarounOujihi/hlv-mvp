// Shared by the server-rendered root layout (pre-paint script) and the client session store.
export const SESSION_KEY = "hlv-session";
/** localStorage default for a fresh tab / Capacitor cold start. */
export const LAST_SESSION_KEY = "hlv-last-session";

/** Inline script run before first paint: sets <html lang dir> from the tab session. */
export const PRE_PAINT_LOCALE_SCRIPT = `(function(){try{var s=sessionStorage.getItem("${SESSION_KEY}");var l=null;if(s){l=(JSON.parse(s).state||{}).locale}if(!l){var t=localStorage.getItem("${LAST_SESSION_KEY}");if(t){l=JSON.parse(t).locale}}if(!l){var n=(navigator.language||"fr").slice(0,2);l=(n==="ar"||n==="en")?n:"fr"}document.documentElement.lang=l;document.documentElement.dir=l==="ar"?"rtl":"ltr"}catch(e){}})();`;
