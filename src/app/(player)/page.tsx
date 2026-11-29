import Link from "next/link";
import { redirect } from "next/navigation";

import { HomeFeed } from "@/app/_components/HomeFeed";
import { getSessionUser } from "@/server/session-user";

/** `/`: the landing page for visitors. Signed-in users go straight to their Home at `/discover`. */
export default async function LandingPage() {
  if (await getSessionUser()) redirect("/discover");
  return (
    <div className="min-h-screen bg-[#0d0d0d] pb-28 text-white">
      <section className="bg-[radial-gradient(circle_at_72%_36%,#7c2d12_0%,#292524_32%,#09090b_74%)]">
        <div className="mx-auto max-w-[1240px] px-5 py-14 sm:px-7 sm:py-20">
          <h1 className="max-w-2xl text-3xl leading-tight font-bold sm:text-5xl">Hear what&apos;s new from independent creators</h1>
          <p className="mt-4 max-w-xl text-base text-zinc-300 sm:text-lg">Stream tracks with live waveforms, or upload your own and share a link in seconds.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/signup" className="rounded-full bg-orange-700 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-600">Sign up free</Link>
            <Link href="/signin" className="rounded-full border border-zinc-600 px-6 py-2.5 text-sm font-semibold text-zinc-100 transition hover:border-zinc-400">Sign in</Link>
            <Link href="/discover" className="rounded-full px-6 py-2.5 text-sm font-semibold text-zinc-300 hover:text-white">Start listening</Link>
          </div>
        </div>
      </section>
      <HomeFeed heading={false} />
    </div>
  );
}
