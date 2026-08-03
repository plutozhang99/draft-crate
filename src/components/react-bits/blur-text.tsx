"use client";

/**
 * Adapted from React Bits BlurText (TypeScript/Tailwind source).
 * Source: https://github.com/DavidHDev/react-bits/blob/d26ed7a476148f1253cca3f5bc9f679fda53e1f5/src/ts-tailwind/TextAnimations/BlurText/BlurText.tsx
 * License: MIT + Commons Clause License Condition v1.0; see THIRD_PARTY_NOTICES.md.
 * Modifications: preserve a semantic heading and static SSR text, expose explicit
 * word segments for unspaced scripts, use restrained defaults, and honor reduced
 * motion with a hydration-safe media query subscription.
 */

import { motion, useInView } from "motion/react";
import { useMemo, useRef, useSyncExternalStore } from "react";
import { usePrefersReducedMotion } from "./use-prefers-reduced-motion";

type BlurTextProps = {
  text: string;
  words?: string[];
  className?: string;
  delay?: number;
  duration?: number;
};

export default function BlurText({
  text,
  words,
  className,
  delay = 80,
  duration = 0.3,
}: BlurTextProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const isInView = useInView(headingRef, { once: true, amount: 0.1 });
  const shouldReduceMotion = usePrefersReducedMotion();
  const mounted = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
  const segments = useMemo(() => words ?? text.split(/\s+/), [text, words]);
  const insertSpaces = !words && /\s/.test(text);
  const animate = mounted && !shouldReduceMotion;

  return (
    <h2 ref={headingRef} className={className} aria-label={text}>
      {!animate ? text : segments.map((segment, index) => (
        <motion.span
          aria-hidden="true"
          key={`${segment}-${index}`}
          initial={{ filter: "blur(5px)", opacity: 0, y: 5 }}
          animate={isInView
            ? { filter: "blur(0px)", opacity: 1, y: 0 }
            : { filter: "blur(5px)", opacity: 0, y: 5 }}
          transition={{ duration, delay: (index * delay) / 1000, ease: "easeOut" }}
          style={{ display: "inline-block" }}
        >
          {segment}{insertSpaces && index < segments.length - 1 ? "\u00a0" : null}
        </motion.span>
      ))}
    </h2>
  );
}
