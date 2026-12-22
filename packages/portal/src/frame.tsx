// packages/portal/src/frame.tsx - The portal's layout chrome as slots: Shell holds Side (the menu), Top (the bar), Content and
// TabBar. Each part draws the markup and class names the apps' stylesheets already style, and takes what goes in it
// from the app. Composition follows shadcn/ui's Sidebar (Provider, Sidebar, Menu, MenuButton); `asChild` follows Radix's Slot.
//
// Nothing here knows an app's data, router, theme names, or assistant. Reading settings and focus mode are only root
// attributes (see portal.css); with none set the markup is exactly the plain frame.
import { cloneElement, createContext, isValidElement, useContext, type AriaAttributes, type HTMLAttributes, type KeyboardEvent, type MouseEvent, type ReactNode, type Ref } from "react";
import type * as React from "react";
import { menuArrows } from "./menukeys.ts";
import { cx, Slot } from "./slot.tsx";

/** What a reader or the app has set for the whole portal. Every field is optional and leaves no trace when unset */
export interface Reading {
  /** The look's name, drawn by the app's own tokens (`data-look`) */
  look?: string;
  /** Root text size in px: 18, 20, 22 or 24 (`data-text`) */
  text?: 18 | 20 | 22 | 24;
  /** `reduce`: no motion in the chrome (`data-motion`) */
  motion?: "reduce";
  /** `high`: stronger contrast (`data-contrast`) */
  contrast?: "high";
  /** `print`: chrome hidden for printing (`data-print`) */
  print?: boolean;
}

// Whether focus mode is on, so the menu, bar and tab bar can hide themselves without props threaded through the app
const FocusCtx = createContext(false);

/** The frame's root settings, on top of the reading settings */
export interface ShellProps extends Reading {
  /** The rail form of the menu (`mini`) */
  mini?: boolean;
  /** Before sign-in: no menu or bar (`signed-out`) */
  signedOut?: boolean;
  /** Focus mode: the menu, bar and tab bar are hidden and unreachable, and `exit` stands in their place */
  focus?: boolean;
  /** The app's way out of focus mode; drawn first so it is the first stop */
  exit?: ReactNode;
  children?: ReactNode;
}

/** The root of the frame: turns the settings into root classes and `data-*` attributes and shares focus mode with the parts */
export function Shell({ mini, signedOut, focus, exit, look, text, motion, contrast, print, children }: ShellProps) {
  return (
    <FocusCtx.Provider value={Boolean(focus)}>
      <div
        className={cx("shell", mini && "mini", signedOut && "signed-out")}
        data-look={look}
        data-text={text}
        data-motion={motion}
        data-contrast={contrast}
        data-print={print ? "" : undefined}
        data-focus={focus ? "" : undefined}
      >
        {focus && exit ? <div className="focus-exit">{exit}</div> : null}
        {children}
      </div>
    </FocusCtx.Provider>
  );
}

/** The first stop for the keyboard: straight to the page, past the menu and bar. Focus moves in code, so the address never gains a #main */
export function SkipLink({ target = "main", children = "Skip to content" }: { target?: string; children?: ReactNode }) {
  return <a className="skip" href={`#${target}`} onClick={(e) => { e.preventDefault(); document.getElementById(target)?.focus(); }}>{children}</a>;
}

/** Behind the full menu; a tap outside closes it */
export function Scrim({ open, onClose }: { open: boolean; onClose: () => void }) {
  return <div className={cx("scrim", !open && "closing")} onClick={onClose} aria-hidden="true" />;
}

/** The side menu's parts and state; other attributes pass through to the `<aside>` */
export interface SideProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  open?: boolean;
  leaving?: boolean;
  /** The menu cannot be reached (closed on a phone, or behind a dialog) */
  inert?: boolean;
  /** Mark and name, the way home, and whatever sits at the end of that row */
  head: ReactNode;
  /** Context switcher at the top of the menu (an organization, a course, a class). Absent: nothing is drawn */
  switcher?: ReactNode;
  /** Rows: MenuList, MenuRow and MenuSep */
  children?: ReactNode;
  /** After the rows, inside the scroll area: the signed-in person and the links out */
  foot?: ReactNode;
  /** The row pinned under the scroll area */
  footer?: ReactNode;
  /** The menu element itself */
  ref?: Ref<HTMLElement>;
  /** Rows scroll inside their own area (`side-scroll`, the default); false: rows are direct children of the menu */
  scrolls?: boolean;
  scrollRef?: Ref<HTMLDivElement>;
  onScrollArea?: () => void;
}

