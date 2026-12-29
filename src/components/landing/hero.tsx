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

      <div className="page-grid pt-[clamp(1.25rem,3.5svh,2.5rem)]">
        <h1 className="hero-rise display col-span-12 text-[clamp(2.5rem,6vw,5.25rem)]">
          If your client didn’t write&nbsp;it, <br className="max-lg:hidden" />
          it isn’t in the&nbsp;brief.
        </h1>
        <div className="hero-rise col-span-12 mt-5 grid grid-cols-subgrid items-center gap-y-6 [animation-delay:80ms]">
          <p className="col-span-12 max-w-[52ch] text-lg leading-relaxed text-body lg:col-span-6">
            For freelancers and agencies. Paste a messy client message, and get a brief backed by their exact words and a question for every gap.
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
