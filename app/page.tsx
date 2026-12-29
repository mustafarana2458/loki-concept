import Link from "next/link";

/** Phase 1 checkpoint index. Replaced by the real page once the stills are approved. */
export default function Home() {
  return (
    <main className="grid min-h-svh place-content-center gap-4 p-8 text-center">
      <h1 className="text-xl">Phase 1 checkpoint</h1>
      {["key", "enter", "inside", "glimpse", "interior"].map((s) => (
        <Link key={s} className="underline" href={`/stills/${s}`}>{s}</Link>
      ))}
    </main>
  );
}
