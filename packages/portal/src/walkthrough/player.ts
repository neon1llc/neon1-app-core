// packages/portal/src/walkthrough/player.ts - The guided walkthrough's engine: a cursor that moves, hovers, clicks, drags, and types on
// the real portal, someone's thoughts riding beside it, and a player that runs a show section by section. Every step checks for pause
// and for a jump, so Back, Next, and the section list cut cleanly, and a stumble recovers on its own before it asks for a choice.
// It knows nothing about the app: a Host says how to move, save, and restore it. 1NEON's walkthroughs set the behavior.


import { about, aim, boxes, boxOf, clashes, clearArea, faults, join, keepOff, passing, scrollers, seat, settle, watch, words, type Box } from "./framing.ts";
import { keepAwake } from "./awake.ts";


/** What the player needs from the app it plays on */
export interface Host {
  /** The page showing, as the app writes it, and how to go to another */
  here(): string;
  navigate(path: string): void;
  /** Resolves once the app's data is ready to save */
  ready(): Promise<void>;
  /** Everything the story can change, so a chapter can be played again from its start: data, sign-in, storage. The page is kept apart */
  snapshot(): unknown;
  /** Puts a snapshot back and draws the app afresh on `path` */
  restore(saved: unknown, path: string): Promise<void> | void;
  /** Reads again whatever is on screen, after someone else changed it */
  refresh(): Promise<void> | void;
  /** Whose cursor and thoughts these are */
  who(): string;
  /** Remembers the section playing, for a refresh to come back to */
  remember(at: { show: string; section: string; alone: boolean }): void;
  /** True once someone asked for less motion */
  calm(): boolean;
  /** What scrolls the page */
  scroller(): Element;
  /** The menu: its links, and the button, opened panel, and scrim of one that is tucked away */
  menu: { links: string; button?: string[]; open?: string; scrim?: string };
  /** What the app's own links start with and its paths leave out ("/1NEON/live"), when they do */
  base?: string;
  /** Page parts outside #root that act as the app does while it plays */
  beside?: string;
  /** Closes anything of the app's own a cut section may leave open */
  tidy?(): void;
  /** Where the chosen speed is kept, and under what name */
  store(): Pick<Storage, "getItem" | "setItem">;
  speedKey: string;
  /** The app's own words above a control that say what it is for, such as a question's text; headings and labels are found without it */
  scene?: string;
  /** How fast 1x plays here, against the pace the steps were written at: 0.7 is 30% slower. 1 when left out */
  pace?: number;
  /** Told when the page becomes the visitor's to try, and when the story takes it back */
  exploring?(on: boolean): void;
  /** Something in the way of a target, such as a chat button over a field; returns true once it moved it */
  clear?(target: Target): boolean;
  /** For one section played on its own: how its person comes in before it. Left out, it starts on its first page */
  enter?(section: Section, path: string): Section | undefined;
}


/** One major section of a show */
export interface Section {
  id: string;
  title: string;
  run: (s: Stage) => Promise<void>;
  /** Whose screen it is, said in the bar ("Theo, 10") */
  who?: string;
  /** Can play on its own, from a link; and why its person comes, for a host whose people sign in first */
  why?: string;
}

/** A show: the whole project, or a short demo of one thing. Shorts can start signed in, on a page */
export interface Show {
  id: string;
  title: string;
  /** One line for the menu */
  blurb: string;
  sections: Section[];
  /** The page it starts on */
  path?: string;
  /** Said when it ends, as the end card's heading */
  end?: string;
  /** The card shown before Start: a heading (the show's title when left out) and a few short paragraphs */
  intro?: { heading?: string; text: string[] };
  /** One or two sentences under the end card's heading: what just happened, in plain words */
  recap?: string;
  /** How long it takes at the default speed, said before it starts ("about two minutes"). The browser
   * check times every walkthrough and fails when this is far from the truth */
  length?: string;
}

/** What the controls show */
export interface View {
  index: number;
  title: string;
  /** Whose screen it is, when the section says */
  who: string;
  /** The narration for what's on screen now, shown in the band under the controls */
  caption: string;
  /** The player's own state in words, shown in the bar ("Paused…", "Skipping ahead…"); empty while it plays */
  note: string;
  progress: number;
  paused: boolean;
  skipping: boolean;
  /** How far the setup behind the loading screen has come, from 0 to 1 (only while `skipping`) */
  loading: number;
  done: boolean;
  /** Not started yet: the intro card is up, waiting on Start */
  idle: boolean;
  /** Stopped on a step it couldn't play, after trying again twice; the bar offers ways on */
  failed: boolean;
}


// Thrown through a running section when someone jumps elsewhere; never shown
class Cut extends Error {}

// Wait, in milliseconds
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// Typing at a steady, readable pace (before speed scaling): an even beat per letter with a little
// give, a slightly longer one between words, and a small breath after punctuation
const beat = (ch: string) => (/[.,;:!?…]/.test(ch) ? 150 : ch === " " ? 95 : 62 + Math.random() * 14);
// Milliseconds a caption stays up for each of its characters, at least: 20 characters a second, the usual limit for subtitles
const READ = 50;
// How long a result that came into view is held, by its length
const readable = (el: Element) => Math.min(1500, 350 + (el.textContent ?? "").trim().length * 9);
// Is a point on this?
const inside = (el: Element, at: { x: number; y: number }) => { const r = el.getBoundingClientRect(); return at.x >= r.left && at.x <= r.right && at.y >= r.top && at.y <= r.bottom; };
// What shows of a part that scrolls on its own, within the clear part of the screen and under a heading that stays at its top
const inner = (el: Element, area: Box, but?: Element) => {
  const r = el.getBoundingClientRect();
  const heads = [...el.querySelectorAll(":scope > *, :scope > * > *")].filter((h) => !(but && h.contains(but)) && getComputedStyle(h).position === "sticky").map((h) => h.getBoundingClientRect()).filter((h) => h.height > 0 && h.height < 110 && h.top <= r.top + 6);
  return { top: Math.max(r.top + 8, area.top, ...heads.map((h) => h.bottom + 8)), bottom: Math.min(r.bottom - 8, area.bottom) };
};
const frame = () => new Promise((r) => requestAnimationFrame(() => r(undefined)));
// Smooth start and stop for every movement
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
// Reduced motion: the cursor still shows where things happen, but it steps instead of gliding
let calm = () => false;


/** Is this element on screen and not hidden? Anything inert doesn't count, a person couldn't click
 * it: the menu tucked off the left edge, or the page behind the open menu. Something merely scrolled
 * out of view (a board column off to the side) still counts, since reaching it scrolls it in */
function visible(el: Element) {
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return false;
  // The portal itself is inert while playing (keyboard isolation); anything inert inside it still
  // doesn't count, nor do the pretend windows the player made inert
  const shut = el.closest("[inert]");
  if (shut && !shut.hasAttribute("data-live-inert") && !(playing && shut.matches(BESIDE))) return false;
  const cs = getComputedStyle(el);
  return cs.visibility !== "hidden" && cs.display !== "none" && Number(cs.opacity) > 0.05;
}


/** A target: a CSS selector, optionally narrowed to elements whose text includes some words, or a
 * function that finds the element itself (for things inside a pretend email) */
export type Target = string | { sel: string; text?: string | RegExp; within?: string; nth?: number } | (() => HTMLElement | null | undefined);

/** Why a target can't be found, for the console: nothing matches, or what keeps the first match out of reach */
function missing(t: Target): string {
  if (typeof t === "function") return "";
  const sel = typeof t === "string" ? t : t.sel;
  const all = [...document.querySelectorAll<HTMLElement>(sel)];
  const at = self.location.pathname;
  // With nothing to match, what the page is showing says why: still loading, an error, another page
  const showing = (document.querySelector<HTMLElement>("#main") ?? document.body).innerText.replace(/\s+/g, " ").trim().slice(0, 90);
  if (!all.length) return ` (nothing matches on ${at}, which shows "${showing}")`;
  const el = all[0]!;
  const r = el.getBoundingClientRect();
  const shut = el.closest("[inert]");
  const cs = getComputedStyle(el);
  const why = r.width === 0 || r.height === 0 ? "has no size"
    : shut && !shut.hasAttribute("data-live-inert") ? `is inside an inert <${shut.tagName.toLowerCase()} class="${shut.className}">`
    : cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) <= 0.05 ? "is hidden by its style"
    : `reads "${(el.innerText || "").trim().slice(0, 40)}"`;
  return ` (${all.length} on ${at}. The first ${why})`;
}

