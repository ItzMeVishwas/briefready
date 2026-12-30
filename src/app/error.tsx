"use client";

import { useEffect } from "react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";

/** Shown when a page breaks while it is being drawn. The session is in this browser's storage, so it is still there. */
export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col justify-center px-6 py-16">
      <Brand />
      <h1 className="mt-8 text-[clamp(2rem,1.4rem+2.4vw,3.25rem)] leading-tight font-semibold tracking-tight text-balance">This page stopped working</h1>
      <p className="mt-4 text-lg leading-relaxed text-body">
        Your message and your changes are saved in this browser. Try again, and if the page breaks a second time, load it afresh.
      </p>
      <div className="mt-7 flex flex-wrap gap-2">
        <Button onClick={() => retry()} className="h-11 px-4">Try Again</Button>
        <Button variant="outline" onClick={() => location.reload()} className="h-11 px-4">Load the Page Afresh</Button>
      </div>
    </main>
  );
}