/** The side menu: head, optional switcher, rows and foot, with the arrow keys of menukeys.ts. Hidden and inert in focus mode */
export function Side({ open, leaving, inert, head, switcher, children, foot, footer, scrolls = true, scrollRef, onScrollArea, className, onKeyDown, ...rest }: SideProps) {
  const focus = useContext(FocusCtx);
  return (
    <aside
      {...rest}
      className={cx("side", open && "open", leaving && "leaving", className)}
      aria-label="Menu"
      inert={inert || focus || undefined}
      hidden={focus || undefined}
      onKeyDown={(e: KeyboardEvent<HTMLElement>) => { menuArrows(e); onKeyDown?.(e); }}
    >
      <div className="side-head">{head}</div>
      {/* Edge to edge, exactly on the top bar's bottom edge: the head row above is the top bar's own height */}
      <div className="edge edge-top" aria-hidden="true" />
      {scrolls ? (
        <div className="side-scroll" ref={scrollRef} onScroll={onScrollArea}>
          {switcher}
          {children}
          {foot}
        </div>
      ) : (
        <>
          {switcher}
          {children}
          {foot}
        </>
      )}
      {footer ? <div className="menu-footer">{footer}</div> : null}
    </aside>
  );
}

/** A list of menu rows */
export function MenuList({ className, children, ...rest }: HTMLAttributes<HTMLUListElement>) {
  return <ul {...rest} className={cx("nav", className)}>{children}</ul>;
}

/** A group's heading row between lists of rows */
export function MenuSep({ children }: { children?: ReactNode }) {
  return <li className="sep"><span className="lbl gl"><span className="gt">{children}</span></span></li>;
}

/** One row's content and target; aria attributes pass through to the link */
export interface MenuRowProps extends AriaAttributes {
  icon?: ReactNode;
  label: ReactNode;
  /** A small count or mark at the row's end; absent: none */
  badge?: ReactNode;
  /** This row is the page in view: the row gets `aria-current="page"` and the class the stylesheet draws */
  current?: boolean;
  /** Render onto your own link or button instead of an `<a>` (a router's Link, say) */
  asChild?: boolean;
  href?: string;
  onClick?: (e: MouseEvent<HTMLElement>) => void;
  children?: ReactNode;
  title?: string;
}

/** One menu row: icon, label, optional badge. The target is at least 44px tall by the stylesheet; the state is in aria, never in hover.
 * With `asChild` the one child is the link (a router's NavLink, say) and the row's parts go inside it */
export function MenuRow({ icon, label, badge, current, asChild, href, onClick, title, children, ...aria }: MenuRowProps) {
  const inner = (
    <>
      {icon}
      <span className="lbl">{label}</span>
      {badge != null && badge !== false ? <span className="badge">{badge}</span> : null}
    </>
  );
  const props = { className: current ? "active" : undefined, "aria-current": current ? ("page" as const) : undefined, title, onClick, ...aria };
  return (
    <li>
      {asChild && isValidElement(children) ? <Slot {...props}>{cloneElement(children as React.ReactElement<{ children?: ReactNode }>, undefined, inner)}</Slot> : <a href={href} {...props}>{inner}</a>}
    </li>
  );
}

/** What the top bar holds, in drawing order */
export interface TopProps {
  /** Mark and name, before the menu button; absent in the rail form */
  brand?: ReactNode;
  /** The menu button */
  menuButton: ReactNode;
  /** The page's crumbs */
  crumbs?: ReactNode;
  /** The bar's own controls, in order: messages, a next-session chip, search, display, notifications, profile. Each is optional and app-supplied */
  children?: ReactNode;
}

/** The top bar: brand, menu button, crumbs, then the app's controls at the end. Hidden and inert in focus mode */
export function Top({ brand, menuButton, crumbs, children }: TopProps) {
  const focus = useContext(FocusCtx);
  return (
    <header className="top" hidden={focus || undefined} inert={focus || undefined}>
      {brand}
      {menuButton}
      <div className="crumb">{crumbs}</div>
      <span className="spacer" />
      {children}
    </header>
  );
}

/** The bar's controls that fold into one menu on phones: draw this around the ones that can wait. The stylesheet (portal.css) shows
 * the controls inline above the phone width and inside the disclosure below it */
export function TopOverflow({ label = "More", children }: { label?: string; children?: ReactNode }) {
  return (
    <details className="top-more">
      <summary aria-label={label}>{label}</summary>
      <div className="top-more-list">{children}</div>
    </details>
  );
}

/** The page. `id` is what the skip link jumps to */
export function Content({ id = "main", children, ...rest }: HTMLAttributes<HTMLElement>) {
  return <main {...rest} className={cx("content", rest.className)} id={id} tabIndex={-1}>{children}</main>;
}

/** Phones: the main places at the bottom, within thumb reach */
export function TabBar({ label = "Main", inert, children }: { label?: string; inert?: boolean; children?: ReactNode }) {
  const focus = useContext(FocusCtx);
  return <nav className="tabbar" aria-label={label} inert={inert || focus || undefined} hidden={focus || undefined}>{children}</nav>;
}