/** The first visible element matching a target, or undefined */
export function find(t: Target): HTMLElement | undefined {
  if (typeof t === "function") {
    const el = t();
    return el && visible(el) ? el : undefined;
  }
  const spec = typeof t === "string" ? { sel: t } : t;
  const root = spec.within ? document.querySelector(spec.within) ?? document : document;
  const all = [...root.querySelectorAll<HTMLElement>(spec.sel)].filter(visible).filter((el) => {
    if (spec.text === undefined) return true;
    const words = (el.innerText || el.getAttribute("aria-label") || (el as HTMLInputElement).value || "").replace(/\s+/g, " ").trim();
    return typeof spec.text === "string" ? words.toLowerCase().includes(spec.text.toLowerCase()) : spec.text.test(words);
  });
  return all[spec.nth ?? 0];
}


// --- Keyboard isolation and dialogs ----------------------------------------------------
// While the story plays, the portal underneath (#root) is inert: no pointer (the shield also
// covers it) and no keyboard, so Tab reaches only the controls and the exits, never Sign out or
// any other action behind them. The player's own steps still work there: they click and type
// through the DOM directly. Paused, the portal is live again for exploring.
//
// A native modal dialog sits in the browser's top layer and makes the rest of the page inert, the
// controls included. So here a dialog opens as a plain one drawn like a modal (live.css
// .live-modal), with the same contract kept by hand: focus moves into it, Escape closes it, the
// page behind it is inert while paused, and focus returns to what opened it.

// The playback's own layer: controls, cursor and thoughts, and the pretend windows
const LAYER = ".live-layer, .live-cursor, .live-think, .live-prop, .live-pop, .live-pass, .live-shield, .live-ghost";
// The pretend windows sit outside #root but act as the portal does; a host adds its own
let BESIDE = ".live-prop";
const FOCUSABLE = "[autofocus], a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])";
// Set by the player: true while the story moves on its own
let playing = false;
// Elements this file made inert to wall off an open dialog, to undo exactly those
let walled: HTMLElement[] = [];

// The open dialog on top, if any, and closing it the way Escape or the backdrop would
const topDialog = () => [...document.querySelectorAll<HTMLDialogElement>("dialog.live-modal[open]")].at(-1);
const dismiss = (d: HTMLDialogElement) => { if (d.dispatchEvent(new Event("cancel", { cancelable: true }))) d.close(); };

/** Make everything beside `keep` (and its ancestors) inert, up to the body, sparing the live layer
 * and anything already inert (the page's own state, which isn't ours to undo) */
function wallOff(keep: Element) {
  for (let el: Element | null = keep; el && el !== document.body; el = el.parentElement) {
    for (const sib of el.parentElement?.children ?? []) {
      if (sib === el || !(sib instanceof HTMLElement) || sib.inert || sib.matches(LAYER) || sib.matches("script, style")) continue;
      sib.inert = true;
      walled.push(sib);
    }
  }
}

/** Bring isolation in line with the state: playing walls off the portal; paused, an open dialog
 * walls off everything but itself and the controls */
function isolate() {
  for (const el of walled) el.inert = false;
  walled = [];
  const root = document.getElementById("root");
  if (root) {
    root.inert = playing;
    root.toggleAttribute("data-live-inert", playing);
  }
  for (const el of document.querySelectorAll<HTMLElement>(BESIDE)) el.inert = playing;
  const d = topDialog();
  if (!playing && d) wallOff(d);
}

// Pretend windows and popovers that appear mid-story take the current state at once
new MutationObserver((list) => {
  if (list.some((m) => [...m.addedNodes].some((n) => n instanceof Element && n.matches(BESIDE)))) isolate();
}).observe(document.body, { childList: true });

/** Outside the browser's top layer a dialog is held by whatever around it moves, filters, or stacks: a card clips it, a bar is drawn
 * over it. While it is open its ancestors do none of that; returns the way back */
function untrap(dialog: Element) {
  const held: Element[] = [];
  for (let el = dialog.parentElement; el && el !== document.body; el = el.parentElement) if (!el.classList.contains("live-untrap")) { el.classList.add("live-untrap"); held.push(el); }
  return () => { for (const el of held) el.classList.remove("live-untrap"); };
}

HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
  const back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  this.classList.add("live-modal");
  const trap = untrap(this);
  this.show();
  isolate();
  // Paused (someone exploring): focus goes into the dialog. Playing, the portal is inert anyway
  if (!playing) this.querySelector<HTMLElement>(FOCUSABLE)?.focus();
  this.addEventListener("close", () => {
    this.classList.remove("live-modal");
    trap();
    isolate();
    // Focus goes back to what opened it, if focus would otherwise be lost
    const lost = !document.activeElement || document.activeElement === document.body || this.contains(document.activeElement);
    if (!playing && lost && back?.isConnected && !back.closest("[inert]")) back.focus();
  }, { once: true });
};
// Escape closes the top dialog while paused; while playing, keys belong to the controls
document.addEventListener("keydown", (e) => {
  const d = topDialog();
  if (e.key !== "Escape" || !d || playing) return;
  e.preventDefault();
  dismiss(d);
});
// A tap outside the dialog closes it rather than reaching the page behind (the live layer excepted)
document.addEventListener("click", (e) => {
  const d = topDialog();
  const el = e.target as Element;
  if (!d || !e.isTrusted || d.contains(el) || el.closest(".live-bar, .live-list, .live-prop, .live-shield")) return;
  e.preventDefault();
  e.stopPropagation();
  dismiss(d);
}, true);

// --- No slides out of sight ------------------------------------------------------------
// A view transition draws its page a frame or more after the click. Out of sight the steps follow one
// another in a few milliseconds, so the next page would be asked for first and the slide's page drawn
// over it. While the player runs fast the browser's transitions are put away, and pages change at once

// A document that may have view transitions
type Slides = { startViewTransition?: unknown };
// The browser's transition function while it's put away
let held: unknown;
function instant(on: boolean) {
  const d = document as unknown as Slides;
  if (on && d.startViewTransition) {
    held = d.startViewTransition;
    d.startViewTransition = undefined;
  } else if (!on && held) {
    d.startViewTransition = held;
    held = undefined;
  }
}


// --- The client's thoughts ------------------------------------------------------------


/**
 * What the person is thinking, in a box near the cursor, so the eye can follow the cursor and read at
 * once. It is always right under or right over the pointer, whichever covers less of the step and
 * its result (see framing.ts), and moves with it. Screen readers hear each new thought.
 */
class Thought {
  readonly el: HTMLDivElement;
  who = "";
  private name: HTMLSpanElement;
  private txt: HTMLSpanElement;
  w = 0;
  h = 0;
  private on = false;
  /** What the step is about, which the box stays off: the thing used comes first */
  parts: Element[] = [];
  constructor() {
    this.el = document.createElement("div");
    this.el.className = "live-think";
    this.el.setAttribute("role", "status");
    this.el.innerHTML = `<i class="dot d1"></i><i class="dot d2"></i><span class="who"></span><span class="txt"></span>`;
    this.name = this.el.querySelector(".who")!;
    this.txt = this.el.querySelector(".txt")!;
    document.body.append(this.el);
    addEventListener("resize", () => this.measure());
  }
  private measure() {
    this.w = this.el.offsetWidth;
    this.h = this.el.offsetHeight;
  }
  /** Show a new thought; it fades in, and the old one is gone */
  say(text: string, x: number, y: number, narrow = false) {
    this.el.classList.toggle("narrow", narrow);
    this.name.textContent = this.who;
    this.txt.textContent = text;
    this.el.classList.remove("fresh");
    void this.el.offsetWidth;
    this.el.classList.add("on", "fresh");
    this.on = true;
    this.measure();
    // It opens in place; from there it goes along with the cursor
    this.sit(x, y);
  }
  /** Fade away until the next thought */
  clear() {
    this.on = false;
    this.el.classList.remove("on");
  }
  // Where the box is from the pointer's tip, and, while the hand glides, where it was and will be. The box is only ever drawn from the
  // tip, on the same frame, so it can't drift from it
  private off = { x: 0, y: 0 };
  private was = { x: 0, y: 0 };
  private next = { x: 0, y: 0 };
  /** How big the box would be with these words, as wide as they need or `narrow`. Built, not copied: a copy carries this one's inline
   * styles, which a page's content policy may refuse */
  sizeOf(text: string, narrow = false) {
    const twin = document.createElement("div"), who = document.createElement("span"), txt = document.createElement("span");
    twin.className = `live-think${narrow ? " narrow" : ""}`;
    who.className = "who"; who.textContent = this.who;
    txt.className = "txt"; txt.textContent = text;
    twin.append(who, txt);
    document.body.append(twin);
    const size = { w: twin.offsetWidth, h: twin.offsetHeight };
    twin.remove();
    return size;
  }
  /** Take a place under or over the pointer's next point: on the way there (`glide`), or here, easing over if the page moved under it */
  sit(x: number, y: number, how: "now" | "ease" | "glide" = "now") {
    if (!this.on) return;
    const { left, top } = seat(this, { x, y }, keepOff(this.parts), clearArea(this.parts[0]), words());
    this.was = this.off;
    this.next = { x: left - x, y: top - y };
    if (how === "glide") return;
    const moves = how === "ease" && Math.hypot(this.next.x - this.off.x, this.next.y - this.off.y) > 1;
    this.off = this.next;
    this.place(x, y);
    if (moves) this.el.style.transition = "opacity .25s ease, transform .18s ease";
  }
  /** Draw it by the pointer's tip at (x, y), `k` of the way through a glide. Its two small circles lead back to the tip */
  place(x: number, y: number, k = 1) {
    if (!this.on) return;
    this.off = { x: this.was.x + (this.next.x - this.was.x) * k, y: this.was.y + (this.next.y - this.was.y) * k };
    if (k >= 1) this.was = this.next;
    const left = Math.max(10, Math.min(x + this.off.x, innerWidth - 10 - this.w)), under = this.off.y > 0;
    this.el.style.transition = "";
    this.el.style.transform = `translate(${left}px, ${y + this.off.y}px)`;
    this.el.style.setProperty("--tail", `${Math.max(14, Math.min(this.w - 18, x - left + (under ? 20 : 6)))}px`);
    this.el.dataset.side = under ? "below" : "above";
  }
}


