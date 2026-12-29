// packages/portal/src/walkthrough/bar.tsx - The walkthrough's controls, above the portal: one segment per chapter showing where the story
// is, the last chapter on the left, the next on the right, and between them play, speed, and the chapter's name, which opens every
// chapter plus the other walkthroughs. Around it: the card before Start, the narration band under the controls, and the card at the
// end. Space plays or pauses; the arrow keys step between chapters. The app gives its own links and words in `Words`.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Player, View } from "./player.ts";

/** Another walkthrough, as the list and the end card offer it */
export interface Offer { href: string; title: string; blurb: string; length?: string }
export interface Words {
  /** Beside "Guided walkthrough" in the bar ("Fictional family") */
  fiction: [short: string, rest?: string];
  /** Where Exit goes */
  exit: { href: string; label: string };
  /** A copy of the app to try by hand, when there is one */
  tryIt?: string;
  /** The whole story, offered from a chapter or a short */
  full: Offer & { id: string };
  shorts: (Offer & { id: string })[];
  /** Under the end card's buttons, and under the stopped card */
  endFoot?: ReactNode;
  stopFoot?: (show: string, chapter: number, title: string) => ReactNode;
}

// Typing in a field, or a focused control that already answers Space, keeps its own keys
const ownsKeys = (t: EventTarget | null) => t instanceof Element && Boolean(t.closest("input, textarea, select, button, a, [contenteditable=true], dialog"));

