"use client";

import { QrCode } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { QR_LIMIT, qrOf, type QrCode as Code } from "@/lib/share/qr";
import { Overlay } from "./overlay";

/** Hands the answer page to a phone. The code is drawn in the browser, so the link goes nowhere else. */
export function QrButton({ link }: { link: string }) {
  const [open, setOpen] = useState(false);
  if (link.length > QR_LIMIT) return null;
  return (
    <>
      <Button variant="outline" data-qr onClick={() => setOpen(true)} className="-my-1 h-8 shrink-0 px-2.5 max-lg:h-11"><QrCode aria-hidden />QR Code</Button>
      <Overlay
        open={open}
        onClose={() => setOpen(false)}
        placement="small"
        title="Answer on a phone"
        description="Point a phone’s camera at the code. It opens the page your client gets."
      >
        <Drawn link={link} />
      </Overlay>
    </>
  );
}

function Drawn({ link }: { link: string }) {
  const [code, setCode] = useState<Code | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    qrOf(link).then((next) => current && setCode(next), () => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [link]);
  const here = /^(localhost|127\.|\[::1\])/.test(location.hostname);
  return (
    <>
      {/* Dark on white in both themes, because that is what every camera can read. */}
      <div className="aspect-square w-full overflow-clip rounded-xl bg-white">
        {code && (
          <svg role="img" aria-label="QR code of the answer link" viewBox={`0 0 ${code.size} ${code.size}`} shapeRendering="crispEdges" className="size-full animate-in duration-300 fade-in-0">
            <path d={code.path} fill="#080D1A" />
          </svg>
        )}
      </div>
      <p role="status" className="mt-4 leading-relaxed text-body">
        {failed ? "The code could not be drawn. Copy the questions instead: the link is in them."
          : here ? "This copy of BriefReady runs on your own computer, so a phone cannot open the page. On the live site it can."
          : "The questions are inside the code itself. Nothing is stored on a server."}
      </p>
    </>
  );
}