// --- The cursor --------------------------------------------------------------------


/** The on-screen cursor, the shapes a real browser shows: the arrow, a pointing hand over anything that
 * acts when clicked, an I-beam over text fields, and a closed hand while dragging. Drawn after the
 * system's own (white with a dark outline), in neon1's colors: a dark green outline over the light
 * pages, and a dark fill with a green outline over the dark ones and the sign-in rain */
class Cursor {
  readonly el: HTMLDivElement;
  readonly thought: Thought;
  // She starts low and to the right, clear of the sign-in card in the middle and anything over it
  x = Math.round(innerWidth * 0.8);
  y = Math.round(innerHeight * 0.72);
  constructor() {
    this.el = document.createElement("div");
    this.el.className = "live-cursor";
    this.el.setAttribute("aria-hidden", "true");
    this.el.innerHTML = `
      <svg class="c-arrow" viewBox="0 0 24 24"><path d="M4 2 L4 19 L8.5 14.8 L11.6 21.6 L14.4 20.4 L11.3 13.7 L17.5 13.7 Z"/></svg>
      <svg class="c-hand" viewBox="0 0 24 24"><path d="M8.5 3.5A1.5 1.5 0 0 1 11.5 3.5L11.5 10A1.4 1.4 0 0 1 14.3 10L14.3 10.6A1.35 1.35 0 0 1 17 10.6L17 11.4A1.3 1.3 0 0 1 19.6 11.4L19.6 15.5C19.6 19 17.6 21.5 14.5 21.5L12.3 21.5C10.4 21.5 9.3 20.8 8.2 19.4L4.6 14.6A1.4 1.4 0 0 1 6.8 12.9L8.5 14.6Z"/><path class="c-in" d="M11.5 10V13.4M14.3 10.6V13.5M17 11.4V13.6"/></svg>
      <svg class="c-grab" viewBox="0 0 24 24"><path d="M8.5 11.8A1.4 1.4 0 0 1 11.3 11.8L11.3 11.4A1.4 1.4 0 0 1 14.1 11.4L14.1 11.7A1.35 1.35 0 0 1 16.8 11.7L16.8 12.2A1.3 1.3 0 0 1 19.4 12.2L19.4 15.6C19.4 19 17.4 21.5 14.3 21.5L12.1 21.5C10.2 21.5 9.1 20.8 8 19.4L4.6 15.4A1.4 1.4 0 0 1 6.8 13.7L8.5 15.2Z"/><path class="c-in" d="M11.3 11.8V13.8M14.1 11.7V13.9M16.8 12.2V14"/></svg>
      <svg class="c-beam" viewBox="0 0 24 24"><path d="M9 3h2.5a1.5 1.5 0 0 1 1.5 1.5V19.5A1.5 1.5 0 0 1 11.5 21H9m6-18h-2.5A1.5 1.5 0 0 0 11 4.5v15a1.5 1.5 0 0 0 1.5 1.5H15"/></svg>
      <span class="c-ring"></span>`;
    document.body.append(this.el);
    this.thought = new Thought();
    this.place();
    // The screen changed size (a phone turned, or its browser's bars came or went): back onto what it was on, the thought with it
    addEventListener("resize", () => {
      const on = this.held;
      if (on?.el.isConnected) { const r = on.el.getBoundingClientRect(); this.x = r.left + r.width * on.x; this.y = r.top + r.height * on.y; }
      this.x = Math.max(4, Math.min(this.x, innerWidth - 12));
      this.y = Math.max(4, Math.min(this.y, innerHeight - 12));
      this.place();
      this.thought.sit(this.x, this.y);
    });
  }
  /** What the hand rests on, and where on it, while it rests */
  private held?: { el: Element; x: number; y: number };
  hold(el?: Element) {
    const r = el?.getBoundingClientRect();
    this.held = el && r?.width && r.height ? { el, x: (this.x - r.left) / r.width, y: (this.y - r.top) / r.height } : undefined;
  }
  // Draw at the current point, the thought alongside
  place(k = 1) {
    this.el.style.transform = `translate(${this.x}px, ${this.y}px)`;
    this.thought.place(this.x, this.y, k);
  }
  // The cursor's look, as a browser would draw it over what's under it
  shape(kind: "arrow" | "hand" | "beam" | "grab") {
    this.el.dataset.shape = kind;
  }
  // A click: a quick press and a ring
  press() {
    this.el.classList.remove("pressing");
    void this.el.offsetWidth;
    this.el.classList.add("pressing");
  }
  // Hidden while catching up; the thought goes with it
  hide(h: boolean) {
    this.el.classList.toggle("gone", h);
    this.thought.el.classList.toggle("gone", h);
  }
}


/** The shape a real browser would show over this element */
function shapeFor(el: Element): "arrow" | "hand" | "beam" {
  const editable = el.closest("input:not([type=checkbox]):not([type=radio]):not([type=date]), textarea, [contenteditable=true]");
  if (editable) return "beam";
  return el.closest("a, button, label, summary, select, [role=button], [role=tab], [role=radio], [role=switch], input[type=checkbox], input[type=radio], input[type=date]") ? "hand" : "arrow";
}


/** Anything a cut section might leave on screen: lifted cards, pretend windows, hovers, open dialogs */
function tidy() {
  for (const el of document.querySelectorAll(".live-ghost, .live-pass, .live-pop, .live-prop")) el.remove();
  for (const el of document.querySelectorAll(".live-lifted, .live-target, .vhover")) el.classList.remove("live-lifted", "live-target", "vhover");
  for (const d of document.querySelectorAll<HTMLDialogElement>("dialog[open]")) d.close();
}


// --- The player --------------------------------------------------------------------


/** The player: sections in order, the current one running, snapshots at each section's start */
export class Player {
  /** The show playing: the whole project, or the short demo the link asked for */
  readonly show: Show;
  private cursor?: Cursor;
  private token = { cut: false };
  // The run in progress; a jump waits for it to stop before touching the data, so runs never overlap
  private running?: Promise<void>;
  // Each section's start: the data, the page, and who was signed in. Section 0 is set at start
  // from the seed, never from wherever the address happened to be
  private snaps = new Map<number, { data: unknown; path: string }>();
  // Stumbles per section since the last choice made by hand, for the recovery ladder in runFrom
  private stumbles = new Map<number, number>();
  // Someone clicked around the portal while paused; resuming starts the section over, cleanly
  private touched = false;
  // Where the first section starts, from the link
  private first = 0;
  /** How fast it plays: 1 is the calm default, 0.5 half as fast, 2 twice as fast. Saved as "2:<speed>"
   * since 1x moved (the old 0.75x is today's 1x), so a speed saved on the old scale starts over at 1x */
  speed = 1;
  private savedSpeed() { try { return Number(/^2:([\d.]+)$/.exec(this.host.store().getItem(this.host.speedKey) ?? "")?.[1]) || 1; } catch { return 1; } }
  private listeners = new Set<(v: View) => void>();
  private steps = 0;
  private est = new Map<number, number>();
  private hovered: Element[] = [];
  // The last thought and when it appeared, so the next one waits until it can have been read
  private lastThought = { at: 0, read: 0 };
  // When the narration last changed, and how long to let it be read before a thought appears
  private lastCaption = { at: 0, read: 0, hold: 0 };
  // A thought on screen, and how many moves it has ridden along: it goes with the cursor to the one
  // thing it announces, then, once read, fades before the cursor moves on (see settleThought)
  private thinking = false;
  private thoughtOn?: Element;
  private thoughtMoves = 0;
  // A link from the FAQs: the story so far, set up out of sight before the show starts (prep)
  private prep?: Section[];
  private prepared = false;
  view: View;
  // Setting up or skipping ahead, out of sight: steps don't wait to be watched. Nothing slides either
  // (see instant), so each page is drawn the moment it's asked for
  private quick = false;
  get fast() {
    return this.quick;
  }
  set fast(on: boolean) {
    this.quick = on;
    instant(on);
  }
  // Set once playing begins; before that the portal stays as it loaded
  private started = false;
  // Set once any section has run: until then the page is exactly the first section's start, so there
  // is nothing to put back and the first play begins without redrawing the page
  private dirty = false;
  // The field typed into last, which Enter submits (focus can't land in the inert portal)
  private typed?: HTMLElement;

