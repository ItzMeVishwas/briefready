import { answerStory } from "@/lib/landing/answer-story";
import { HERO_INVENTED, storyRows, STORY_SAMPLE } from "@/lib/landing/story";
import { Actions } from "./cta";
import { Story } from "./story";

/** The opening of the page, and the client's answers that follow it in the same scene. */
export function Hero() {
  return (
    <Story message={STORY_SAMPLE.text} rows={storyRows(STORY_SAMPLE.text)} invented={HERO_INVENTED} beats={answerStory()}>
      <h1 id="hero-title" className="display text-[clamp(2.5rem,11vw,4.25rem)] lg:text-[clamp(2.75rem,min(4.5vw,8.2svh),4.75rem)]">
        <span className="line-mask"><span>If your client didn’t write&nbsp;it, </span></span>
        <span className="line-mask"><span className="[animation-delay:90ms]">it isn’t in the&nbsp;brief.</span></span>
      </h1>
      <div className="hero-rise mt-5 [animation-delay:220ms] short:mt-4">
        <p className="max-w-[50ch] text-lg leading-relaxed text-pretty text-body short:text-base short:leading-normal">
          BriefReady turns a messy client message into a project brief for freelancers and agencies. Every line quotes the client or is marked as yours, and every gap becomes a question they can answer through one link.
        </p>
        <div data-guide="actions" className="mt-6 w-fit max-sm:w-auto short:mt-4"><Actions /></div>
      </div>
    </Story>
  );
}
