import { splitLinks } from "@/lib/message-links";

/** Plain text whose http(s) addresses can be clicked (descriptions and bios: credits, sources, licenses). */
export function LinkedText({ text }: { text: string }) {
  return splitLinks(text).map((part, i) =>
    part.type === "text" ? part.value : (
      <a key={i} href={part.value} target="_blank" rel="noopener noreferrer nofollow ugc" className="break-words underline decoration-white/30 underline-offset-2 hover:text-orange-400">{part.value}</a>
    ),
  );
}
