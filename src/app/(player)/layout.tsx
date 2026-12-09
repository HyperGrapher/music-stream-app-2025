import { AuthDialog } from "@/components/auth/AuthDialog";
import { OnboardingGuard, VerifyEmailBanner } from "@/components/auth/AppShellGuards";
import { PlaybackControls } from "../_components/GlobalPlaybackControls";
import { PlayerControllerWrapper } from "@/components/PlayerControllerWrapper";
import { ServerNavbar } from "../_components/ServerNavbar";
import { LazyDialogs } from "@/components/player/LazyDialogs";
import { PostsViewer } from "@/components/posts/PostsViewer";
import { MobileTabBar } from "@/components/player/MobileTabBar";

export default function Layout({
    children,
}: Readonly<{ children: React.ReactNode }>) {
    return (
        <>
            <ServerNavbar />
            <VerifyEmailBanner />
            <OnboardingGuard />
            <AuthDialog />
            <main className="bg-zinc-950 min-h-[calc(100vh-190px)] relative pb-32 sm:pb-[69px]">
                {children}
            </main>
            <PlaybackControls />
            <LazyDialogs />
            <PostsViewer />
            <MobileTabBar />
            <PlayerControllerWrapper />
        </>
    )
}


