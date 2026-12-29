// packages/portal/src/out-link.tsx - A link that leaves: it opens in a new tab and ends in the northeast arrow
// (.ext in @neon1llc/tokens neon1.css). A protocol link (mailto, tel, sms) opens its handler in place.
import type { AnchorHTMLAttributes, ReactNode } from "react";

/** The words a link starts with, through nested elements, so its arrow can take the right middle */
function firstWords(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) { for (const one of node) { const found = firstWords(one); if (found.trim()) return found; } return ""; }
  const props = (node as { props?: { children?: ReactNode; "aria-hidden"?: unknown } } | null)?.props;
  return props && !props["aria-hidden"] ? firstWords(props.children) : "";
}

/** A link's words with the last one bound to the arrow, so the arrow never starts a line. A longer unbroken address may still break */
export function OutEnd({ children }: { children: string }): React.JSX.Element {
  const [, words, last] = children.match(/^(.*?)(\S{1,28})$/s) ?? [];
  return last ? <>{words}<span className="ext-end">{last}</span></> : <>{children}</>;
}

/** The class that marks a link as outbound. Words that start with a capital center the arrow on the capitals, others on the lowercase letters */
export const outClass = (words: ReactNode): string => (/^[A-Z]/.test(firstWords(words).trimStart()) ? "ext cap" : "ext");

export interface OutLinkProps extends Pick<AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "title" | "className" | "onClick" | "aria-label"> { href: string; children: ReactNode; [data: `data-${string}`]: string | undefined }

export function OutLink({ href, title, className, children, ...rest }: OutLinkProps): React.JSX.Element {
  // One wrapper keeps the space between the words where the link is a flex box, and a button stays whole
  const bound = typeof children === "string" && !/\bbtn\b/.test(className ?? "");
  const tab = /^(mailto|tel|sms):/i.test(href) ? {} : { target: "_blank", rel: "noopener noreferrer" };
  return <a className={`${outClass(children)}${className ? ` ${className}` : ""}`} href={href} title={title} {...tab} {...rest}>{bound ? <span><OutEnd>{children as string}</OutEnd></span> : children}</a>;
}
