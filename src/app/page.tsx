import { Hero } from "@/components/landing/hero";
import { Closing } from "@/components/landing/closing";
import { ScrollStory } from "@/components/landing/scroll-story";
import { SplitDiff } from "@/components/landing/split-diff";
import { Stages } from "@/components/landing/stages";

export default function LandingPage() {
  return (
    <ScrollStory>
      <Hero />
      <main id="content">
        <SplitDiff />
        <Stages />
        <Closing />
      </main>
    </ScrollStory>
  );
}
