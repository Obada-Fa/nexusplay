/** Asks the browser to keep the screen on until the returned function is called. The browser drops it whenever the page is
 *  hidden, so it is asked again each time the page is back. Without the feature (plain http, older browser) nothing happens. */
export function keepAwake(doc: Document = document, nav: Navigator = navigator): () => void {
  let lock: WakeLockSentinel | null = null, asking = false, wanted = true;
  const ask = async () => {
    if (!wanted || asking || lock || doc.visibilityState !== "visible" || !nav.wakeLock) return;
    asking = true;
    try {
      const got = await nav.wakeLock.request("screen");
      if (wanted) { lock = got; got.addEventListener("release", () => { lock = null; }); }
      else await got.release();
    } catch { /* refused, for example on an empty battery */ }
    asking = false;
  };
  void ask();
  doc.addEventListener("visibilitychange", ask);
  return () => {
    wanted = false;
    doc.removeEventListener("visibilitychange", ask);
    lock?.release().catch(() => {});
  };
}
