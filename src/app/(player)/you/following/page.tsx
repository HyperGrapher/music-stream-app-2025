import { requireUser } from "../requireUser";
import { api } from "@/trpc/server";

import { UserList } from "../../[username]/UserList";
import { Eyebrow } from "@/components/brand/Eyebrow";

export default async function Page() {
  const user = await requireUser("/you/following");
  const initial = await api.profiles.follows({ username: user.username, direction: "following" });
  return (<><div className="mb-4"><Eyebrow className="mb-2">Your library</Eyebrow><h1 className="display text-display-sm text-paper">Following</h1></div><UserList username={user.username} direction="following" initial={initial} /></>);
}
