import { cn } from "@/lib/utils";

/**
 * The mono label above a page or section title, with the ember status dot from the landing hero
 * (docs/styling-prd.md 3.10). Every page title in the app carries one, so all pages share the landing's voice.
 */
export function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn("eyebrow flex items-center gap-2 text-paper-mute", className)}>
      <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-ember-500 shadow-[0_0_8px_var(--color-ember-500)]" />
      {children}
    </p>
  );
}
