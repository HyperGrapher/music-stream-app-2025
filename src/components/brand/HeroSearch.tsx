"use client";

import { ArrowRight, Clock, Search } from "lucide-react";
import { useEffect, useRef } from "react";

import { useSearchCombobox } from "@/hooks/useSearchCombobox";
import { cn } from "@/lib/utils";

import { PadButton } from "./PadButton";

/**
 * The landing page's focal search field (docs/styling-prd.md 3.5). Same behaviour as the navbar search
 * (`useSearchCombobox`), in a large pad-like field: an equaliser that "listens" while you type, an ember focus glow,
 * a `/` shortcut that focuses it from anywhere on the page, and a drum-pad submit button.
 */
export function HeroSearch({ className, autoFocusShortcut = true }: { className?: string; autoFocusShortcut?: boolean }) {
  const { formRef, listId, text, open, active, setActive, options, go, onSubmit, inputProps, loading } = useSearchCombobox();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!autoFocusShortcut) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el?.isContentEditable || el?.closest("input, textarea, select, [contenteditable=true]")) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [autoFocusShortcut]);

  const typing = text.trim().length > 0;

  return (
    <form ref={formRef} role="search" aria-label="Search Music Stream" onSubmit={onSubmit} className={cn("group/search relative", className)}>
      <div
        className={cn(
          "relative flex h-16 items-center gap-3 rounded-[20px] bg-ink-850/90 pr-2 pl-5 backdrop-blur-md sm:h-[4.5rem] sm:gap-4 sm:pl-6",
          "ring-1 ring-line-strong [box-shadow:inset_0_2px_10px_rgb(0_0_0/0.45),0_20px_50px_-20px_rgb(0_0_0/0.9)]",
          "transition-[box-shadow,background-color] duration-[var(--dur-base)] ease-out-expo",
          "hover:bg-ink-800/90 focus-within:bg-ink-850 focus-within:ring-ember-400/70 focus-within:[box-shadow:inset_0_2px_10px_rgb(0_0_0/0.45),var(--shadow-glow)]",
        )}
      >
        {/* Equaliser glyph: rests as a search icon, turns into bars that "listen" while you type. */}
        <span aria-hidden className="relative grid size-6 flex-none place-items-center text-paper-mute group-focus-within/search:text-ember-400">
          <Search className={cn("size-5 transition-[opacity,scale] duration-[var(--dur-base)]", typing && "scale-50 opacity-0")} />
          <span className={cn("absolute inset-0 flex items-end justify-center gap-[3px] pb-0.5 transition-opacity duration-[var(--dur-base)]", typing ? "opacity-100" : "opacity-0")}>
            {[0, 180, 90, 270].map((delay) => (
              <span
                key={delay}
                className={cn("h-5 w-[3px] origin-bottom rounded-full bg-current", typing && "animate-eq", loading && "[animation-duration:0.45s]")}
                style={{ animationDelay: `${delay}ms` }}
              />
            ))}
          </span>
        </span>
        <label htmlFor={`${listId}-input`} className="sr-only">
          Search for artists, bands, tracks, podcasts
        </label>
        <input
          {...inputProps}
          id={`${listId}-input`}
          ref={inputRef}
          placeholder="Search for artists, bands, tracks, podcasts"
          enterKeyHint="search"
          className="h-full min-w-0 flex-1 bg-transparent text-base text-paper outline-none placeholder:text-paper-mute focus-visible:outline-none sm:text-lg [&::-webkit-search-cancel-button]:appearance-none"
        />
        <kbd
          aria-hidden
          className="hidden h-7 min-w-7 place-items-center rounded-md px-2 font-mono text-xs text-paper-mute ring-1 ring-line-strong transition-opacity group-focus-within/search:opacity-0 sm:grid"
        >
          /
        </kbd>
        <PadButton type="submit" variant="ember" size="icon" aria-label="Search" className="sm:size-13 sm:rounded-[12px]">
          <ArrowRight className="size-5" strokeWidth={2.5} />
        </PadButton>
      </div>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Search suggestions"
          className="absolute top-full right-0 left-0 z-40 mt-3 max-h-[min(26rem,60vh)] overflow-y-auto rounded-card bg-ink-900/95 p-2 text-left shadow-card ring-1 ring-line-strong backdrop-blur-xl"
        >
          {options.map((option, index) => (
            <li key={option.key} role="presentation">
              {(index === 0 || options[index - 1]!.group !== option.group) && option.group ? (
                <p className="eyebrow px-3 pt-3 pb-1.5 text-paper-mute">{option.group}</p>
              ) : null}
              <button
                id={option.id}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={index === active}
                onMouseEnter={() => setActive(index)}
                onClick={() => go(option)}
                className={cn(
                  "relative flex w-full items-center gap-3 rounded-[12px] px-3 py-2 text-left text-sm transition-colors duration-[var(--dur-fast)]",
                  index === active ? "bg-ink-800 text-paper" : "text-paper-dim",
                )}
              >
                <span aria-hidden className={cn("absolute top-2 bottom-2 left-0 w-[3px] rounded-full bg-ember-500 transition-opacity", index === active ? "opacity-100" : "opacity-0")} />
                {option.image ? (
                  <img src={option.image} alt="" className="size-10 flex-none rounded-lg object-cover" />
                ) : (
                  <span className="grid size-10 flex-none place-items-center rounded-lg bg-ink-800 text-paper-mute">
                    {option.key.startsWith("r-") ? <Clock className="size-4" /> : <Search className="size-4" />}
                  </span>
                )}
                <span className="min-w-0">
                  <span className="block truncate font-medium text-paper">{option.label}</span>
                  {option.hint ? <span className="block truncate text-xs text-paper-mute">{option.hint}</span> : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
