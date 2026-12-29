import { Hero } from "@/components/landing/hero";
import { Closing } from "@/components/landing/closing";
import { ScrollStory } from "@/components/landing/scroll-story";
import { SplitDiff } from "@/components/landing/split-diff";
import { Stages } from "@/components/landing/stages";
import { PageGate } from "@/components/page-gate";

export default function LandingPage() {
  return (
    <PageGate>
      <ScrollStory>
        <Hero />
        <main id="content">
          <SplitDiff />
          <Stages />
          <Closing />
        </main>
      </ScrollStory>
    </PageGate>
  );
}
