import { redirect } from "next/navigation";
import { Suspense } from "react";

import { DiscoverSidebar, DiscoverSidebarSkeleton } from "@/app/_components/discover-sidebar/DiscoverSidebar";

import { WhoToFollow } from "@/app/_components/WhoToFollow";
import { getSessionUser } from "@/server/session-user";

import { FeedPage } from "./FeedPage";

export const metadata = { title: "Feed | Music Stream", robots: { index: false } };

export default async function Page() {
  if (!(await getSessionUser())) redirect("/signin?next=/feed");
  return (
    <div className="min-h-screen bg-[#0d0d0d] pb-28 text-white">
      <div className="mx-auto flex max-w-[1240px] gap-8 px-5 sm:px-7">
        <div className="min-w-0 flex-1"><FeedPage empty={<WhoToFollow />} /></div>
        <Suspense fallback={<DiscoverSidebarSkeleton />}><DiscoverSidebar /></Suspense>
      </div>
    </div>
  );
}
