import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col justify-center px-6 py-16">
      <Brand />
      <h1 className="mt-8 text-[clamp(2rem,1.4rem+2.4vw,3.25rem)] leading-tight font-semibold tracking-tight text-balance">
        To be confirmed: whether this page ever existed
      </h1>
      <p className="mt-4 text-lg leading-relaxed text-body">There is nothing at this address. The workspace and the home page are both still there.</p>
      <div className="mt-7 flex flex-wrap gap-2">
        <Button asChild className="h-11 px-4"><Link href="/workspace">Open Workspace</Link></Button>
        <Button asChild variant="outline" className="h-11 px-4"><Link href="/">Go to the Home Page</Link></Button>
      </div>
    </main>
  );
}
