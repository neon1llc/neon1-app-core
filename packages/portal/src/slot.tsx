// packages/portal/src/slot.tsx - Radix's asChild idea in a few lines: the part renders its props onto its one child
// instead of a tag of its own, so a router's link (or any element) can be the row.
import { cloneElement, isValidElement, type HTMLAttributes, type ReactElement, type ReactNode } from "react";

/** Joins class names, skipping empty ones */
export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/** Renders `children` (one element) with `props` merged on: classes join, handlers run the child's first */
export function Slot({ children, ...props }: HTMLAttributes<HTMLElement> & { children?: ReactNode }) {
  if (!isValidElement(children)) return null;
  const child = children as ReactElement<Record<string, unknown>>;
  const own = child.props;
  const merged: Record<string, unknown> = { ...props, ...own };
  merged.className = cx(props.className, own.className as string | undefined) || undefined;
  for (const key of Object.keys(props)) {
    const mine = (props as Record<string, unknown>)[key], theirs = own[key];
    if (/^on[A-Z]/.test(key) && typeof mine === "function" && typeof theirs === "function") {
      merged[key] = (...args: unknown[]) => { (theirs as (...a: unknown[]) => void)(...args); (mine as (...a: unknown[]) => void)(...args); };
    }
  }
  return cloneElement(child, merged);
}
