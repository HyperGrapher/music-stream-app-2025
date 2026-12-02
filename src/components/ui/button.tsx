import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

/**
 * App-wide buttons on the Ember drum-pad look (docs/styling-prd.md Stage 2.2): pads sit on a plinth and go down when
 * pressed. Solid backgrounds (not gradients, unlike the brand `PadButton`) so existing `className` overrides still
 * merge cleanly. `primary` is the one ember action per view; `default`/`secondary` are dark pads; `outline`, `ghost`
 * and `link` stay flat (tinted banners, toolbars, inline actions).
 */
const pad = "active:translate-y-[3px] active:duration-[var(--dur-press)] disabled:shadow-none"
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-[translate,box-shadow,background-color,color,border-color] duration-[var(--dur-fast)] ease-out-expo [touch-action:manipulation] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        default: `bg-zinc-800 text-zinc-50 shadow-pad hover:bg-zinc-700 active:shadow-pad-pressed ${pad}`,
        primary: `bg-ember-500 font-semibold text-ink-950 shadow-pad-ember hover:bg-ember-400 active:shadow-pad-ember-pressed ${pad}`,
        destructive: `bg-red-600 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.22),0_4px_0_#7a1212,0_10px_18px_-8px_rgb(0_0_0/0.7)] hover:bg-red-700 active:shadow-[inset_0_2px_6px_rgb(0_0_0/0.35),0_1px_0_#7a1212] focus-visible:ring-destructive/40 ${pad}`,
        outline:
          "border bg-background shadow-xs hover:bg-accent hover:text-accent-foreground dark:bg-input/30 dark:border-input dark:hover:bg-input/50 active:translate-y-px",
        secondary: `bg-zinc-800 text-zinc-50 shadow-pad hover:bg-zinc-700 active:shadow-pad-pressed ${pad}`,
        ghost:
          "hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent/50 active:translate-y-px",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2 has-[>svg]:px-3",
        sm: "h-8 rounded-md gap-1.5 px-3 has-[>svg]:px-2.5",
        lg: "h-10 rounded-md px-6 has-[>svg]:px-4",
        icon: "size-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot : "button"

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
