"use client";

/** Last resort when the root layout itself fails: it must bring its own `<html>` and `<body>`. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ background: "#09090b", color: "#fff", fontFamily: "system-ui, sans-serif", margin: 0 }}>
        <main role="alert" style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, padding: 24, textAlign: "center" }}>
          <h1 style={{ margin: 0 }}>Something went wrong</h1>
          <p style={{ maxWidth: 420, color: "#a1a1aa", margin: 0 }}>The page failed to load. Try again, and if it keeps happening come back in a few minutes.{error.digest ? ` (Reference ${error.digest})` : ""}</p>
          <button type="button" onClick={reset} style={{ borderRadius: 999, background: "#c2410c", color: "#fff", border: 0, padding: "8px 20px", fontWeight: 600, cursor: "pointer" }}>Try again</button>
        </main>
      </body>
    </html>
  );
}
