import Link from "next/link";
import { Brand } from "@/components/brand";
import { HERO_INVENTED, storyRows, STORY_SAMPLE } from "@/lib/landing/story";
import { Actions } from "./cta";
import { GateStage } from "./gate-stage";
import { StageFallback } from "./stage-fallback";

export function Hero() {
  const rows = storyRows(STORY_SAMPLE.text);
  return (
    <header className="relative flex min-h-svh flex-col overflow-clip">
      <div className="page-grid items-center py-3">
        <div className="col-span-6"><Brand /></div>
        <nav aria-label="Main" className="col-span-6 flex justify-end">
          <Link href="/workspace" className="rounded-sm py-2 font-medium text-body underline-offset-4 hover:text-foreground hover:underline">
            Workspace
          </Link>
        </nav>
      </div>

      <div className="page-grid pt-[clamp(1.5rem,5svh,3.5rem)]">
        <p className="hero-rise col-span-12 text-xs font-medium tracking-[0.08em] text-body uppercase max-sm:tracking-normal">
          For freelancers, agencies &amp; product builders
        </p>
        <h1 className="hero-rise display col-span-12 mt-4 text-[clamp(2.5rem,6.4vw,5.75rem)] [animation-delay:60ms]">
          If your client didn’t write&nbsp;it, <br className="max-lg:hidden" />
          it isn’t in the&nbsp;brief.
        </h1>
        <div className="hero-rise col-span-12 mt-6 grid grid-cols-subgrid items-center gap-y-6 [animation-delay:120ms]">
          <p className="col-span-12 max-w-[46ch] text-lg leading-relaxed text-body lg:col-span-6">
            Paste a messy client message. Get a brief backed by their exact words, and a question for every gap.
          </p>
          <Actions className="col-span-12 lg:col-span-6 lg:justify-end" />
        </div>
      </div>

      <GateStage message={STORY_SAMPLE.text} rows={rows} invented={HERO_INVENTED}>
        <StageFallback message={STORY_SAMPLE.text} rows={rows} />
      </GateStage>
    </header>
  );
}
