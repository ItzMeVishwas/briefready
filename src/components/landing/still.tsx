import Image from "next/image";
import { cn } from "@/lib/utils";

/** What the scene looks like at the end of the opening, and once every part is clear. */
const SIZES = { brief: { width: 1240, height: 1101 }, block: { width: 1240, height: 1059 } };

/** The glass as a picture, where no 3D scene runs. It was drawn by the scene itself, once for each theme. */
export function Still({ of, className }: { of: keyof typeof SIZES; className?: string }) {
  return (["dark", "light"] as const).map((theme) => (
    <Image
      key={theme}
      src={`/story/${of}-${theme}.webp`}
      alt=""
      {...SIZES[of]}
      loading="lazy"
      sizes="(width < 64rem) 92vw, 52vw"
      className={cn("fade-out object-contain", theme === "light" ? "dark:hidden" : "light:hidden", className)}
    />
  ));
}
