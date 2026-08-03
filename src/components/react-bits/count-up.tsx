"use client";

/**
 * Adapted from React Bits CountUp (TypeScript/Tailwind source).
 * Source: https://github.com/DavidHDev/react-bits/blob/d26ed7a476148f1253cca3f5bc9f679fda53e1f5/src/ts-tailwind/TextAnimations/CountUp/CountUp.tsx
 * License: MIT + Commons Clause License Condition v1.0; see THIRD_PARTY_NOTICES.md.
 * Modifications: render the final value during SSR, add an accessible static label,
 * honor reduced motion with a hydration-safe media query, constrain the API to
 * integer metrics, settle changed values safely, and run only once.
 */

import { useInView, useMotionValue, useSpring } from "motion/react";
import { useEffect, useRef } from "react";
import { usePrefersReducedMotion } from "./use-prefers-reduced-motion";

type CountUpProps = {
  to: number;
  label: string;
  duration?: number;
  className?: string;
};

export default function CountUp({ to, label, duration = 0.65, className }: CountUpProps) {
  const visualRef = useRef<HTMLSpanElement>(null);
  const hasAnimated = useRef(false);
  const motionValue = useMotionValue(to);
  const springValue = useSpring(motionValue, {
    damping: 20 + 40 / duration,
    stiffness: 100 / duration,
  });
  const isInView = useInView(visualRef, { once: true, margin: "0px" });
  const shouldReduceMotion = usePrefersReducedMotion();
  const finalValue = Math.round(to).toLocaleString("zh-CN");

  useEffect(() => {
    if (visualRef.current) visualRef.current.textContent = finalValue;

    if (shouldReduceMotion) hasAnimated.current = true;
    if (!isInView || hasAnimated.current) {
      // Stop both sides of the spring relationship. Jumping only the source can
      // still allow an in-flight spring notification to restore a stale value.
      motionValue.jump(to);
      springValue.jump(to);
      return;
    }

    hasAnimated.current = true;
    motionValue.jump(0);
    springValue.jump(0);
    const frame = requestAnimationFrame(() => motionValue.set(to));
    return () => cancelAnimationFrame(frame);
  }, [finalValue, isInView, motionValue, shouldReduceMotion, springValue, to]);

  useEffect(() => {
    if (shouldReduceMotion) return;
    return springValue.on("change", (latest) => {
      if (visualRef.current) {
        visualRef.current.textContent = Math.round(latest).toLocaleString("zh-CN");
      }
    });
  }, [shouldReduceMotion, springValue]);

  return (
    <span className={className}>
      <span className="visually-hidden">{label}：{finalValue}</span>
      <span ref={visualRef} aria-hidden="true">{finalValue}</span>
    </span>
  );
}
