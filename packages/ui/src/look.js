// packages/ui/src/look.js - What a first paint needs to know about a look: the theme names, modes, motions, the size steps, and which
// themes carry the effects layer or the quiet accent blend. The palettes themselves (pairs.js) load only with the settings dialog;
// the stylesheets carry the colors, so the page needs nothing more than these names to set its root attributes.

export const THEMES = ["sentinel", "matrix", "harbor", "ember", "dusk", "ink"];
export const MODES = ["light", "dark", "system"];
// Size: 75% to 150% in steps of 12.5, a native range slider snapping to these
export const SCALE_MIN = 75, SCALE_MAX = 150, SCALE_STEP = 12.5;
export const SCALES = Array.from({ length: (SCALE_MAX - SCALE_MIN) / SCALE_STEP + 1 }, (_, i) => SCALE_MIN + i * SCALE_STEP);
/** Any number (or older stored 112) snapped to the nearest step inside the range; anything else is 100 */
export const snapScale = (v) => { const n = Number(v); if (!Number.isFinite(n)) return 100; const c = Math.min(SCALE_MAX, Math.max(SCALE_MIN, n)); return SCALE_MIN + Math.round((c - SCALE_MIN) / SCALE_STEP) * SCALE_STEP; };
export const MOTIONS = ["full", "reduced"];

// Which themes turn on the effects layer, and which draw the quiet accent blend (bar underline, card title rule, primary button).
// pairs.js repeats both per theme; a test holds the two in step.
export const EFFECTS = { matrix: "matrix" };
export const RULED = ["harbor", "ember", "dusk", "ink"];
