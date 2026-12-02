import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Round play/pause key (docs/styling-prd.md 3.2b; styles in tokens.css `.transport`). Graphite for lists and artwork,
 * porcelain for the main play button of a view. Never orange: the playing state is a cream halo (`playing`).
 */
export const transportVariants = cva("transport", {
  variants: {
    tone: { graphite: "", porcelain: "transport-porcelain" },
    size: {
      sm: "size-9 [&_svg]:size-3.5",
      md: "size-11 [&_svg]:size-4",
      lg: "size-14 [&_svg]:size-5",
      xl: "size-[4.5rem] [&_svg]:size-7",
      /** A pill for labelled actions such as "Play all". */
      pill: "h-11 px-5 text-sm font-semibold [&_svg]:size-4",
    },
  },
  defaultVariants: { tone: "graphite", size: "md" },
});

export type TransportButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof transportVariants> & {
    /** Lights the cream halo while this key's track is playing. */
    playing?: boolean;
  };

export function TransportButton({ className, tone, size, playing, type, ...props }: TransportButtonProps) {
  return (
    <button
      data-slot="transport"
      type={type ?? "button"}
      data-playing={playing ? "true" : undefined}
      className={cn(transportVariants({ tone, size }), className)}
      {...props}
    />
  );
}
