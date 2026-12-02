"use client";

/*
 * Spotlight (Aceternity UI, Manu Arora): a blurred beam that sweeps into a hero once and stays.
 * Listed on 21st.dev as @manuarora700/spotlight (https://21st.dev/@manuarora700/components/spotlight);
 * source taken from the author's own registry: Aceternity UI (ui.aceternity.com); licence MIT.
 *
 * Changes for Arbor Ledger:
 *  - colour: the default fill was "white", invisible on paper. It is var(--accent) now (set through `style`, so the
 *    variable resolves and follows the theme). Pass `fill="var(--ink)"` for a neutral light on the console.
 *  - the `animate-spotlight` utility came from a Tailwind v3 config block; it is `animate-reg-spotlight` in
 *    src/styles/vendor-registry.css.
 *  - the SVG filter id was the literal "filter", which collides when two spotlights are on a page; it is derived
 *    from useId (hence "use client").
 *  - aria-hidden: decoration only.
 *  - prefers-reduced-motion: the global rule ends the sweep at once; the beam rests in its final place.
 */
import React, { useId } from "react";
import { cn } from "@/lib/utils";

type SpotlightProps = {
  className?: string;
  fill?: string;
};

export const Spotlight = ({ className, fill }: SpotlightProps) => {
  const filterId = `reg-spotlight-${useId().replace(/:/g, "")}`;
  return (
    <svg
      aria-hidden="true"
      className={cn(
        "animate-reg-spotlight pointer-events-none absolute z-[1]  h-[169%] w-[138%] lg:w-[84%] opacity-0",
        className
      )}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 3787 2842"
      fill="none"
    >
      <g filter={`url(#${filterId})`}>
        <ellipse
          cx="1924.71"
          cy="273.501"
          rx="1924.71"
          ry="273.501"
          transform="matrix(-0.822377 -0.568943 -0.568943 0.822377 3631.88 2291.09)"
          style={{ fill: fill || "var(--accent)" }}
          fillOpacity="0.21"
        ></ellipse>
      </g>
      <defs>
        <filter
          id={filterId}
          x="0.860352"
          y="0.838989"
          width="3785.16"
          height="2840.26"
          filterUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          <feFlood floodOpacity="0" result="BackgroundImageFix"></feFlood>
          <feBlend
            mode="normal"
            in="SourceGraphic"
            in2="BackgroundImageFix"
            result="shape"
          ></feBlend>
          <feGaussianBlur
            stdDeviation="151"
            result="effect1_foregroundBlur_1065_8"
          ></feGaussianBlur>
        </filter>
      </defs>
    </svg>
  );
};
