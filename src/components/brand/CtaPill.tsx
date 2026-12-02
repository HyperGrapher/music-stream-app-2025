import { ArrowUpRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Marketing call-to-action (docs/styling-prd.md 3.3), after the DJ site's pill: on hover a fill wipes up from the
 * bottom, the label slides up to reveal a copy of itself and the icon in the disc swaps out diagonally. Deliberately
 * no magnetic effect: the button never moves with the pointer. A press nudges it down 1px for tactile feedback.
 */
const variants = {
  // --pill-*: resting colours; --wipe-*: colours once the fill has wiped up.
  ember: "[--pill-bg:var(--color-ember-500)] [--pill-fg:var(--color-ink-950)] [--disc-bg:var(--color-ink-950)] [--disc-fg:var(--color-ember-400)] [--wipe-bg:var(--color-paper)] [--wipe-fg:var(--color-ink-950)]",
  paper: "[--pill-bg:var(--color-paper)] [--pill-fg:var(--color-ink-950)] [--disc-bg:var(--color-ink-950)] [--disc-fg:var(--color-paper)] [--wipe-bg:var(--color-ember-500)] [--wipe-fg:var(--color-ink-950)]",
  ink: "[--pill-bg:transparent] [--pill-fg:var(--color-paper)] [--disc-bg:var(--color-paper)] [--disc-fg:var(--color-ink-950)] [--wipe-bg:var(--color-paper)] [--wipe-fg:var(--color-ink-950)] ring-1 ring-inset ring-line-strong",
} as const;

const sizes = {
  md: "h-12 gap-4 pr-1.5 pl-6 text-[0.95rem] [--disc:2.25rem]",
  lg: "h-15 gap-5 pr-2 pl-7 text-base sm:h-16 sm:pl-8 sm:text-lg [--disc:2.75rem] sm:[--disc:3rem]",
} as const;

type Common = {
  children: string;
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  icon?: LucideIcon;
  className?: string;
};
type AsLink = Common & { href: string } & Omit<React.ComponentProps<typeof Link>, "href" | "children" | "className">;
type AsButton = Common & { href?: undefined } & Omit<React.ComponentProps<"button">, "children" | "className">;

export function CtaPill(props: AsLink | AsButton) {
  const { children, variant = "ember", size = "md", icon: Icon = ArrowUpRight, className, ...rest } = props;
  const classes = cn(
    "group/pill relative isolate inline-flex items-center justify-between overflow-hidden rounded-full font-semibold whitespace-nowrap",
    "bg-[var(--pill-bg)] text-[var(--pill-fg)] transition-[color,translate] duration-[var(--dur-slow)] ease-out-expo",
    "hover:text-[var(--wipe-fg)] focus-visible:text-[var(--wipe-fg)] active:translate-y-px active:duration-[var(--dur-press)]",
    "outline-none focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ember-400",
    // The wipe.
    "before:absolute before:inset-0 before:-z-10 before:translate-y-[101%] before:rounded-[inherit] before:bg-[var(--wipe-bg)]",
    "before:transition-transform before:duration-[var(--dur-slow)] before:ease-out-expo hover:before:translate-y-0 focus-visible:before:translate-y-0",
    variants[variant],
    sizes[size],
    className,
  );

  const inner = (
    <>
      <span className="relative block h-[1.3em] overflow-hidden leading-[1.3em]">
        <span className="block transition-transform duration-[var(--dur-slow)] ease-out-expo group-hover/pill:-translate-y-full group-focus-visible/pill:-translate-y-full">
          {children}
        </span>
        <span aria-hidden className="absolute top-full left-0 block transition-transform duration-[var(--dur-slow)] ease-out-expo group-hover/pill:-translate-y-full group-focus-visible/pill:-translate-y-full">
          {children}
        </span>
      </span>
      <span
        aria-hidden
        className="relative grid size-[var(--disc)] flex-none place-items-center overflow-hidden rounded-full bg-[var(--disc-bg)] text-[var(--disc-fg)] transition-colors duration-[var(--dur-base)] group-hover/pill:bg-ink-950 group-hover/pill:text-ember-400"
      >
        <Icon className="size-[45%] [grid-area:1/1] transition-transform duration-[var(--dur-slow)] ease-out-expo group-hover/pill:translate-x-[160%] group-hover/pill:-translate-y-[160%]" strokeWidth={2.25} />
        <Icon className="size-[45%] -translate-x-[160%] translate-y-[160%] [grid-area:1/1] transition-transform duration-[var(--dur-slow)] ease-out-expo group-hover/pill:translate-0" strokeWidth={2.25} />
      </span>
    </>
  );

  if (props.href !== undefined) {
    const { href, ...linkProps } = rest as Omit<AsLink, keyof Common>;
    return (
      <Link href={href} className={classes} {...linkProps}>
        {inner}
      </Link>
    );
  }
  const { type = "button", ...buttonProps } = rest as Omit<AsButton, keyof Common | "href">;
  return (
    <button type={type} className={classes} {...buttonProps}>
      {inner}
    </button>
  );
}
