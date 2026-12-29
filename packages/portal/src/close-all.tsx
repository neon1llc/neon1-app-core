// packages/portal/src/close-all.tsx - One wide up arrow under a group of dropdowns that closes them all. Render it as the
// last child of the element that holds the group. It shows only while a dropdown in that element is open and takes no room
// otherwise. A press closes them slowly, fading the arrow on the same time, then leaves the reader at the top of the group's
// section with keyboard focus on its heading. The look is .n1-slab and .n1-closeall in @neon1llc/tokens (neon1.css).
import { useEffect, useRef } from "react";

const T = 1.25; // seconds, as neon1.tech's close-all

export function CloseAll(): React.JSX.Element {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const bar = ref.current!, group = bar.parentElement!;
    const open = () => [...group.querySelectorAll<HTMLDetailsElement>("details[open]:not(.closing)")];
    // One left open inside a closed one is out of sight: it asks for no arrow, though a press still closes it
    const seen = () => open().filter((d) => !d.parentElement!.closest("details:not([open])"));
    const sync = () => {
      const on = group.querySelectorAll("details").length > 1 && seen().length > 0; // a lone dropdown is not a group
      bar.toggleAttribute("data-on", on);
      // A group laid out with a gap would give the arrow that gap too, shown or not: take it back, so hidden it adds nothing
      // and shown it sits neon1.css's space under the group
      const gap = parseFloat(getComputedStyle(group).rowGap) || 0;
      bar.style.marginBlockStart = gap ? (on ? `calc(var(--sp-4) - ${gap}px)` : `${-gap}px`) : "";
    };
    sync();
    const watch = new MutationObserver(sync);
    watch.observe(group, { subtree: true, childList: true, attributes: true, attributeFilter: ["open", "class"] });

    const press = () => {
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches || !!document.querySelector('[data-motion="off"], [data-motion="reduce"]');
      const time = still ? 0 : T * 1000;
      bar.style.setProperty("--closeall-t", `${T}s`);
      for (const d of open()) {
        const summary = d.querySelector<HTMLElement>(":scope > summary");
        // A dropdown hidden inside a closed one has nothing to animate
        if (!time || !summary || !d.animate || d.parentElement!.closest("details:not([open])")) { d.open = false; continue; }
        const box = getComputedStyle(d);
        const shut = summary.getBoundingClientRect().height + ["paddingTop", "paddingBottom", "borderTopWidth", "borderBottomWidth"].reduce((n, k) => n + (parseFloat(box[k as "paddingTop"]) || 0), 0);
        d.style.setProperty("--t-open", `${T / 0.85}s`); // the shared arrow turns back at 0.85 of --t-open
        d.classList.add("closing");
        d.style.overflow = "hidden";
        const run = d.animate({ height: [`${d.getBoundingClientRect().height}px`, `${shut}px`] }, { duration: time, easing: "cubic-bezier(.25, .8, .25, 1)", fill: "forwards" });
        void run.finished.catch(() => {}).then(() => {
          d.open = false;
          run.cancel();
          d.classList.remove("closing");
          d.style.overflow = "";
          d.style.removeProperty("--t-open");
        });
      }
      sync();

      // The top of the group's section, under any fixed bar, as a menu link lands
      const section = group.closest<HTMLElement>("section, article") ?? group;
      const head = document.querySelector<HTMLElement>(".top")?.offsetHeight ?? 0;
      const margin = section.style.scrollMarginTop;
      section.style.scrollMarginTop = `${head + 16}px`;
      section.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
      section.style.scrollMarginTop = margin;
      const title = section.querySelector<HTMLElement>("h1, h2, h3") ?? section;
      if (!title.hasAttribute("tabindex")) title.tabIndex = -1;
      title.focus({ preventScroll: true });
    };
    bar.addEventListener("click", press);
    return () => { watch.disconnect(); bar.removeEventListener("click", press); };
  }, []);
  return <button ref={ref} type="button" className="n1-slab n1-closeall" aria-label="Close all"><span className="arr" aria-hidden="true" /></button>;
}
