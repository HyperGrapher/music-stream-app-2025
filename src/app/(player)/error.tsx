"use client";

/**
 * ERR-01: a page that throws is caught here, inside the `(player)` layout, so the navbar and the audio keep running.
 * (The root `app/error.tsx` would replace the whole layout, player included.)
 */
export { default } from "@/app/error";
