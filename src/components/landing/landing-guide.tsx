"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";
import { GuideButton, GuideOffer } from "@/components/guide-offer";
import { arriveAt, startGuide, useGuide } from "@/lib/client/guide";
import { useCalm } from "@/lib/client/media";
import { LANDING_GUIDE } from "@/lib/guide/steps";

const GuideLayer = dynamic(() => import("@/components/guide-layer").then((m) => m.GuideLayer), { ssr: false });

/** Everything the guide talks about here is at the top of the page. */
const start = () => {
  window.scrollTo({ top: 0, behavior: "instant" });
  startGuide("landing");
};

export function LandingGuide() {
  const guide = useGuide();
  const calm = useCalm();
  useEffect(() => arriveAt("landing", 0), []);
  return (
    <>
      <GuideOffer slim onStart={start} className="lg:top-1.5 lg:left-[calc(max(3rem,(100vw-78rem)/2)+9rem)] lg:z-41 lg:border-transparent lg:bg-transparent lg:shadow-none" />
      {guide?.page === "landing" && (
        <GuideLayer
          steps={LANDING_GUIDE}
          guide={guide}
          calm={calm !== false}
          onNext={() => {
            // The same link a visitor would press, so the way into the workspace is the same too.
            document.querySelector<HTMLElement>('[data-guide="actions"] a')?.click();
            return true;
          }}
          onEnd={() => document.querySelector<HTMLElement>("[data-guide-start]")?.focus({ preventScroll: true })}
        />
      )}
    </>
  );
}

export const LandingGuideButton = ({ className }: { className?: string }) => <GuideButton onStart={start} className={className} />;
