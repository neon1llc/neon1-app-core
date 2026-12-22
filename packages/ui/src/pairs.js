// packages/ui/src/pairs.js - The theme pairs: one row per pair, each with a light and a dark side. This is the one source: the
// swatches in <n1-settings> read it, and scripts/gen-pairs.mjs derives packages/tokens/src/styles/pairs.css from it (surfaces,
// muted ink, rules, state colors), then the contrast test holds every derived token to WCAG AA.
// Sentinel and Matrix pin the exact values their products have always painted; their effects (rain, rabbit, glow) are a separate layer.

export const THEMES = ["sentinel", "matrix", "harbor", "ember", "dusk", "ink"];
export const MODES = ["light", "dark", "system"];
// Size: 75% to 150% in steps of 12.5, a native range slider snapping to these
export const SCALE_MIN = 75, SCALE_MAX = 150, SCALE_STEP = 12.5;
export const SCALES = Array.from({ length: (SCALE_MAX - SCALE_MIN) / SCALE_STEP + 1 }, (_, i) => SCALE_MIN + i * SCALE_STEP);
/** Any number (or older stored 112) snapped to the nearest step inside the range; anything else is 100 */
export const snapScale = (v) => { const n = Number(v); if (!Number.isFinite(n)) return 100; const c = Math.min(SCALE_MAX, Math.max(SCALE_MIN, n)); return SCALE_MIN + Math.round((c - SCALE_MIN) / SCALE_STEP) * SCALE_STEP; };
export const MOTIONS = ["full", "reduced"];

// Every theme is only a palette: ground, ink, accent for each side, with an optional blend (the two-stop gradient used on a few
// accents: bar underline, card title rule, primary button, gear hover) and an optional `x` that pins roles the generator would
// otherwise derive (Sentinel and Matrix pin the exact values they have always had). scripts/gen-pairs.mjs turns a side into the
// one fixed set of role tokens (ground, surface, surface-2, ink, ink-soft, muted, rule, accent, accent-ink, accent-blend, focus,
// err, warn, ok, glow, shadow). A component reads roles, never a theme's name. `rule` says the theme draws the blend as the bar underline and card title rule (the quiet themes do; Sentinel and Matrix keep their flat lines). `effects` names the opt-in layer a theme turns on
// (rain, white rabbit, neon glow, mono type): the palette alone never changes layout.
export const PAIRS = {
  sentinel: {
    label: "sentinel", effects: null,
    light: { ground: "#F2F4F2", ink: "#18271D", accent: "#246F38", x: { surface: "#FCFDFB", surface2: "#E7EFE6", inkSoft: "#384D3F", muted: "#526858", faint: "#5B705F", accentInk: "#F2F4F2", err: "#A12B1F", warn: "#8A5300", ok: "#18692C", cardTop: "#FFFFFF", cardBottom: "#EDF4EC", band: "#204D2D", ramp: ["#174B27", "#246F38", "#2F7A42", "#337D46"], glow: "#246F38" } },
    dark: { ground: "#0F0A0D", ink: "#F2F4F2", accent: "#79CF91", x: { surface: "#1A1412", surface2: "#0A0608", inkSoft: "#D3D9D4", muted: "#B2BDB4", faint: "#9AA89C", accentInk: "#0F0A0D", err: "#FF9A8F", warn: "#E8B35A", ok: "#7CC59A", cardTop: "#2D2522", cardBottom: "#1A1412", band: "#1B2820", ramp: ["#56AB70", "#72BF89", "#91D3A4", "#B2E5BF"], glow: "#79CF91" } },
  },
  matrix: {
    label: "matrix", effects: "matrix",
    light: { ground: "#F2F4F2", ink: "#12241A", accent: "#035704", x: { surface: "#FFFFFF", surface2: "#E8ECE8", inkSoft: "#3B4A40", muted: "#56665C", faint: "#58685E", accentInk: "#FFFFFF", err: "#A12B1F", warn: "#8A5300", ok: "#18692C", cardTop: "#FFFFFF", cardBottom: "#EEF2EE", band: "#012B02", glow: "#00E676" } },
    dark: { ground: "#0F0A0D", ink: "#EDF1ED", accent: "#6CFFA8", x: { surface: "#17110F", surface2: "#0A0608", inkSoft: "#E3E7E4", muted: "#CBD1CC", faint: "#B1B8B2", accentInk: "#0F0A0D", err: "#FF8A80", warn: "#FFB547", ok: "#7CC59A", cardTop: "#261E1C", cardBottom: "#17110F", band: "#17110F", glow: "#00E676", frame: "#0D0208" } },
  },
  harbor: {
    label: "harbor", effects: null, rule: true,
    light: { ground: "#F4F6F9", ink: "#14202E", accent: "#1F5FAF", blend: ["#1F5FAF", "#0B7A83"] },
    dark: { ground: "#0E141C", ink: "#DCE6F2", accent: "#7FB2F0", blend: ["#7FB2F0", "#5FD0C9"] },
  },
  ember: {
    label: "ember", effects: null, rule: true,
    light: { ground: "#FAF6F1", ink: "#2A1D16", accent: "#A94E27", blend: ["#A94E27", "#B03A5B"] },
    dark: { ground: "#17110D", ink: "#F1E3D6", accent: "#F29A62", blend: ["#F29A62", "#F27C9A"] },
  },
  dusk: {
    label: "dusk", effects: null, rule: true,
    light: { ground: "#F7F5FB", ink: "#1F1830", accent: "#6B46C1", blend: ["#6B46C1", "#B03A7F"] },
    dark: { ground: "#120F1C", ink: "#E6E0F5", accent: "#B79CFF", blend: ["#B79CFF", "#F08AB8"] },
  },
  ink: {
    label: "ink", effects: null, rule: true,
    light: { ground: "#FFFFFF", ink: "#000000", accent: "#000000" },
    dark: { ground: "#000000", ink: "#FFFFFF", accent: "#FFFFFF" },
  },
};

// The themes this file derives CSS for: all of them
export const GENERATED = THEMES;
