import { Hero } from "@/components/landing/hero";
import { ClientFills } from "@/components/landing/client-fills";
import { Check } from "@/components/landing/check";
import { Footer, Limits, Start } from "@/components/landing/closing";
import { ScrollStory } from "@/components/landing/scroll-story";
import { SplitDiff } from "@/components/landing/split-diff";
import { SiteNav } from "@/components/landing/site-nav";
import { Tour } from "@/components/landing/tour";
import { PageGate } from "@/components/page-gate";
import { answerStory } from "@/lib/landing/answer-story";

export default function LandingPage() {
  return (
    <PageGate>
      <ScrollStory>
        <SiteNav />
        <main id="content">
          <Hero />
          <SplitDiff />
          <ClientFills beats={answerStory()} />
          <Tour />
          <Check />
          <Limits />
          <Start />
        </main>
        <Footer />
      </ScrollStory>
    </PageGate>
  );
}