  constructor(private host: Host, full: Show, opts: { at?: string; alone?: boolean; intro?: (title: string) => string[]; recap?: string } = {}) {
    calm = () => host.calm();
    if (host.beside) BESIDE = `.live-prop, ${host.beside}`;
    this.speed = this.savedSpeed();
    this.show = full;
    // A link from an FAQ names one chapter: it plays on its own, start to finish. The story before it (what that chapter needs in
    // place) is set up out of sight first, so nothing unrelated to the question plays
    const at = opts.alone ? full.sections.findIndex((s) => s.id === opts.at) : -1;
    const sec = full.sections[at];
    if (sec) {
      this.prep = full.sections.slice(0, at);
      this.show = {
        id: full.id, title: sec.title, blurb: "One part of the story, on its own", length: "a few minutes",
        intro: { text: opts.intro?.(sec.title) ?? [] },
        sections: [sec],
        end: `That was “${sec.title}”.`, recap: opts.recap,
      };
    }
    // A section named in the link (or saved by a refresh) starts there, catching up on the way
    this.first = this.prep ? 0 : Math.max(0, this.show.sections.findIndex((s) => s.id === opts.at));
    this.view = { index: this.first, title: this.sections[this.first]!.title, who: this.sections[this.first]!.who ?? "", caption: "", note: "", progress: 0, paused: false, skipping: false, loading: 0, done: false, idle: true, failed: false };
  }

  /** The chapter a refresh came back to, when it isn't the first: the intro card offers to carry on there */
  get resumeAt() {
    return this.prep || this.first === 0 ? undefined : this.first;
  }

  /** Playing one chapter of the story on its own (a link from the FAQs) */
  get focused() {
    return Boolean(this.prep);
  }

  /** The sections of the show playing */
  get sections() {
    return this.show.sections;
  }

