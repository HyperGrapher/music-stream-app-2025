import type { PlayerTrack } from "@/types/player-track";

/** One row of the landing chart: the 7-day chart when daily stats exist, else the most played tracks. */
export interface ChartEntry {
  rank: number;
  /** Plays in the chart window (7 days), or all-time plays in the fallback. */
  plays: number;
  /** Places gained since yesterday; null = new in the chart; undefined = not tracked (fallback list). */
  change?: number | null;
  track: PlayerTrack & { user?: { name: string; username?: string; image?: string | null } };
}
