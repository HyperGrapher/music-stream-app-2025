import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getSessionUser } from "@/server/session-user";
import { api } from "@/trpc/server";

import { FinalCta } from "./_landing/FinalCta";
import { Hero } from "./_landing/Hero";
import { HowItWorks } from "./_landing/HowItWorks";
import { TrendingRack } from "./_landing/TrendingRack";
import { TrendingTicker } from "./_landing/TrendingTicker";
import type { ChartEntry } from "./_landing/types";
import { UploadSection } from "./_landing/UploadSection";

export const metadata: Metadata = {
  title: "Music Stream · Hear it first",
  description: "Stream new tracks, mixes and podcasts from independent artists the moment they drop, or upload your own.",
};

/** The 7-day chart (top 10); before any daily stats exist, the most played tracks (same rule as HomeFeed). */
async function trendingEntries(): Promise<ChartEntry[]> {
  const chart = await api.charts.top({ limit: 10 }).catch(() => []);
  if (chart.length > 0) return chart.map((c) => ({ rank: c.rank, plays: c.plays, change: c.change, track: c.track }));
  const popular = await api.discover.tracks({ sort: "popular", limit: 10 }).catch(() => []);
  return popular.filter((t) => (t.playCount ?? 0) > 0).map((track, i) => ({ rank: i + 1, plays: track.playCount ?? 0, track }));
}

/**
 * `/`: the landing page for visitors (docs/styling-prd.md section 4), on the Ember identity.
 * Signed-in users go straight to their Home at `/discover`, as before.
 */
export default async function LandingPage() {
  if (await getSessionUser()) redirect("/discover");
  const [entries, genreCounts] = await Promise.all([trendingEntries(), api.discover.genres().catch(() => [])]);
  const genres = genreCounts.slice(0, 5).map((g) => g.genre);

  return (
    <div className="ember font-sans">
      <Hero genres={genres} />
      <TrendingTicker entries={entries} />
      <TrendingRack entries={entries} />
      <HowItWorks />
      <UploadSection />
      <FinalCta genres={genres} />
    </div>
  );
}
