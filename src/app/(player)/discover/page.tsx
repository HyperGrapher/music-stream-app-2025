import type { Metadata } from "next";

import { HomeFeed } from "@/app/_components/HomeFeed";

export const metadata: Metadata = {
  title: "Discover | Music Stream",
  description: "Hear what's new: trending tracks, new releases and fresh uploads from independent creators.",
};

/** `/discover`: the signed-in Home (PRD 10.1). Visitors can open it too, without the personal rows. */
export default function DiscoverPage() {
  return (
    <div className="min-h-screen bg-[#0d0d0d] pb-28 text-white">
      <HomeFeed />
    </div>
  );
}
