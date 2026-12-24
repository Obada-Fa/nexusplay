/** Copies text. The clipboard API needs https or localhost; the TV page is often open on http://192.168.…, where only the old way works. */
export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch {} // Also when navigator.clipboard is missing.
  const box = document.createElement("textarea");
  box.value = text; box.readOnly = true; box.style.cssText = "position:fixed;top:0;opacity:0";
  const focused = document.activeElement;
  document.body.append(box); box.select();
  let done = false;
  try { done = document.execCommand("copy"); } catch {}
  box.remove();
  if (focused instanceof HTMLElement) focused.focus();
  return done;
}
