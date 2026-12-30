import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/** What moves as the landing page is scrolled. Every tween starts from a hidden state it sets itself. Returns how to undo it all. */
export function choreograph(root: HTMLElement): () => void {
  const mm = gsap.matchMedia(root);
  mm.add("(prefers-reduced-motion: no-preference)", () => {
    const all = <T extends Element>(selector: string) => gsap.utils.toArray<T>(selector, root);

    gsap.fromTo("[data-progress]", { scaleX: 0 }, {
      scaleX: 1, ease: "none", scrollTrigger: { trigger: root, start: "top top", end: "bottom bottom", scrub: 0.2 },
    });

    // The scroll itself strikes out each guess and shears it loose, while the real quotes lock into the brief.
    for (const row of all<HTMLElement>("[data-diff-row]")) {
      // Where the guesses break on the glass instead, the table is not on the page.
      if (!row.offsetParent) continue;
      const marks = all<HTMLElement>(`[data-row="${row.dataset.diffRow}"]`);
      const inRow = gsap.utils.selector(row);
      const story = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: { trigger: row, start: "top 84%", end: "top 48%", scrub: 0.4 },
      });
      story
        .fromTo(inRow("[data-strike]"), { backgroundSize: "0% 1px" }, { backgroundSize: "100% 1px", duration: 0.5 }, 0)
        .fromTo(inRow("[data-guess]"), { x: 0, skewX: 0, opacity: 1 }, { x: -10, skewX: 9, opacity: 0.8, duration: 0.3, ease: "power2.in" }, 0.5);
      const locks = inRow("[data-lock]");
      if (locks.length > 0) {
        story
          .fromTo(locks, { clipPath: "inset(-20% 100% -20% 0%)" }, { clipPath: "inset(-20% 0% -20% 0%)", duration: 0.5, stagger: 0.08, ease: "power2.out" }, 0.25)
          .fromTo(inRow("[data-tick=open]"), { x: -10 }, { x: 0, duration: 0.25, ease: "power2.in" }, 0.65)
          .fromTo(inRow("[data-tick=close]"), { x: 10 }, { x: 0, duration: 0.25, ease: "power2.in" }, 0.65);
      }
      ScrollTrigger.create({
        trigger: row,
        start: "top 60%",
        end: "bottom 60%",
        onToggle: ({ isActive }) => marks.forEach((mark) => mark.classList.toggle("evidence-active", isActive)),
      });
    }

    // The screenshot lies back like a page on a desk, and stands up as the reader gets to it.
    gsap.fromTo("[data-tilt-face]", { rotateX: 26, scale: 0.93 }, {
      rotateX: 0, scale: 1, ease: "none", scrollTrigger: { trigger: "[data-tilt]", start: "top bottom", end: "top 34%", scrub: 0.4 },
    });

    for (const title of all("[data-rise]")) {
      gsap.from(title, {
        clipPath: "inset(0% 0% 100% 0%)", y: 28, duration: 0.9, ease: "expo.out", clearProps: "clipPath,transform",
        scrollTrigger: { trigger: title, start: "top 90%", once: true },
      });
    }
    for (const ruler of all("[data-ruler]")) {
      gsap.from(ruler, {
        clipPath: "inset(-20% 100% -20% 0%)", duration: 1.1, ease: "power3.out",
        scrollTrigger: { trigger: ruler, start: "top 88%", once: true },
      });
    }
    gsap.from("[data-offset-map] path", {
      scaleY: 0, transformOrigin: "50% 0%", duration: 0.7, stagger: 0.14, ease: "expo.out",
      scrollTrigger: { trigger: "[data-offset-map]", start: "top 80%", once: true },
    });
    // The fifteen tries stand up one after another, in the order they are counted.
    gsap.from("[data-try]", {
      rotateX: -88, opacity: 0, transformOrigin: "50% 100%", duration: 0.7, stagger: 0.06, ease: "back.out(1.3)", clearProps: "transform,opacity",
      // The panes lie flat until they stand up, so their list says where they are.
      scrollTrigger: { trigger: "[data-tries]", start: "top 88%", once: true },
    });
    return () => all("mark.evidence-active").forEach((mark) => mark.classList.remove("evidence-active"));
  });
  // Text reflows when the web fonts arrive, which moves every trigger.
  void document.fonts.ready.then(() => ScrollTrigger.refresh());
  return () => mm.revert();
}
