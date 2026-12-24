// packages/portal/src/keys.ts - Focus for people on a keyboard, the same in every portal: rings show only while someone moves by
// keyboard (html[data-keys]; the rule is in @neon1llc/tokens neon1.css, which hides every ring without it), and focus is put back
// when the control that held it goes away.


// Keys that move focus rather than type; an arrow in a field moves the caret, so it doesn't count there
const MOVES = new Set(["Tab", "F6", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"]);
const FIELD = "input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, select, [contenteditable='true']";

/** What takes keyboard focus, in page order */
export const FOCUSABLE = "a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1']), summary";

/** Keys typed in a field are the field's */
export const inField = (t: EventTarget | null) => t instanceof Element && t.matches(FIELD);


// A press often removes or disables the control that had focus (a busy button, a panel that closes, a button that becomes
// a form), which drops a keyboard user at the top of the page. Focus is put back: on the same control once it can take
// it; from a closed window or menu, on what opened it; otherwise on the first control of what still holds its place
function keepFocus(root: HTMLElement) {
  const trail: { el: HTMLElement; holders: HTMLElement[] }[] = [];
  let timer = 0;
  const off = (el: Element) => el.matches(":disabled");
  const takes = (el: HTMLElement) => el.isConnected && !off(el) && !el.closest("[inert]") && el.getClientRects().length > 0;
  const restore = () => {
    const now = document.activeElement;
    const last = trail[trail.length - 1];
    if (!last || !root.hasAttribute("data-keys") || (now && now !== document.body)) return;
    const { el, holders } = last;
    // Busy: the next change to the page brings this round again
    if (el.isConnected && off(el) && el.getClientRects().length) return;
    if (takes(el)) return el.focus();
    const over = holders.find((h) => h.matches("dialog, [role=dialog], [role=alertdialog], [role=menu], [popover], .menu"));
    if (over && !takes(over)) {
      const opener = [...trail].reverse().find((t) => !over.contains(t.el) && takes(t.el));
      if (opener) return opener.el.focus();
    }
    const holder = holders.find((h) => h.isConnected && h.getClientRects().length);
    const next = holder && holder !== document.body ? [...holder.querySelectorAll<HTMLElement>(FOCUSABLE)].find(takes) : undefined;
    if (next) return next.focus();
    const main = document.querySelector<HTMLElement>("#main, main");
    if (main) { main.tabIndex = -1; main.focus({ preventScroll: true }); }
  };
  const soon = () => { window.clearTimeout(timer); timer = window.setTimeout(restore, 80); };
  addEventListener("focusin", (e) => {
    const el = e.target;
    if (!(el instanceof HTMLElement)) return;
    const holders: HTMLElement[] = [];
    for (let n = el.parentElement; n; n = n.parentElement) holders.push(n);
    trail.push({ el, holders });
    if (trail.length > 12) trail.shift();
  });
  addEventListener("focusout", soon);
  new MutationObserver(() => { if (root.hasAttribute("data-keys") && document.activeElement === document.body) soon(); })
    .observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["disabled", "hidden", "open", "style", "class"] });
}


/** Installs the listeners; call it once, as the app starts */
export function keyboardRings() {
  const root = document.documentElement;
  keepFocus(root);
  addEventListener("keydown", (e) => {
    if (MOVES.has(e.key) && !(e.key.startsWith("Arrow") && inField(e.target))) root.dataset.keys = "";
  }, true);
  // Any pointer or touch puts the rings away again
  addEventListener("pointerdown", () => { delete root.dataset.keys; }, true);
}
