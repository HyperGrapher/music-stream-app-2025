import type { Metadata } from "next";
import { Suspense } from "react";

import { DiscoverSidebar, DiscoverSidebarSkeleton } from "@/app/_components/discover-sidebar/DiscoverSidebar";
import { HomeFeed } from "@/app/_components/HomeFeed";

export const metadata: Metadata = {
  title: "Discover | Music Stream",
  description: "Hear what's new: trending tracks, new releases and fresh uploads from independent creators.",
};

/** `/discover`: the signed-in Home (PRD 10.1) with a personal sidebar. Visitors see the public modules and a sign-in prompt. */
export default function DiscoverPage() {
  return (
    <div className="min-h-screen bg-[#0d0d0d] pb-28 text-white">
      <div className="mx-auto flex max-w-[1240px] gap-8 px-5 sm:px-7">
        <div className="min-w-0 flex-1">
          <HomeFeed contained={false} />
        </div>
        <Suspense fallback={<DiscoverSidebarSkeleton />}>
          <DiscoverSidebar />
        </Suspense>
      </div>
    </div>
  );
}
