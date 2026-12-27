// desktop-scale.mjs - Makes the desktop interface 1.25 times its written size; phones and print keep the written sizes.
// Run at build time over a product's CSS. px becomes rem, the root font size grows on a desktop (a wide screen with a mouse),
// and width queries move by the same factor, so a page reflows as it does under browser zoom. A person's own size
// settings (--ctl-user, --content-user) multiply on top, so 100% means this size.
// Prior art: postcss-pxtorem (px to rem), and browser zoom for how breakpoints should follow.

export const SCALE = 1.25;
export const DESKTOP = "(min-width: 1024px) and (hover: hover) and (pointer: fine)";
// :where() so a product's own root size (times var(--u)) can stand in front of this one
const ROOT = `\n@media screen and ${DESKTOP} { :where(:root) { --u: ${SCALE}; font-size: ${SCALE * 100}%; } }\n`;

const num = (n) => +n.toFixed(4);
// Where a width step falls on a desktop. It follows the size, but never past 1280px for a step written at or below 1280px,
// so a laptop keeps its columns, rails, and full menu
const step = (n) => (n > 1280 ? n * SCALE : Math.min(n * SCALE, 1280));

/** A media query list with widths that follow the desktop size. Also for matchMedia in scripts */
export function scaleQuery(list) {
  if (!/(min|max)-width:\s*[\d.]+px/.test(list)) return list;
  return list.split(",").map((part) => {
    const q = part.trim();
    if (/^print\b|^not\b/.test(q)) return q;
    const wide = q.replace(/(min|max)-width:\s*([\d.]+)px/g, (_, side, n) => `${side}-width: ${num(side === "min" ? step(+n) : step(+n + 1) - 1)}px`);
    return `${wide} and ${DESKTOP}, ${q} and (not (${DESKTOP}))`;
  }).join(", ");
}

// comments, strings, url() pass through untouched; an @media prelude is rewritten; every other px length becomes rem
const TOKEN = /(\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|url\([^)]*\))|@media\s*([^{;]+)\{|(?<![\w.#-])(-?(?:\d*\.)?\d+)px\b/g;

/** One stylesheet, scaled. Lengths under 3px (hairlines, rounding steps) stay as written */
export function scaleCss(css, { root = false } = {}) {
  // "/* desktop-width: 1180px */" before a query names its desktop width where the scaled one would be wrong
  const named = css.replace(/\/\*\s*desktop-width:\s*([\d.]+)px\s*\*\/\s*@media\s*\((min|max)-width:\s*([\d.]+)px\)\s*\{/g,
    (_, wide, side, n) => `@media (${side}-width: ${wide}px) and ${DESKTOP}, (${side}-width: ${n}px) and (not (${DESKTOP})) /*scaled*/{`);
  const out = named.replace(TOKEN, (all, keep, query, px, offset) => {
    if (keep) return keep;
    if (query !== undefined) {
      // the tokens' own wide-screen step (--view-k) is part of today's size, so its widths stay
      if (query.includes("/*scaled*/")) return all;
      const body = named.slice(offset + all.length);
      return /^\s*:root\s*\{\s*--view-k:[^{}]*\}\s*\}/.test(body) ? all : `@media ${scaleQuery(query.trim())} {`;
    }
    return Math.abs(px) < 3 ? all : `${num(px / 16)}rem`;
  });
  // text sized from the window's width grows too
  const fluid = out.replace(/((?:font(?:-size)?|--fs-[\w-]+)\s*:[^;{}]*clamp\([^;{}]*)/g, (d) => d.includes("var(--u") ? d : d.replace(/(?<![\w.-])((?:\d*\.)?\d+)vw\b/g, "calc($1vw * var(--u, 1))"));
  return root ? fluid + ROOT : fluid;
}

/** Vite: scales every stylesheet in the build; the root rule joins each once, which repeats harmlessly */
export function desktopScale() {
  return {
    name: "neon1-desktop-scale",
    apply: "build",
    enforce: "post",
    generateBundle(_, bundle) {
      for (const file of Object.values(bundle)) if (file.type === "asset" && file.fileName.endsWith(".css")) file.source = scaleCss(String(file.source), { root: true });
    },
  };
}
