import { LibraryCollections } from "../LibraryCollections";
import { Eyebrow } from "@/components/brand/Eyebrow";

export default function Page() {
  return (<><div className="mb-4"><Eyebrow className="mb-2">Your library</Eyebrow><h1 className="display text-display-sm text-paper">Playlists</h1></div><LibraryCollections kind="playlists" /></>);
}
