/**
 * The one look for list-item actions (Like, Repost, Share, Copy link, menu): a 32 px bordered button.
 * Used by single tracks and playlists/albums so both rows match.
 */
const base = "inline-flex h-8 shrink-0 items-center justify-center rounded-md border border-zinc-700 bg-zinc-900 text-xs font-semibold text-zinc-300 transition hover:border-zinc-500 hover:text-white [&_svg]:shrink-0";

/** With a count or label: Like, Repost. */
export const actionButton = `${base} min-w-8 gap-1.5 px-3`;
/** Icon only: Share, Copy link, Add to Next up, menu. */
export const iconActionButton = `${base} w-8`;
