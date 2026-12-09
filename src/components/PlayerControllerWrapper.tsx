"use client";

import { PlayerController } from "@/store/player";
import { useUser } from "@/hooks/useUser";

export function PlayerControllerWrapper() {
  const { user } = useUser();
  return <PlayerController userId={user?.id} />;
}
