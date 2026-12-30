import { HERO_INVENTED, storyRows, STORY_SAMPLE } from "@/lib/landing/story";
import { Actions } from "./cta";
import { GateStage } from "./gate-stage";

export function Hero() {
  const rows = storyRows(STORY_SAMPLE.text);
  return (
    <section aria-labelledby="hero-title" className="relative flex min-h-[calc(100svh-3.75rem)] flex-col overflow-clip">
      <div className="page-grid pt-[clamp(0.5rem,3.2svh,2.5rem)] short:flex short:items-end short:justify-between short:gap-x-8">
        <h1 id="hero-title" className="display col-span-12 text-[clamp(2.5rem,6vw,5.25rem)] short:shrink-0 short:text-[min(4.9vw,4rem)]">
          <span className="line-mask"><span>If your client didn’t write&nbsp;it, </span></span>
          <span className="line-mask"><span className="[animation-delay:90ms]">it isn’t in the&nbsp;brief.</span></span>
        </h1>
        <div className="hero-rise col-span-12 mt-5 grid grid-cols-subgrid items-center gap-y-6 [animation-delay:220ms] short:mt-0 short:block short:pb-1.5">
          <p className="col-span-12 max-w-[52ch] text-lg leading-relaxed text-pretty text-body lg:col-span-6 short:mb-3.5 short:text-base short:leading-normal">
            BriefReady turns a messy client message into a project brief for freelancers and agencies. Every line quotes the client, and every gap becomes a question they can answer through one link.
          </p>
          <Actions className="col-span-12 lg:col-span-6 lg:justify-end short:flex-nowrap short:justify-start" />
        </div>
      </div>

      <GateStage message={STORY_SAMPLE.text} rows={rows} invented={HERO_INVENTED} />
    </section>
  );
}
