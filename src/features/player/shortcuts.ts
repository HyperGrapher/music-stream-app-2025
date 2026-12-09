"use client";

import { useEffect } from "react";

import { usePlayerStore } from "@/store/player";

/** True while the user is typing: shortcuts stay out of the way (PL-P7). */
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable="true"], [role="textbox"]') !== null;
/** A11Y-02: keys inside tabs, radio groups, menus, grids and dialogs belong to that widget, not to the player. */
const inWidget = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.closest('[role="tablist"],[role="radiogroup"],[role="menu"],[role="listbox"],[role="grid"],[role="dialog"],[role="alertdialog"]') !== null;
const isSlider = (target: EventTarget | null) => target instanceof HTMLElement && target.closest('input[type="range"], [role="slider"]') !== null;

export const SHORTCUTS: { keys: string; action: string }[] = [
  { keys: "Space", action: "Play / pause" },
  { keys: "Shift + →  /  Shift + ←", action: "Next / previous track" },
  { keys: "→  /  ←", action: "Seek forward / back 5 s" },
  { keys: "Shift + ↑  /  Shift + ↓", action: "Volume up / down" },
  { keys: "M", action: "Mute" },
  { keys: "S", action: "Shuffle" },
  { keys: "Q", action: "Show / hide Next up" },
  { keys: "?", action: "This list of shortcuts" },
];

// Keyboard shortcuts (PL-P7). `onLike` / `onHelp` are provided by the player bar (they need the like mutation / a dialog).
export function useKeyboardControls(handlers: { onLike?: () => void; onHelp?: () => void } = {}) {
  const { onLike, onHelp } = handlers;
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || inWidget(e.target) || isTyping(e.target) || e.altKey || e.ctrlKey || e.metaKey) return;
      const s = usePlayerStore.getState();
      const onControl = e.target instanceof HTMLElement && e.target.closest('button, a[href], [role="button"]') !== null;
      switch (e.key) {
        case " ":
          if (onControl) return; // Space activates a focused button
          e.preventDefault();
          s.togglePlay();
          break;
        case "ArrowRight":
          if (isSlider(e.target)) return;
          e.preventDefault();
          if (e.shiftKey) s.nextTrack();
          else s.seek(s.currentTime + 5);
          break;
        case "ArrowLeft":
          if (isSlider(e.target)) return;
          e.preventDefault();
          if (e.shiftKey) s.previousTrack();
          else s.seek(Math.max(0, s.currentTime - 5));
          break;
        case "ArrowUp":
          if (!e.shiftKey) return;
          e.preventDefault();
          s.setVolume(s.volume + 0.1);
          break;
        case "ArrowDown":
          if (!e.shiftKey) return;
          e.preventDefault();
          s.setVolume(s.volume - 0.1);
          break;
        case "m":
        case "M":
          s.toggleMute();
          break;
        case "s":
        case "S":
          s.toggleShuffle();
          break;
        case "q":
        case "Q":
          s.setNextUpOpen(!s.nextUpOpen);
          break;
        case "l":
        case "L":
          onLike?.();
          break;
        case "?":
          onHelp?.();
          break;
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onLike, onHelp]);
}
