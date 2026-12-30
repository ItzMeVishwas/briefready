import { Check } from "@/components/landing/check";
import { Footer, Limits } from "@/components/landing/closing";
import { Hero } from "@/components/landing/hero";
import { LandingGuide } from "@/components/landing/landing-guide";
import { ScrollStory } from "@/components/landing/scroll-story";
import { SiteNav } from "@/components/landing/site-nav";
import { Start } from "@/components/landing/start";
import { Tour } from "@/components/landing/tour";
import { PageGate } from "@/components/page-gate";
import { answerStory } from "@/lib/landing/answer-story";

export default function LandingPage() {
  return (
    <PageGate>
      <ScrollStory>
        <SiteNav />
        <LandingGuide />
        <main id="content">
          <Hero />
          <Tour />
          <Check />
          <Limits />
          <Start beats={answerStory()} />
        </main>
        <Footer />
      </ScrollStory>
    </PageGate>
  );
}
