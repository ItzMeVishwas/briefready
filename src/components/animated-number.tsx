"use client";

import { motion, useReducedMotion, useSpring, useTransform } from "motion/react";
import { useEffect } from "react";

/** Counts to its value. Screen readers get the final number only. */
export function AnimatedNumber({ value }: { value: number }) {
  const calm = useReducedMotion();
  const spring = useSpring(value, { stiffness: 220, damping: 28 });
  const shown = useTransform(spring, (n) => Math.round(n).toString());

  useEffect(() => {
    if (calm) spring.jump(value);
    else spring.set(value);
  }, [value, calm, spring]);

  return (
    <>
      <motion.span aria-hidden className="tabular-nums">{shown}</motion.span>
      <span className="sr-only">{value}</span>
    </>
  );
}
