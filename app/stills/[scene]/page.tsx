import { Suspense } from "react";
import { notFound } from "next/navigation";
import { HeroCopy } from "@/components/HeroCopy";
import { Still } from "@/components/Still";
import type { StillScene } from "@/components/StillCanvas";

const SCENES: StillScene[] = ["key", "interior", "enter", "inside", "glimpse"];
export const generateStaticParams = () => SCENES.map((scene) => ({ scene }));

async function Scene({ params }: { params: PageProps<"/stills/[scene]">["params"] }) {
  const scene = (await params).scene as StillScene;
  if (!SCENES.includes(scene)) notFound();
  return (
    <>
      <Still scene={scene} />
      {scene === "key" && <HeroCopy />}
    </>
  );
}

export default function Page({ params }: PageProps<"/stills/[scene]">) {
  return (
    <main>
      <Suspense fallback={null}>
        <Scene params={params} />
      </Suspense>
    </main>
  );
}
