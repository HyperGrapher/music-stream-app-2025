"use client";

import dynamic from "next/dynamic";

/** Dialogs and the Next up panel are rarely opened: load them after the page is interactive instead of in its first bundle. */
const GlobalDialogs = dynamic(() => import("./GlobalDialogs").then((m) => m.GlobalDialogs), { ssr: false });

// ARCH-04: the full-screen posts viewer (date-fns, its own player) and the auth dialog are also rarely opened.
const PostsViewer = dynamic(() => import("@/components/posts/PostsViewer").then((m) => m.PostsViewer), { ssr: false });
const AuthDialog = dynamic(() => import("@/components/auth/AuthDialog").then((m) => m.AuthDialog), { ssr: false });

export function LazyDialogs() {
  return (
    <>
      <GlobalDialogs />
      <AuthDialog />
      <PostsViewer />
    </>
  );
}
