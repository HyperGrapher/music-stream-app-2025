"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { api } from "@/trpc/react";

const RECENT_KEY = "recent-searches-v1";

const readRecent = (): string[] => {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string").slice(0, 8) : [];
  } catch {
    return [];
  }
};

export function rememberSearch(q: string) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([q, ...readRecent().filter((r) => r !== q)].slice(0, 8)));
  } catch {
    // Recent searches are a convenience only.
  }
}

export type SearchOption = { key: string; id: string; href: string; label: string; hint?: string; image?: string | null; group: string };

/**
 * Search autocomplete behaviour (SE-1), shared by the navbar `SearchBox` and the landing page `HeroSearch`: debounced
 * 150 ms suggestions from 2 characters, recent searches when empty, and the ARIA combobox wiring (arrow keys, Enter,
 * Escape, `aria-activedescendant`). Components only render.
 */
export function useSearchCombobox() {
  const router = useRouter();
  const listId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [text, setText] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(text.trim()), 150);
    return () => clearTimeout(timer);
  }, [text]);
  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!formRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const query = api.search.suggest.useQuery({ q: debounced }, { enabled: debounced.length >= 2, staleTime: 30_000 });
  const data = debounced.length >= 2 ? query.data : undefined;

  const options: SearchOption[] = [];
  const add = (o: Omit<SearchOption, "id">) => options.push({ ...o, id: `${listId}-${options.length}` });
  if (text.trim().length >= 1) add({ key: "all", href: `/search?q=${encodeURIComponent(text.trim())}`, label: `Search for “${text.trim()}”`, group: "" });
  else for (const r of recent) add({ key: `r-${r}`, href: `/search?q=${encodeURIComponent(r)}`, label: r, group: "Recent searches" });
  for (const p of data?.people ?? []) add({ key: `p-${p.id}`, href: `/${p.username}`, label: p.name, hint: "Person", image: p.image, group: "People" });
  for (const t of data?.tracks ?? []) add({ key: `t-${t.id}`, href: t.permalink, label: t.title, hint: t.user?.name, image: t.artworkUrl, group: "Tracks" });
  for (const c of data?.albums ?? []) add({ key: `a-${c.id}`, href: c.permalink, label: c.title, hint: "Album", image: c.artworkUrl, group: "Albums" });
  for (const c of data?.playlists ?? []) add({ key: `l-${c.id}`, href: c.permalink, label: c.title, hint: "Playlist", image: c.artworkUrl, group: "Playlists" });

  const go = (option: SearchOption | undefined) => {
    const target = option ?? options[0];
    setOpen(false);
    if (option?.key.startsWith("r-") || option?.key === "all" || !option) rememberSearch(option?.key.startsWith("r-") ? option.label : text.trim());
    router.push(target?.href ?? `/search?q=${encodeURIComponent(text.trim())}`);
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    rememberSearch(text.trim());
    setOpen(false);
    router.push(`/search?q=${encodeURIComponent(text.trim())}`);
  };

  const expanded = open && options.length > 0;
  const inputProps = {
    name: "q",
    type: "search",
    role: "combobox",
    "aria-expanded": expanded,
    "aria-controls": listId,
    "aria-autocomplete": "list",
    "aria-activedescendant": expanded && options[active] ? options[active].id : undefined,
    autoComplete: "off",
    maxLength: 100,
    value: text,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setText(e.target.value);
      setOpen(true);
      setActive(0);
    },
    onFocus: () => {
      setRecent(readRecent());
      setOpen(true);
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Escape") setOpen(false);
      else if (e.key === "ArrowDown") {
        e.preventDefault();
        setOpen(true);
        setActive((a) => Math.min(options.length - 1, a + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActive((a) => Math.max(0, a - 1));
      } else if (e.key === "Enter" && open && options[active] && active > 0) {
        e.preventDefault();
        go(options[active]);
      }
    },
  } as const;

  return { formRef, listId, text, setText, open: expanded, setOpen, active, setActive, options, go, onSubmit, inputProps, loading: query.isFetching };
}