const DRAWN = { play: "M7 4.5v15l12-7.5z", pause: "M8 5v14M16 5v14", again: "M4 5v5h5M4.6 10a8 8 0 1 1-.6 4", speed: "M4.5 17a8.5 8.5 0 1 1 15 0M12 14l3.5-4.5", arrow: "M4 12h15M13 6l6 6-6 6" } as const;
function Icon({ name, size = 16, className }: { name: keyof typeof DRAWN; size?: number; className?: string }) {
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill={name === "play" ? "currentColor" : "none"} stroke="currentColor" strokeWidth={name === "pause" ? 3 : 2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={DRAWN[name]} /></svg>;
}


/** A card over the portal: the one before Start, the one at the end, and the one for a stumble. It sits
 * under the bar, dims the page behind it, and takes focus so Enter and Space act on its first button */
function Card({ label, children, onClose }: { label: string; children: ReactNode; onClose?: () => void }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { ref.current?.querySelector<HTMLElement>("[data-first]")?.focus({ preventScroll: true }); }, []);
  // Escape closes a card that can be put away; the Start in the bar is still there
  useEffect(() => {
    if (!onClose) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [onClose]);
  return createPortal(
    <div className="live-card-back">
      <section ref={ref} className="live-card" role="dialog" aria-label={label}>{children}</section>
    </div>,
    document.body,
  );
}


/** The bar, bound to one player */
export function LiveBar({ player, words }: { player: Player; words: Words }) {
  const [v, setV] = useState<View>(player.view);
  const [list, setList] = useState(false);
  const [intro, setIntro] = useState(true);
  const [speedOpen, setSpeedOpen] = useState(false);
  const [speed, setSpeed] = useState(player.speed);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => player.subscribe(setV), [player]);
  const prev = player.sections[v.index - 1];
  const next = player.sections[v.index + 1];
  const show = player.show;
  // One chapter on its own counts as a short: it offers the full story beside the other demos
  const short = show.id !== words.full.id || player.focused;
  const { exit, tryIt, full, shorts } = words;

  // The middle opens the list and pauses, so nothing moves while choosing
  const openList = () => {
    if (!list && !v.idle && !v.done) player.pause();
    setList(!list);
  };
  // A tap outside the open list closes it; Escape too
  useEffect(() => {
    if (!list && !speedOpen) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) { setList(false); setSpeedOpen(false); } };
    // Escape from inside a list returns focus to the bar's control that opened it (AP-04)
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const inside = box.current?.contains(document.activeElement) && document.activeElement !== box.current;
      setList(false); setSpeedOpen(false);
      if (inside) box.current?.querySelector<HTMLButtonElement>(speedOpen ? ".live-speed" : ".live-now")?.focus();
    };
    addEventListener("pointerdown", away);
    addEventListener("keydown", esc);
    return () => { removeEventListener("pointerdown", away); removeEventListener("keydown", esc); };
  }, [list, speedOpen]);
  const jump = (i: number) => { setList(false); void player.goTo(i); };
  // Keyboard: Space plays and pauses, the arrows step back and on, wherever focus isn't already busy
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || ownsKeys(e.target)) return;
      if (e.key === " ") { e.preventDefault(); player.toggle(); }
      else if (e.key === "ArrowRight" && v.index < player.sections.length - 1) void player.goTo(v.index + 1);
      else if (e.key === "ArrowLeft" && v.index > 0) void player.goTo(v.index - 1);
    };
    addEventListener("keydown", keys);
    return () => removeEventListener("keydown", keys);
  }, [player, v.index]);

  // The narration shows while the story is on screen: not before Start, behind the catch-up cover, or
  // once a card has taken over. Paused, it stays, so a paused screen still says what it's showing
  const narration = v.idle ? show.blurb : !v.done && !v.skipping && !v.failed ? v.caption : "";
  // A refresh partway through comes back to its chapter; the card offers to carry on or start over
  const resumeAt = player.resumeAt;
  const length = show.length ?? "a few minutes";

  return (
    <div className="live-bar" ref={box} role="region" aria-label="Guided walkthrough controls">
      <div className="live-inner">
        {/* What this is, at every chapter: a fictional walkthrough, with a way to try it by hand and
            a way out that doesn't depend on anything the story is doing underneath */}
        <div className="live-meta">
          {/* Whose screen it is takes the name's place on a phone; the story can pass from one person to another */}
          <span className="live-what"><b>Guided walkthrough</b><span className="live-fiction">{words.fiction[0]}{words.fiction[1] && <span className="wide"> {words.fiction[1]}</span>}</span>{v.who && !v.idle && !v.done && <span className="live-who" key={v.who}>{v.who}</span>}</span>
          <span className="live-exits">
            {tryIt && <a href={tryIt}>Try it<span className="wide"> yourself</span></a>}
            <a href={exit.href} className="live-exit">Exit<span className="wide"> tour</span></a>
          </span>
        </div>
        {/* One segment per chapter: done ones full, the current one filling, the rest empty */}
        <div className="live-line" aria-hidden="true">
          {player.sections.map((s, i) => (
            <span key={s.id} className={i === v.index ? "now" : undefined}>
              <i style={{ transform: `scaleX(${v.done || i < v.index ? 1 : i === v.index ? v.progress : 0})` }} />
            </span>
          ))}
        </div>
        <div className="live-row">
          {/* Back and on name the neighbouring chapters; at either end the button steps aside */}
          <button className={`live-step back${prev ? "" : " none"}`} onClick={() => jump(v.index - 1)} disabled={!prev} aria-label={prev ? `Back to ${prev.title}` : undefined}>
            <Icon name="arrow" className="live-arr live-back" /><span>{prev?.title}</span>
          </button>
          <div className="live-mid">
            {/* Before it starts the one button says Start, as the card below it does */}
            <button className={`live-play${v.idle ? " start" : ""}${v.idle && intro ? " wait" : ""}`} inert={v.idle && intro} onClick={() => player.toggle()} aria-label={v.idle ? undefined : v.done ? "Watch again" : v.paused ? "Play" : "Pause"} title={v.done ? "Watch again" : undefined}>
              {v.done ? <Icon name="again" size={16} /> : v.paused || v.idle ? <Icon name="play" /> : <Icon name="pause" />}
              {v.idle && <span>Start</span>}
            </button>
            {/* Speed: a slider from half to twice the calm default, remembered on this device */}
            <span className="live-speed-wrap">
              <button className="live-speed" onClick={() => setSpeedOpen(!speedOpen)} aria-expanded={speedOpen} aria-label={`Speed ${speed}x`}>
                <Icon name="speed" size={14} /><span>{speed}x</span>
              </button>
              {speedOpen && (
                <span className="live-speed-pop">
                  <span className="small">0.5x</span>
                  <input type="range" min={0.5} max={2} step={0.25} value={speed} aria-label="Playback speed"
                    onChange={(e) => { const n = Number(e.target.value); setSpeed(n); player.setSpeed(n); }} />
                  <span className="small">2x</span>
                  <b className="live-speed-now">{speed}x</b>
                </span>
              )}
            </span>
            {/* The chapter playing, which opens the list of them. Under it, only the player's own state
                (paused, skipping ahead): the narration itself is the band under the controls */}
            <button className="live-now" onClick={openList} aria-expanded={list} aria-controls="live-list">
              <span className="live-title">{v.idle || (v.skipping && player.focused) ? show.title : v.done ? `${show.title} · the end` : <>{player.sections.length > 1 && <span className="live-count">{v.index + 1}/{player.sections.length} · </span>}{v.title}</>}</span>
              {v.note && !v.idle && !v.done && !v.skipping && <span className="live-note">{v.note}</span>}
              <Icon name="arrow" className="live-caret" />
            </button>
          </div>
          <button className={`live-step fwd${next ? "" : " none"}`} onClick={() => jump(v.index + 1)} disabled={!next} aria-label={next ? `On to ${next.title}` : undefined}>
            <span>{next?.title}</span><Icon name="arrow" className="live-arr" />
          </button>
        </div>
      </div>
      {/* While it plays, the portal underneath doesn't take clicks, so a stray click can't knock the
          story off course. Pause to explore; resuming plays the chapter again from its start */}
      {!v.paused && !v.done && !v.idle && createPortal(<div className="live-shield" aria-hidden="true" />, document.body)}
      {/* While earlier chapters are set up out of sight (a jump ahead, a link from the FAQs), a loading
          screen in the page's own color covers them: where it's going, why it's waiting, and how far
          along it is. Its card fades in after a moment, so a quick setup never flashes one */}
      {v.skipping && createPortal(
        <div className="live-veil" role="status" aria-live="polite">
          <div className="live-load">
            <p className="live-card-eye">{player.focused ? "Guided walkthrough" : `Chapter ${v.index + 1} of ${player.sections.length}`}</p>
            <h2>{player.focused ? show.title : v.title}</h2>
            <p>Setting up the story so far. This takes a few seconds.</p>
            <div className="live-load-bar" aria-hidden="true"><i style={{ transform: `scaleX(${Math.max(0.04, v.loading)})` }} /></div>
          </div>
        </div>, document.body)}
      {/* The narration: what's happening on screen, in a band under the controls that the page starts
          below, so it never covers anything. Screen readers hear each new line */}
      {createPortal(<div className={`live-sub${narration ? " on" : ""}`} role="status" aria-live="polite"><span key={narration}>{narration}</span></div>, document.body)}

      {/* Before Start: who this is, what's coming, and how long it takes. Nothing moves until the
          visitor says so, however fast or slowly they read */}
      {v.idle && intro && (
        <Card label="Before the walkthrough starts" onClose={() => setIntro(false)}>
          <p className="live-card-eye">Guided walkthrough · {length} · fictional data</p>
          {resumeAt !== undefined ? (
            <>
              <h2>Pick up where you left off</h2>
              <p>You were at chapter {resumeAt + 1} of {player.sections.length}, “{player.sections[resumeAt]!.title}”, in {show.title.toLowerCase()}. Nothing was saved, so the story so far is set up again first.</p>
            </>
          ) : (
            <>
              <h2>{show.intro?.heading ?? show.title}</h2>
              {(show.intro?.text ?? [show.blurb]).map((t) => <p key={t}>{t}</p>)}
            </>
          )}
          <div className="live-card-acts">
            <button className="live-btn primary" data-first onClick={() => void player.start()}><Icon name="play" />{resumeAt !== undefined ? "Continue" : "Start"}</button>
            {resumeAt !== undefined && <button className="live-btn" onClick={() => void player.start(0)}>Start from the beginning</button>}
            {tryIt && <a className="live-btn" href={tryIt}>Try it yourself instead</a>}
            <button className="live-btn" onClick={() => setIntro(false)}>Close</button>
          </div>
        </Card>
      )}

      {/* The end: what just happened, in a sentence, and where to go from here */}
      {v.done && !list && (
        <Card label="The walkthrough has ended">
          <p className="live-card-eye">The end · {show.title}</p>
          <h2>{show.end ?? "That's the whole of it."}</h2>
          {show.recap && <p>{show.recap}</p>}
          <div className="live-card-acts">
            {short ? <a className="live-btn primary" data-first href={full.href}>Watch the full story<small>{full.length}</small></a>
              : tryIt && <a className="live-btn primary" data-first href={tryIt}>Try it yourself<small>the same portal, in your hands</small></a>}
            {short && tryIt && <a className="live-btn" href={tryIt}>Try it yourself</a>}
            <button className="live-btn" data-first={short || tryIt ? undefined : ""} onClick={() => player.toggle()}><Icon name="again" size={14} />Watch again</button>
            <button className="live-btn" onClick={() => setList(true)}>Other walkthroughs</button>
          </div>
          <p className="live-card-foot"><a href={exit.href}>{exit.label}</a></p>
          {words.endFoot}
        </Card>
      )}

      {/* A stumble the player couldn't recover from: said plainly, with ways on, never a silent loop */}
      {v.failed && !list && (
        <Card label="The walkthrough stopped">
          <p className="live-card-eye">Stopped at {player.sections.length > 1 ? `chapter ${v.index + 1} · ` : ""}{v.title}</p>
          <h2>This part didn't play as written</h2>
          <p>The walkthrough stopped rather than show you something wrong. Nothing is broken on your side, and nothing was saved or sent.</p>
          <div className="live-card-acts">
            <button className="live-btn primary" data-first onClick={() => void player.goTo(v.index)}>Play this chapter again</button>
            <button className="live-btn" onClick={() => void player.goTo(0)}>Start over</button>
            {tryIt && <a className="live-btn" href={tryIt}>Try it yourself instead</a>}
          </div>
          {words.stopFoot?.(show.title, v.index + 1, v.title)}
        </Card>
      )}

      {/* Every chapter in order, the current one marked; it unrolls downward from the bar. Below, the
          other walkthroughs (a different show loads fresh) */}
      <div id="live-list" className={`live-list${list ? " open" : ""}`} inert={!list}>
        <p className="live-list-h">{show.title}</p>
        {/* How a reload behaves, said where someone would look for it */}
        <p className="live-list-note">Nothing here is saved. A reload comes back to the same chapter, with fresh fictional data.</p>
        <ol>
          {player.sections.map((s, i) => (
            <li key={s.id}>
              <button aria-current={i === v.index && !v.done ? "step" : undefined} className={i === v.index && !v.done ? "on" : v.done || i < v.index ? "past" : ""} onClick={() => jump(i)}>
                <span className="n">{i + 1}</span>{s.title}
              </button>
            </li>
          ))}
        </ol>
        {(short || shorts.length > 0) && <p className="live-list-h">{short ? "Other walkthroughs" : "Short walkthroughs"}</p>}
        <ul>
          {short && <li><a href={full.href}><span className="n"><Icon name="arrow" size={12} /></span><span>The full story<small>{full.blurb}{full.length ? ` · ${full.length}` : ""}</small></span></a></li>}
          {shorts.filter((s) => s.id !== show.id).map((s) => (
            <li key={s.id}><a href={s.href}><span className="n"><Icon name="arrow" size={12} /></span><span>{s.title}<small>{s.blurb}{s.length ? ` · ${s.length}` : ""}</small></span></a></li>
          ))}
        </ul>
      </div>
    </div>
  );
}
