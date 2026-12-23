// packages/ui/src/look.js - What a first paint needs to know about a look: the theme names, modes, motions, the size steps, and which
// themes carry the effects layer or the quiet accent blend. The palettes themselves (pairs.js) load only with the settings dialog;
// the stylesheets carry the colors, so the page needs nothing more than these names to set its root attributes.

export const THEMES = ["sentinel", "matrix", "harbor", "ember", "dusk", "ink"];
export const MODES = ["light", "dark", "system"];
// Size is two settings. Controls (bars, menus, buttons, the gear, the pill) run 50% to 150%; content (the type, spacing and width of what is read)
// runs 50% to 200%. Both in steps of 10, native range sliders snapping to these. The older single size (75 to 150 in 12.5s) migrates to controls.
export const SCALE_MIN = 50, SCALE_MAX = 150, SCALE_STEP = 10;
export const CONTENT_MIN = 50, CONTENT_MAX = 200, CONTENT_STEP = 10;
const steps = (lo, hi, st) => Array.from({ length: (hi - lo) / st + 1 }, (_, i) => lo + i * st);
export const SCALES = steps(SCALE_MIN, SCALE_MAX, SCALE_STEP);
export const CONTENTS = steps(CONTENT_MIN, CONTENT_MAX, CONTENT_STEP);
const snap = (v, lo, hi, st) => { const n = Number(v); if (!Number.isFinite(n)) return 100; const c = Math.min(hi, Math.max(lo, n)); return lo + Math.round((c - lo) / st) * st; };
/** Any number (or an older stored 87.5 or 112.5) snapped to the nearest control step inside the range; anything else is 100 */
export const snapScale = (v) => snap(v, SCALE_MIN, SCALE_MAX, SCALE_STEP);
export const snapContent = (v) => snap(v, CONTENT_MIN, CONTENT_MAX, CONTENT_STEP);
export const MOTIONS = ["full", "reduced"];

// Which themes turn on the effects layer, and which draw the quiet accent blend (bar underline, card title rule, primary button).
// pairs.js repeats both per theme; a test holds the two in step.
export const EFFECTS = { matrix: "matrix" };
export const RULED = ["harbor", "ember", "dusk", "ink"];
