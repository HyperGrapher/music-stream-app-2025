"use client";

import { Search } from "lucide-react";

import { Input } from "@/components/ui/input";
import { useSearchCombobox } from "@/hooks/useSearchCombobox";

export { rememberSearch } from "@/hooks/useSearchCombobox";

/** Navbar search with autocomplete (SE-1): debounced 150 ms, min 2 chars, keyboard navigable, recent searches when empty. */
export function SearchBox() {
  const { formRef, listId, open, active, setActive, options, go, onSubmit, inputProps } = useSearchCombobox();

  return (
    <form ref={formRef} role="search" className="relative w-full" onSubmit={onSubmit}>
      <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-gray-400" />
      <Input
        {...inputProps}
        aria-label="Search tracks and creators"
        placeholder="Search tracks and creators"
        className="w-full rounded-md border-none bg-gray-800 py-2 pr-4 pl-10 text-white focus:ring-1 focus:ring-orange-500"
      />
      {open && (
        <ul id={listId} role="listbox" className="absolute top-full right-0 left-0 z-50 mt-1 max-h-96 overflow-y-auto rounded-md border border-zinc-800 bg-zinc-900 py-1 shadow-xl">
          {options.map((option, index) => (
            <li key={option.key} role="presentation">
              {(index === 0 || options[index - 1]!.group !== option.group) && option.group ? <p className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-zinc-400 uppercase">{option.group}</p> : null}
              <button id={option.id} type="button" role="option" aria-selected={index === active} onMouseEnter={() => setActive(index)} onClick={() => go(option)} className={`flex w-full items-center gap-3 px-3 py-1.5 text-left text-sm ${index === active ? "bg-zinc-800" : ""}`}>
                {option.image ? <img src={option.image} alt="" className="h-8 w-8 rounded object-cover" /> : <span className="h-8 w-8 rounded bg-zinc-800" />}
                <span className="min-w-0"><span className="block truncate text-white">{option.label}</span>{option.hint ? <span className="block truncate text-xs text-zinc-400">{option.hint}</span> : null}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