  // Before a section has run once, guess its length from the steps written in it (loops count once)
  guess(i: number) {
    return Math.max(3, (this.sections[i]!.run.toString().match(/\.(click|type|hover|choose|drag|go)\(/g) ?? []).length);
  }

  // --- Controls -------------------------------------------------------------

  /** Listen for changes to what the controls show */
  subscribe(fn: (v: View) => void) {
    this.listeners.add(fn);
    fn(this.view);
    return () => void this.listeners.delete(fn);
  }
  // The play clock: wall time minus time spent paused. Every wait, glide, and "can't find it yet" limit
  // reads it, so a pause in the middle of a step (or a slow change of speed in the menu, which pauses)
  // doesn't use up the step's time and turn into a false stumble, a restart, and a replay from the start
  private pausedTotal = 0;
  private pausedAt?: number;
  // The last time the clock was read. Every wait reads it at least every 120ms, so a longer gap means
  // the browser froze the page (a phone app switch that sent no visibilitychange, a locked screen);
  // that gap counts as paused, so a step's "can't find it yet" limit doesn't expire while nobody watched
  private seen = performance.now();
  clock() {
    const now = performance.now();
    if (now - this.seen > 1500 && this.pausedAt === undefined) this.pausedTotal += now - this.seen - 100;
    this.seen = now;
    return now - this.pausedTotal - (this.pausedAt === undefined ? 0 : now - this.pausedAt);
  }
  // Paused because the tab went to the background, not by a person; coming back plays on by itself
  private autoPaused = false;
  private emit(patch: Partial<View>) {
    const was = this.view?.paused;
    this.view = { ...this.view, ...patch };
    if (!was && this.view.paused) this.pausedAt = performance.now();
    else if (was && !this.view.paused && this.pausedAt !== undefined) { this.pausedTotal += performance.now() - this.pausedAt; this.pausedAt = undefined; }
    // Moving on its own: the portal underneath goes inert; paused or done, it's live again
    const now = this.started && !this.view.paused && !this.view.done;
    if (now !== playing) { playing = now; isolate(); this.host.exploring?.(!now); }
    // A phone's screen stays lit while the story moves; on the cards, paused, or stopped, it may dim
    keepAwake(now && !this.view.idle && !this.view.failed);
    for (const fn of this.listeners) fn(this.view);
  }

  // A chapter chosen before the seed was ready (Next, Back, or the menu while idle); start plays it
  private want?: number;

  /** Start: the seed as the first section's start, on the show's own first page, then play `at` */
  async start(at?: number) {
    if (at !== undefined) this.want = at;
    if (this.started) return;
    this.started = true;
    this.emit({ idle: false });
    this.cursor ??= new Cursor();
    // A tab sent to the background pauses, so nothing plays unseen. Coming back plays on by itself after
    // a moment for the screen to settle (a phone's toolbars slide back), unless someone paused by hand
    // or touched the portal meanwhile; a page restored from the back-forward cache does the same
    let back: number | undefined;
    const away = () => {
      clearTimeout(back);
      if (this.view.paused || this.view.done || this.view.idle) return;
      this.autoPaused = true;
      this.emit({ paused: true, note: "Paused while this tab was in the background" });
    };
    const returned = () => {
      clearTimeout(back);
      if (!this.autoPaused) return;
      back = window.setTimeout(() => {
        if (document.hidden || !this.autoPaused || !this.view.paused) return;
        this.resume();
      }, 900);
    };
    document.addEventListener("visibilitychange", () => (document.hidden ? away() : returned()));
    addEventListener("pagehide", away);
    addEventListener("pageshow", (e) => { if (e.persisted) returned(); });
    // Clicks in the portal while paused mean someone explored; note it for resuming
    document.addEventListener("pointerdown", (e) => {
      if (this.view.paused && (e.target as Element).closest("#root")) { this.touched = true; this.autoPaused = false; }
    }, true);
    // Keys explore too: Escape closing a dialog the story had open, or typing into a field or pressing
    // a button in the portal. Moving focus with Tab changes nothing, so it doesn't count
    document.addEventListener("keydown", (e) => {
      if (!this.view.paused || !e.isTrusted || ["Tab", "Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
      const el = e.target instanceof Element ? e.target : null;
      const acted = e.key === "Escape" ? Boolean(topDialog()) : Boolean(el?.closest("#root") && el.closest("input, textarea, select, button, a[href], summary, [contenteditable]"));
      if (acted) { this.touched = true; this.autoPaused = false; }
    }, true);
    // The address may be anywhere (a refresh deep in the story); the first section always starts
    // from the seed, as the show's first person, on its first page
    await this.host.ready();
    this.snaps.set(0, { data: this.host.snapshot(), path: this.show.path ?? this.host.here() });
    const target = this.want ?? this.first;
    this.want = undefined;
    void this.goTo(target, target === this.first);
  }
  pause() {
    this.autoPaused = false;
    this.emit({ paused: true, note: "Paused. The page is yours to try. Play picks this chapter up again." });
  }
  resume() {
    this.autoPaused = false;
    this.seen = performance.now();
    // Finished, or the page was changed by hand while paused: play this section again from its start
    if (this.view.done) return void this.goTo(0);
    if (this.touched) { this.touched = false; return void this.goTo(this.view.index); }
    this.emit({ paused: false, note: "" });
  }
  /** Change the speed; it applies from the next movement */
  setSpeed(v: number) {
    this.speed = Math.min(2, Math.max(0.5, v));
    try { this.host.store().setItem(this.host.speedKey, `2:${this.speed}`); } catch { /* private mode */ }
  }
  // The movements were tuned fast; 1x is what used to be 0.75x on the old scale (1.5 / 0.75 = 2), and
  // since 2026-11-13 another 15% calmer (2.3), so a first-time viewer reads the narration and the
  // thought beside the cursor without hurrying. Every duration scales from here, and an app can set its
  // own 1x (Host.pace)
  private pace(ms: number) {
    return (ms * 2.3) / (this.speed * (this.host.pace ?? 1));
  }
  toggle() {
    if (this.view.idle) return void this.start();
    if (this.view.paused || this.view.done) this.resume();
    else this.pause();
  }

  /**
   * Jump to a section: back to its saved start if it's been reached, otherwise fast through the ones
   * before it. A jump by hand forgets earlier stumbles; `auto` marks the player's own retries
   */
  async goTo(i: number, auto = false) {
    // A jump cuts the line on screen short, so nothing is waited for
    if (!auto) this.lastCaption.hold = 0;
    if (i < 0 || i >= this.sections.length) return;
    // Not started (reduced motion, or a background tab), or the seed isn't saved yet: a chapter chosen
    // now starts the player there, rather than restoring a start that doesn't exist
    if (!this.snaps.has(0)) return void this.start(i);
    // A jump by hand shows its destination at once (title, Back and On labels, the covering panel), so
    // the bar never offers the old chapter's neighbours while the new one is being set up
    if (!auto) this.emit({ index: i, title: this.sections[i]!.title, who: this.sections[i]!.who ?? "", caption: "", note: "", progress: 0, skipping: false, done: false, paused: false, failed: false });
    this.token.cut = true;
    const token = (this.token = { cut: false });
    const prev = this.running;
    this.touched = false;
    if (!auto) this.stumbles.clear();
    this.running = (async () => {
      await prev?.catch(() => undefined);
      if (!token.cut) await this.runFrom(i, token);
    })();
  }

  // --- Running --------------------------------------------------------------

  // Run section i and everything after it; earlier unreached sections run fast first
  private async runFrom(i: number, token: { cut: boolean }) {
    let current = i;
    // A single chapter from the FAQs: set the story up to it once, out of sight, then sign the owner out, so
    // the show's own first section is them coming in the front door. That point is the show's start
    // Setting up can stumble once (a page slow to arrive on a busy device): it starts over from the
    // seed by itself, and only a second stumble shows the card
    for (let tries = 0; this.prep && !this.prepared; tries++) {
      try {
        await this.restore(this.snaps.get(0)!);
        this.fast = true;
        this.cursor?.hide(true);
        this.emit({ skipping: true, loading: 0, paused: false, done: false, index: 0, title: this.sections[0]!.title, caption: "", note: "Setting up the story so far…", progress: 0 });
        // The loading screen's line fills as each earlier chapter is set up
        for (const [j, sec] of this.prep.entries()) {
          this.emit({ loading: j / this.prep.length });
          await sec.run(this.stage(token));
        }
        this.emit({ loading: 1 });
        await this.settle();
        const path = this.host.here(), into = this.host.enter?.(this.sections.at(-1)!, path);
        if (into) this.show.sections.unshift(into);
        this.snaps.set(0, { data: this.host.snapshot(), path: this.host.here() });
        this.prepared = true;
      } catch (e) {
        if (e instanceof Cut || token.cut) return;
        console.error(e);
        if (tries === 0) continue;
        this.emit({ paused: true, skipping: false, failed: true, caption: "", note: "" });
        return;
      } finally {
        this.fast = false;
        this.cursor?.hide(false);
      }
      this.emit({ skipping: false, caption: "", note: "" });
    }
    // The nearest saved start at or before i; section 0's always exists
    let from = i;
    while (from > 0 && !this.snaps.has(from)) from--;
    await this.restore(this.snaps.get(from)!);
    this.cursor?.hide(false);
    try {
      // Sections between the saved start and the target run fast, cursor hidden, behind a plain cover
      if (from < i) {
        this.fast = true;
        this.cursor?.hide(true);
        this.emit({ skipping: true, loading: 0, paused: false, done: false, index: i, title: this.sections[i]!.title, who: this.sections[i]!.who ?? "", caption: "", note: "Skipping ahead…", progress: 0 });
        for (let k = from; k < i; k++) {
          current = k;
          this.emit({ loading: (k - from) / (i - from) });
          await this.save(k);
          await this.sections[k]!.run(this.stage(token));
        }
        this.fast = false;
        this.cursor?.hide(false);
        // Nothing from the chapters caught up on (a thought, a hover) carries into this one
        this.cursor?.thought.clear();
        this.unhover();
      }
      // Then play from i to the end at watching speed
      for (let k = i; k < this.sections.length; k++) {
        current = k;
        await this.save(k);
        this.steps = 0;
        // A single chapter remembers its chapter, so a refresh plays that chapter again; the story remembers where it is
        this.host.remember({ show: this.show.id, section: this.sections[this.prep ? this.sections.length - 1 : k]!.id, alone: Boolean(this.prep) });
        this.emit({ index: k, title: this.sections[k]!.title, who: this.sections[k]!.who ?? "", caption: "", note: "", progress: 0, skipping: false, done: false, paused: false, failed: false });
        await this.sections[k]!.run(this.stage(token));
        this.stumbles.delete(k);
        this.est.set(k, this.steps);
        this.emit({ progress: 1 });
        if (k < this.sections.length - 1) await this.stage(token).wait(900);
      }
      // The end: the last thought has its time, then the cursor steps aside and the end card says what happened
      this.unhover();
      await this.stage(token).wait(1400);
      this.cursor?.thought.clear();
      this.cursor?.hide(true);
      this.emit({ done: true, paused: true, caption: "", note: "" });
    } catch (e) {
      // A jump cuts the running section; anything else is a real problem worth seeing in the console
      this.fast = false;
      this.cursor?.hide(false);
      if (e instanceof Cut || token.cut) return;
      console.error(e);
      // The recovery ladder: restart the section from its saved start; then rebuild everything from
      // the seed and catch up to it (a saved start can itself be wrong); only then ask for a choice
      const n = (this.stumbles.get(current) ?? 0) + 1;
      this.stumbles.set(current, n);
      if (n === 1) {
        this.emit({ caption: "", note: "One moment: playing this part again…" });
        void this.goTo(current, true);
      } else if (n === 2) {
        this.emit({ caption: "", note: "One moment: playing this part again…" });
        for (const k of [...this.snaps.keys()]) if (k > 0) this.snaps.delete(k);
        void this.goTo(current, true);
      } else {
        // The card takes over: nothing of hers is left floating on top of it
        this.cursor?.thought.clear();
        this.cursor?.hide(true);
        this.emit({ paused: true, skipping: false, failed: true, caption: "", note: "" });
      }
    }
  }

  // Save the data and the page at a section's start, the first time it's reached. The page is read
  // once the address has stopped changing: a section that ends on a click which navigates after a
  // save (Create project) would otherwise leave the next section's start on the old page, and going
  // Back to it would fail, restart, and replay everything from the beginning
  private async save(k: number) {
    if (this.snaps.has(k)) return;
    await this.settle();
    if (this.snaps.has(k)) return;
    this.snaps.set(k, { data: this.host.snapshot(), path: this.host.here() });
  }

  // Wait until the address has held still for 400ms (2.5 seconds at most)
  private async settle() {
    const end = performance.now() + 2500;
    let last = this.host.here(), since = performance.now();
    while (performance.now() < end && performance.now() - since < 400) {
      await sleep(50);
      if (this.host.here() !== last) { last = this.host.here(); since = performance.now(); }
    }
  }

  // Put the data back, then the page, then refetch what's shown
  private async restore(s: { data: unknown; path: string }) {
    // The very first play starts on the page exactly as it loaded: nothing to put back, so the page
    // isn't rebuilt under the visitor's eyes
    const pristine = !this.dirty && this.host.here() === s.path;
    this.dirty = true;
    if (pristine) return;
    tidy();
    this.host.tidy?.();
    // A thought from before the jump doesn't carry over
    this.cursor?.thought.clear();
    this.thinking = false;
    this.unhover();
    this.host.scroller().scrollTo({ top: 0 });
    await this.host.restore(s.data, s.path);
    await sleep(300);
  }

  // Clear the pretend hover from wherever it was
  private unhover() {
    for (const el of this.hovered) el.classList.remove("vhover");
    this.hovered = [];
  }

  // --- The steps a section uses ---------------------------------------------

  /** The helpers bound to one run; each checks for a jump and waits while paused */
  stage(token: { cut: boolean }) {
    const p = this;
    // Between every small action: stop if cut, hold while paused
    const tick = async () => {
      if (token.cut) throw new Cut();
      while (p.view.paused && !token.cut) await sleep(120);
      if (token.cut) throw new Cut();
    };
    // Count a step toward this section's progress line
    const step = () => {
      p.steps++;
      const est = p.est.get(p.view.index) ?? p.guess(p.view.index);
      if (!p.fast) p.emit({ progress: Math.min(0.97, p.steps / est) });
    };
    const pause = async (ms: number) => {
      // Setting up out of sight: no need to wait for a painted frame, only for the page to take the step in
      if (p.fast) return void (await sleep(4));
      const end = p.clock() + p.pace(ms);
      while (p.clock() < end) {
        await tick();
        await sleep(Math.min(80, end - p.clock()));
      }
    };
    // Wait for a target to appear, up to a few seconds (the page may still be loading)
    const waitFor = async (t: Target, ms = 6000) => {
      const end = p.clock() + ms;
      let nudged = p.clock();
      for (;;) {
        await tick();
        const el = find(t);
        if (el) return el;
        // Something of the page's own over the target is moved clear, as a person would
        if (p.clock() - nudged > 700 && p.host.clear?.(t)) nudged = p.clock();
        if (p.clock() > end) throw new Error(`live: can't find ${typeof t === "function" ? "a target" : JSON.stringify(t)}${missing(t)}`);
        await sleep(p.fast ? 12 : 60);
      }
    };
    // Glide the cursor to a point; the distance sets the time, within limits. Reduced motion steps there
    const glide = async (x: number, y: number) => {
      const c = p.cursor!;
      c.hold();
      if (p.fast || calm()) {
        c.thought.sit(x, y, "glide"); c.x = x; c.y = y; c.place();
        if (!p.fast) await pause(220);
        return;
      }
      const sx = c.x, sy = c.y;
      const ms = p.pace(Math.max(280, Math.min(950, Math.hypot(x - sx, y - sy) * 1.1)));
      const t0 = p.clock();
      c.thought.sit(x, y, "glide");
      for (;;) {
        await tick();
        const t = Math.min(1, (p.clock() - t0) / ms);
        const k = ease(t);
        c.x = sx + (x - sx) * k;
        c.y = sy + (y - sy) * k;
        c.place(k);
        if (t >= 1) break;
        await frame();
      }
    };
    // Smooth scrolling unless catching up or reduced motion
    const how = (): ScrollBehavior => (p.fast || calm() ? "instant" : "smooth");
    // Mark what's under the cursor as hovered (the portal's hover styles mirror onto .vhover)
    const hoverAt = (el: Element) => {
      p.unhover();
      const chain = [el, el.closest("a, button, label, .item, .chip, .ptr, [role=tab]")].filter((x): x is Element => Boolean(x));
      for (const h of chain) h.classList.add("vhover");
      p.hovered = chain;
      p.cursor!.shape(shapeFor(el));
    };
    // A thought stays where it's about: it rides along to the one thing it announces ("Add."), and before
    // the cursor moves on again (or the caption moves to the next part, `now`) it finishes being read
    // and fades, with a short beat before anything else happens, so no finished thought trails into
    // the next part of the page
    const settleThought = async (now = false, next?: Element) => {
      if (p.fast || !p.thinking) return;
      // Said about the very thing used next: it is read there, and the hand is already on it
      if (next && p.thoughtOn === next) { const rest = p.lastThought.at + p.lastThought.read * 0.7 - p.clock(); if (rest > 0) await pause(rest / p.pace(1)); return; }
      if (!now && p.thoughtMoves < 1) { p.thoughtMoves++; return; }
      const left = p.lastThought.at + p.lastThought.read - p.clock();
      if (left > 0) await pause(left / p.pace(1));
      p.cursor!.thought.clear();
      p.thinking = false;
      await pause(160);
    };
    // Wait until something has stopped moving (a list opening above it, a picture arriving), up to a second
    const still = async (el: Element) => {
      let last = NaN;
      for (let same = 0, tries = 0; same < 4 && tries < 60; tries++) {
        const { top } = el.getBoundingClientRect(), at = top + p.host.scroller().scrollTop;
        same = Math.abs(at - last) < 1 && el.getAnimations({ subtree: false }).length === 0 ? same + 1 : 0;
        last = at;
        await tick();
        await frame();
      }
    };
    // Scroll something by some amount, once and smoothly
    const roll = async (box: Element, dy: number) => {
      const from = box.scrollTop, to = Math.max(0, Math.min(from + dy, box.scrollHeight - box.clientHeight));
      if (Math.abs(to - from) < 2) return false;
      const ms = p.fast || calm() ? 0 : p.pace(Math.max(240, Math.min(520, Math.abs(to - from))));
      for (const t0 = p.clock(); ;) {
        await tick();
        const t = ms ? Math.min(1, (p.clock() - t0) / ms) : 1;
        box.scrollTo({ top: from + (to - from) * ease(t), behavior: "instant" });
        if (t >= 1) return true;
        await frame();
      }
    };
    // Settle the view on what a step is about: the thing used, the result it will change, what gives them
    // meaning, and the card around them, as much as fits in the clear part of the screen
    const beside = (see?: Target) => [see && find(see)].filter((x): x is HTMLElement => Boolean(x));
    // Tells an app's check that a step has its view, with a way to ask what is wrong with it
    const framed = (el: Element, more: Element[] = []) => void document.dispatchEvent(new CustomEvent("live-step", { detail: { chapter: p.sections[p.view.index]?.id, faults: () => faults(el, more, p.host.scene) } }));
    const settleOn = async (el: Element, more: Element[] = [], again = false, saying?: string) => {
      if (!again) await still(el);
      const { parts, unit } = about(el, p.host.scene);
      p.cursor!.thought.parts = [el, ...more, ...parts.slice(1)];
      let moved = false;
      for (const box of scrollers(el, p.host.scroller())) {
        const own = box === p.host.scroller() ? clearArea(el) : { ...clearArea(el), ...inner(box, clearArea(el), el) };
        const near = join(boxes([el, ...more])), all = join(boxes([el, ...more, ...parts]));
        const whole = unit ? join([all, boxOf(unit)]) : all;
        // With a thought showing or to come, room for it under the thing used, when there is that much
        const under = (b: Box): Box => ({ ...b, bottom: Math.max(b.bottom, boxOf(el).bottom + room) }), room = saying !== undefined ? p.cursor!.thought.sizeOf(saying).h + 24 : p.thinking ? p.cursor!.thought.h + 24 : 0;
        moved = (await roll(box, settle([...(room ? [under(whole), under(all)] : []), whole, all, near, boxOf(el)], own))) || moved;
      }
      if (moved) await pause(120);
      return moved;
    };
    // After an action, the view follows what it brought about when that lands out of sight, and stays long
    // enough to read. `see` names the result; otherwise it is whatever appeared or changed
    const act = async (el: Element, fn: () => void | Promise<void>, after: number, see?: Target) => {
      if (p.fast) { await fn(); return void (await pause(after)); }
      const changed = watch(), was = topDialog();
      await fn();
      await pause(after);
      // A dialog opened over the step: a thought about what is now behind it is read out, and goes
      const opened = topDialog();
      if (opened && opened !== was && !opened.contains(el)) await settleThought(true);
      const found = changed(), named = see && await waitFor(see), result = named ? [named] : found.filter((r) => !r.contains(el));
      if (!result.length) { if (!el.isConnected) p.cursor!.thought.parts = []; return; }
      const first = result[0]!, area = clearArea(first), box = join(boxes(result).length ? boxes(result) : [boxOf(first)]);
      // Most of the page is new: it is read from its top, as any new page is
      if (!named && box.bottom - box.top > area.bottom - area.top) return;
      if (box.top >= area.top - 1 && box.bottom <= area.bottom + 1) { p.cursor!.thought.parts = [...(el.isConnected ? [el] : []), ...result]; if (named) await pause(readable(named)); return; }
      const keep = el.isConnected ? [boxOf(el)] : [];
      let moved = false;
      for (const s of scrollers(first, p.host.scroller())) {
        const now = join(boxes(result).length ? boxes(result) : [boxOf(first)]);
        moved = (await roll(s, settle([...(keep.length && el.isConnected ? [join([now, boxOf(el)])] : []), now], s === p.host.scroller() ? area : { ...area, ...inner(s, area, first) }))) || moved;
      }
      if (!moved) return;
      p.unhover();
      p.cursor!.shape("arrow");
      p.cursor!.thought.parts = result;
      const now = join(boxes(result).length ? boxes(result) : [boxOf(first)]);
      await glide(Math.min(now.right - 14, innerWidth - 40), Math.min(now.bottom + 6, area.bottom));
      await pause(readable(first));
    };
    // Bring an element into view with what it is about, then move onto it (a little off-center, as a hand would)
    // The thought beside the hand: the one showing, or the one about to be said there
    const beneath = (saying?: string) => {
      const t = p.cursor!.thought;
      return saying === undefined ? (p.thinking ? { size: t, parts: keepOff(t.parts) } : undefined) : { size: t.sizeOf(saying), parts: keepOff(t.parts) };
    };
    const reach = async (el: HTMLElement, see?: Target, saying?: string) => {
      await settleThought(false, el);
      // An open dialog the next thing isn't in would be closed first, as anyone would have to
      const shut = topDialog();
      if (shut && !shut.contains(el) && !el.closest(BESIDE)) { dismiss(shut); await pause(350); if (!el.isConnected) return; }
      // A passing message over it (a "Saved" on a phone) is left to go
      if (!p.fast) for (const until = p.clock() + 8000; p.clock() < until && passing(el);) { await tick(); await sleep(80); }
      if (!p.fast) await settleOn(el, beside(see), false, saying);
      // Sideways too: something past the edge of a row that scrolls on its own (a project's tabs on a
      // phone) is scrolled into view first, as a thumb would swipe the row, so the cursor never wanders off screen
      for (let box = el.parentElement; box && box !== document.body; box = box.parentElement) {
        if (box.scrollWidth <= box.clientWidth + 1 || !/auto|scroll/.test(getComputedStyle(box).overflowX)) continue;
        const rb = box.getBoundingClientRect(), re = el.getBoundingClientRect();
        const left = Math.max(rb.left, 0) + 12, right = Math.min(rb.right, innerWidth) - 12;
        if (re.left >= left && re.right <= right) break;
        // Center it in the row, so the tabs on both sides of it still show
        box.scrollBy({ left: re.left + re.width / 2 - (rb.left + rb.width / 2), behavior: how() });
        await pause(520);
        break;
      }
      // Aim where the element is now; if the layout moved while gliding (a resize, a rotation, a menu
      // sliding in), aim again at where it went, so the cursor always lands on it
      for (let tries = 0; tries < 8; tries++) {
        if (tries && !p.fast) await settleOn(el, beside(see), false, saying);
        const r = el.getBoundingClientRect();
        const { x, y } = p.fast ? { x: r.left + r.width * 0.45, y: r.top + r.height * 0.55 } : aim(el, beneath(saying));
        await glide(x, y);
        const now = el.getBoundingClientRect(), area = p.fast ? undefined : clearArea(el);
        // Still out of sight: the page was too short to scroll that far, with more of it on the way
        const seen = !area || settle([now], { ...area, top: area.top - 16, bottom: area.bottom + 16 }) === 0;
        if (seen && Math.abs(now.left - r.left) < 4 && Math.abs(now.top - r.top) < 4) {
          // The app may have moved the page itself meanwhile (back to a linked item, once its list grew): settle again, and go along
          if (!p.fast && tries < 3 && await settleOn(el, beside(see), true, saying)) continue;
          break;
        }
        if (!seen) await sleep(60);
      }
      hoverAt(el);
      // The page may have shifted under a thought on its way: it takes its place by where things are now
      p.cursor!.hold(el);
      p.cursor!.thought.sit(p.cursor!.x, p.cursor!.y, "ease");
      if (!p.fast) framed(el, beside(see));
    };

    return {
      fast: () => p.fast,
      /** Whether something is on screen right now (a phone's tab bar, say), without waiting for it */
      has: async (t: Target) => Boolean(find(t)),
      /** Hold for a moment (skipped when catching up) */
      wait: async (ms: number) => { await pause(ms); },
      /** What's happening, shown in the controls */
      say: async (caption: string) => {
        await tick();
        if (p.fast) return;
        await settleThought(true);
        const rest = p.lastCaption.at + p.lastCaption.hold - p.clock();
        if (rest > 0) await pause(rest / p.pace(1));
        p.emit({ caption });
        // A thought waits until the new line has been seen, so the eye goes to one, then the other
        p.lastCaption = { at: p.clock(), read: p.pace(500 + caption.length * 12), hold: p.pace(caption.length * READ) };
      },
      /**
       * What the client is thinking, beside the cursor. A new thought waits until the last one has been on
       * screen long enough to read, so quick actions never flash words past. `on` is what it is about; left
       * out, it is about where the cursor is, and goes along to the next thing used
       */
      think: async (text: string, on?: Target) => {
        await tick();
        if (p.fast) return;
        // About something on the page: the view settles on it and the cursor goes there first
        const spot = on ? await waitFor(on) : undefined;
        if (spot) { await settleThought(true); await reach(spot, undefined, text); }
        // Never at the same moment as the narration, nor over a thought still being read
        const left = Math.max(p.lastThought.at + p.lastThought.read, p.lastCaption.at + p.lastCaption.read) - p.clock();
        if (left > 0) await pause(left / p.pace(1));
        p.cursor!.thought.who = p.host.who();
        // Said where the hand already is: it moves along the same thing if the box would cover it from there
        const here = p.cursor!.thought.parts[0];
        let narrow = false;
        if (here?.isConnected && find(() => here as HTMLElement)) {
          // The place, and the shape of the box, that cover least from here
          const best = () => {
            const [wide, slim] = [false, true].map((n) => ({ narrow: n, size: p.cursor!.thought.sizeOf(text, n), parts: keepOff(p.cursor!.thought.parts) })).map((t) => ({ ...t, by: aim(here, t) }));
            return (slim!.by.cost ?? 0) < (wide!.by.cost ?? 0) - 300 ? slim! : wide!;
          };
          let to = best();
          // No place by the pointer keeps off what the step is about: the page makes room under it
          if (clashes(to.size, to.by, to.parts, clearArea(here), words())) { await settleOn(here as HTMLElement, p.cursor!.thought.parts.slice(1), true, text); to = best(); }
          const by = to.by;
          narrow = to.narrow;
          if (Math.hypot(by.x - p.cursor!.x, by.y - p.cursor!.y) > 6 && inside(here, p.cursor!)) { await glide(by.x, by.y); p.cursor!.hold(here); }
        }
        p.cursor!.thought.say(text, p.cursor!.x, p.cursor!.y, narrow);
        p.lastThought = { at: p.clock(), read: p.pace(450 + text.length * 22) };
        p.thinking = true;
        if (spot) framed(spot);
        p.thoughtOn = spot;
        p.thoughtMoves = spot ? 1 : 0;
      },
      /** Wait until something is on screen */
      waitFor,
      /** Move onto something and rest there */
      hover: async (t: Target, ms = 700, see?: Target) => { step(); const el = await waitFor(t); await reach(el, see); await pause(ms); },
      /** Move the cursor to a point on screen, without touching anything */
      point: async (x: number, y: number, ms = 400) => { p.cursor!.thought.parts = []; await glide(x, y); await pause(ms); },
      /** Move onto something and click it. `see` is what the click brings about, to bring into view and read; left out, it is whatever changes */
      click: async (t: Target, after = 450, see?: Target) => {
        step();
        const el = await waitFor(t);
        // One that is switched off until the last answer is in gets a moment to come on
        for (const until = p.clock() + 2000; el.matches(":disabled") && p.clock() < until;) { await tick(); await sleep(40); }
        await reach(el, see);
        await pause(150);
        p.cursor!.press();
        await act(el, () => el.click(), after, see);
      },
      /** Click into a field and type, one character at a time */
      type: async (t: Target, text: string, after = 300) => {
        step();
        const el = (await waitFor(t)) as HTMLInputElement | HTMLTextAreaElement;
        await reach(el);
        p.cursor!.press();
        el.focus();
        p.typed = el;
        // React listens for native input events, so set the value through the element's own setter
        const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!;
        let now = el.value;
        for (const ch of p.fast ? [text] : [...text]) {
          await tick();
          now += ch;
          setter.call(el, now);
          el.dispatchEvent(new Event("input", { bubbles: true }));
          if (!p.fast) await sleep(p.pace(beat(ch)));
        }
        await pause(after);
      },
      /** Click into a field and paste a whole value at once, as from the clipboard */
      paste: async (t: Target, text: string, after = 400) => {
        step();
        const el = (await waitFor(t)) as HTMLInputElement | HTMLTextAreaElement;
        await reach(el);
        p.cursor!.press();
        el.focus();
        p.typed = el;
        await pause(350);
        await tick();
        const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!;
        setter.call(el, text);
        el.dispatchEvent(new Event("input", { bubbles: true }));
        await pause(after);
      },
      /** Set a date or a select the way its picker would */
      choose: async (t: Target, value: string, after = 400, see?: Target) => {
        step();
        const el = (await waitFor(t)) as HTMLInputElement | HTMLSelectElement;
        await reach(el, see);
        p.cursor!.press();
        await pause(260);
        const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!;
        await act(el, () => {
          setter.call(el, value);
          el.dispatchEvent(new Event("input", { bubbles: true }));
          el.dispatchEvent(new Event("change", { bubbles: true }));
        }, after, see);
      },
      /** Press a key where the cursor typed; Enter in a form submits it, as a browser would */
      key: async (key: string, after = 500) => {
        await tick();
        const el = p.typed?.isConnected ? p.typed : (document.activeElement as HTMLElement | null);
        el?.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
        if (key === "Enter") (el?.closest("form") as HTMLFormElement | null)?.requestSubmit();
        await pause(after);
      },
      /** Drag one thing onto another: the cursor grabs, carries a ghost across, and lets go. Without a
       * drop function, the page gets the same drag events a real drag would send */
      drag: async (from: Target, to: Target, drop?: () => Promise<void>) => {
        step();
        const a = await waitFor(from);
        await reach(a);
        await pause(220);
        const r = a.getBoundingClientRect();
        const ghost = a.cloneNode(true) as HTMLElement;
        ghost.classList.add("live-ghost");
        Object.assign(ghost.style, { width: `${r.width}px`, left: `${r.left}px`, top: `${r.top}px` });
        if (!p.fast) document.body.append(ghost);
        a.classList.add("live-lifted");
        p.cursor!.shape("grab");
        try {
          // A real drag starts on the element itself, carrying its data
          const dt = new DataTransfer();
          if (!drop) a.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: dt }));
          const b = await waitFor(to);
          b.scrollIntoView({ block: "nearest", inline: "center", behavior: how() });
          await pause(300);
          const rb = b.getBoundingClientRect();
          const ox = p.cursor!.x - r.left, oy = p.cursor!.y - r.top;
          const sx = p.cursor!.x, sy = p.cursor!.y;
          const tx = rb.left + Math.min(rb.width / 2, 70), ty = rb.top + 70;
          const ms = p.fast || calm() ? 0 : p.pace(1200);
          const t0 = p.clock();
          // Carry the ghost with the cursor, easing in and out, tilting a little mid-air
          for (;;) {
            await tick();
            const t = ms ? Math.min(1, (p.clock() - t0) / ms) : 1;
            const k = ease(t);
            p.cursor!.x = sx + (tx - sx) * k;
            p.cursor!.y = sy + (ty - sy) * k;
            p.cursor!.place();
            ghost.style.transform = `translate(${p.cursor!.x - ox - r.left}px, ${p.cursor!.y - oy - r.top}px) rotate(${2 * Math.sin(t * Math.PI)}deg)`;
            if (drop) b.classList.toggle("live-target", t > 0.4);
            // Whatever is under the cursor hears the drag passing over it
            else document.elementsFromPoint(p.cursor!.x, p.cursor!.y).find((el) => !el.closest(".live-shield, .live-ghost, .live-cursor, .live-think"))?.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: dt }));
            if (t >= 1) break;
            await frame();
          }
          if (drop) await drop();
          else {
            b.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt }));
            a.dispatchEvent(new DragEvent("dragend", { bubbles: true, dataTransfer: dt }));
          }
          await p.host.refresh();
          await pause(400);
          b.classList.remove("live-target");
        } finally {
          // A cut mid-drag leaves nothing floating
          ghost.remove();
          a.classList.remove("live-lifted");
          p.cursor!.shape("arrow");
        }
        await pause(400);
      },
      /** Go to one of the menu's pages the way a person does: by its link in the menu, the mini rail, or
       * a phone's tab bar, opening the menu first when it's tucked away. The link is found by where it
       * leads (or by its label), so every move between pages is one the visitor sees made */
      go: async (path: string, label?: string, again = false): Promise<void> => {
        step();
        const want = path.split(/[?#]/)[0]!, { menu, base = "" } = p.host, at = (href: string) => { const to = new URL(href, self.location.origin).pathname; return base && to.startsWith(`${base}/`) ? to.slice(base.length) : to; };
        // Already there: nothing to open or click (a menu opened onto its own page would stay open)
        if (!p.fast && at(p.host.here()) === want) return void (await pause(200));
        // Where it leads comes first; the label only settles it when no link leads there, and it has to be
        // the link's own name (a hint line can mention "people" without being People)
        const link = (within: string) => find(() => {
          const all = [...document.querySelectorAll<HTMLAnchorElement>(within)].filter(visible);
          return all.find((a) => at(a.getAttribute("href") ?? "") === want) ?? (label ? all.find((a) => a.innerText.trim().toLowerCase() === label.toLowerCase()) : undefined);
        });
        let a = p.fast ? undefined : link(menu.links);
        // Not on screen (the menu is tucked away): open it as a person would, from the tab bar's Menu
        // on a phone or the top bar's button otherwise, then pick the link from the full menu
        if (!a && !p.fast) {
          const btn = (menu.button ?? []).map((b) => find(b)).find(Boolean);
          if (btn) {
            // The button toggles: a menu already open (someone explored while paused) is left open
            if (!menu.open || !find(menu.open)) {
              await reach(btn);
              await pause(150);
              p.cursor!.press();
              btn.click();
            }
            // The menu slides open; on a slow device its links take a moment to be there
            for (let tries = 0; tries < 8 && !a; tries++) {
              await pause(300);
              a = link(menu.open ? `${menu.open} a[href]` : menu.links);
            }
            // Nothing in the menu leads there: close it again, and say so for whoever keeps the story
            // (the walkthrough checks fail on this line, so a page without a visible way in gets one)
            if (!a) {
              console.warn(`live: no menu link to ${path}`);
              if (menu.scrim) find(menu.scrim)?.click();
              await pause(300);
            }
          }
        }
        if (a) {
          await reach(a);
          await pause(150);
          p.cursor!.press();
          a.click();
        } else {
          if (!p.fast && !menu.button) console.warn(`live: no link to ${path}`);
          p.host.navigate(path);
        }
        await pause(800);
        // A menu that stayed open over the page asked for is closed the same way
        if (!p.fast && menu.open && menu.scrim && find(menu.open) && find(menu.scrim)) {
          find(menu.scrim)!.click();
          await pause(300);
        }
        // A menu may reopen a section where it was left; pressing it once more leads to its front
        if (a && !again && at(p.host.here().split(/[?#]/)[0]!).startsWith(`${want}/`) && want !== "/") await p.stage(token).go(path, label, true);
      },
      /** Arrive at an address directly, as following a link from outside the portal would */
      open: async (path: string, after = 600) => {
        await tick();
        p.host.navigate(path);
        await pause(after);
      },
      /** Someone else does something in their own browser; everything on screen refreshes, and a
       * small note by the bell says who, so the other side of the work is easy to follow */
      others: async (fn: () => Promise<void>, after = 900, note?: string) => {
        await tick();
        await fn();
        await p.host.refresh();
        if (note && !p.fast) {
          const pop = document.createElement("div");
          pop.className = "live-pop";
          pop.textContent = note;
          document.body.append(pop);
          setTimeout(() => pop.remove(), 3600);
        }
        await pause(after);
      },
      /** The screen changes hands, or time passes: a card says so while `fn` does it, so nobody wonders whose page this is */
      cover: async (title: string, note: string, fn: () => Promise<void> | void, who?: string) => {
        await settleThought(true);
        await tick();
        if (p.fast) { await fn(); return void (await pause(0)); }
        const card = document.createElement("div");
        card.className = "live-pass";
        card.append(Object.assign(document.createElement("b"), { textContent: title }), Object.assign(document.createElement("span"), { textContent: note }));
        document.body.append(card);
        try {
          p.unhover();
          p.cursor!.hide(true);
          p.emit({ caption: "", ...(who === undefined ? {} : { who }) });
          await sleep(calm() ? 0 : 260);
          await fn();
          await pause(Math.max(900, 350 + (title.length + note.length) * 16));
        } finally {
          card.classList.add("off");
          setTimeout(() => card.remove(), 300);
          p.cursor!.hide(false);
        }
        await pause(250);
      },
      /** Scroll the page by some amount, smoothly */
      scroll: async (dy: number, after = 600) => {
        await tick();
        p.host.scroller().scrollBy({ top: dy, behavior: how() });
        await pause(after);
      },
      /** Back to the top of the page */
      top: async () => {
        await tick();
        p.host.scroller().scrollTo({ top: 0, behavior: how() });
        await pause(450);
      },
    };
  }
}

/** The helpers a section receives */
export type Stage = ReturnType<Player["stage"]>;
