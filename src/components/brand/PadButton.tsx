import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Drum-pad buttons (docs/styling-prd.md 3.1), after the DJ site's footer pads: a raised body on a solid plinth that
 * really goes down when pressed, with a short ember flash from inside. Use `padButtonVariants` + `asChild` to give a
 * link the same look. Toggle state: `aria-pressed="true"` or `data-state="on"` lights the pad's LED edge.
 */
export const padButtonVariants = cva(
  [
    "group/pad relative isolate inline-flex shrink-0 select-none items-center justify-center gap-2 overflow-hidden whitespace-nowrap",
    "font-medium [touch-action:manipulation]",
    "transition-[translate,box-shadow,background-color,color] duration-[var(--dur-fast)] ease-out-expo",
    // Press: the body drops onto its plinth; release springs back.
    "active:translate-y-[3px] active:duration-[var(--dur-press)] data-[pressed=true]:translate-y-[3px]",
    // Ember flash from inside on press (the ::after glow).
    "after:pointer-events-none after:absolute after:inset-0 after:-z-10 after:rounded-[inherit] after:opacity-0",
    "after:bg-[radial-gradient(circle_at_50%_65%,rgb(255_90_31/0.55),transparent_70%)] after:transition-opacity after:duration-[var(--dur-slow)]",
    "active:after:opacity-100 active:after:duration-0",
    "outline-none focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ember-400",
    "disabled:pointer-events-none disabled:translate-y-[3px] disabled:opacity-50 disabled:shadow-none aria-disabled:pointer-events-none aria-disabled:opacity-50",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  ],
  {
    variants: {
      variant: {
        /** Dark raised pad: the default for secondary actions and playback controls. */
        pad: [
          "bg-[linear-gradient(180deg,var(--color-ink-700),var(--color-ink-800))] text-paper shadow-pad",
          "hover:bg-[linear-gradient(180deg,#3d352d,var(--color-ink-700))] active:shadow-pad-pressed data-[pressed=true]:shadow-pad-pressed",
          "aria-pressed:text-ember-400 aria-pressed:[box-shadow:var(--shadow-pad),inset_0_0_0_1px_rgb(255_90_31/0.55),inset_0_-10px_18px_-10px_rgb(255_90_31/0.6)]",
          "data-[state=on]:text-ember-400",
        ],
        /** Primary pad in signal orange. Text is ink: white on ember fails contrast. */
        ember: [
          "bg-[linear-gradient(180deg,var(--color-ember-400),var(--color-ember-500)_55%,var(--color-ember-600))] text-ink-950 shadow-pad-ember",
          "hover:bg-[linear-gradient(180deg,var(--color-ember-300),var(--color-ember-400)_55%,var(--color-ember-500))]",
          "active:shadow-pad-ember-pressed data-[pressed=true]:shadow-pad-ember-pressed",
          "after:bg-[radial-gradient(circle_at_50%_65%,rgb(255_240_220/0.55),transparent_70%)]",
        ],
        /** Flat tertiary action that still gives tactile press feedback. */
        ghost: "text-paper-dim hover:bg-ink-800 hover:text-paper active:bg-ink-700",
      },
      size: {
        sm: "h-9 rounded-pad px-3.5 text-sm",
        md: "h-11 rounded-pad px-5 text-sm",
        lg: "h-14 rounded-[14px] px-7 text-base",
        "icon-sm": "size-9 rounded-pad",
        icon: "size-11 rounded-pad [&_svg:not([class*='size-'])]:size-5",
        "icon-lg": "size-16 rounded-[14px] [&_svg:not([class*='size-'])]:size-7",
      },
    },
    defaultVariants: { variant: "pad", size: "md" },
  },
);

export type PadButtonProps = React.ComponentProps<"button"> & VariantProps<typeof padButtonVariants> & { asChild?: boolean };

export function PadButton({ className, variant, size, asChild = false, type, ...props }: PadButtonProps) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      data-slot="pad-button"
      // A real <button> defaults to "button" so pads inside forms never submit by accident.
      type={asChild ? undefined : (type ?? "button")}
      className={cn(padButtonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
