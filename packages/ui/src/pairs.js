// packages/ui/src/pairs.js - The theme pairs: one row per pair, each with a light and a dark side. This is the one source: the
// swatches in <n1-settings> read it, and scripts/gen-pairs.mjs derives packages/tokens/src/styles/pairs.css from it (surfaces,
// muted ink, rules, state colors), then the contrast test holds every derived token to WCAG AA.
// Sentinel and Matrix are listed for their swatches; their palettes live in the products' own stylesheets (Matrix keeps its rain).

export const THEMES = ["sentinel", "matrix", "harbor", "ember", "dusk", "ink"];
export const MODES = ["light", "dark", "system"];
export const SCALES = [100, 112, 125];
export const MOTIONS = ["full", "reduced"];

// ground, ink, accent; blend is the two-stop gradient used on a few accents (bar underline, card title rule, primary button, gear hover)
export const PAIRS = {
  sentinel: { label: "sentinel", light: { ground: "#F2F4F2", ink: "#18271D", accent: "#246F38" }, dark: { ground: "#0F0A0D", ink: "#F2F4F2", accent: "#79CF91" } },
  matrix: { label: "matrix", light: { ground: "#F2F4F2", ink: "#12241A", accent: "#035704" }, dark: { ground: "#0D0208", ink: "#EDF1ED", accent: "#6CFFA8" } },
  harbor: {
    label: "harbor",
    light: { ground: "#F4F6F9", ink: "#14202E", accent: "#1F5FAF", blend: ["#1F5FAF", "#0B7A83"] },
    dark: { ground: "#0E141C", ink: "#DCE6F2", accent: "#7FB2F0", blend: ["#7FB2F0", "#5FD0C9"] },
  },
  ember: {
    label: "ember",
    light: { ground: "#FAF6F1", ink: "#2A1D16", accent: "#A94E27", blend: ["#A94E27", "#B03A5B"] },
    dark: { ground: "#17110D", ink: "#F1E3D6", accent: "#F29A62", blend: ["#F29A62", "#F27C9A"] },
  },
  dusk: {
    label: "dusk",
    light: { ground: "#F7F5FB", ink: "#1F1830", accent: "#6B46C1", blend: ["#6B46C1", "#B03A7F"] },
    dark: { ground: "#120F1C", ink: "#E6E0F5", accent: "#B79CFF", blend: ["#B79CFF", "#F08AB8"] },
  },
  ink: {
    label: "ink",
    light: { ground: "#FFFFFF", ink: "#000000", accent: "#000000" },
    dark: { ground: "#000000", ink: "#FFFFFF", accent: "#FFFFFF" },
  },
};

// The pairs this file derives CSS for (sentinel and matrix are not generated)
export const GENERATED = ["harbor", "ember", "dusk", "ink"];
