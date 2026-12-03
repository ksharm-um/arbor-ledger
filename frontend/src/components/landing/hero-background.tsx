"use client";

/**
 * The one WebGL background on the page: React Bits Topography (contour lines, read as tree rings and ledger rules),
 * at low intensity, over a plain canvas fill and behind two masks so it fades out before the product preview and
 * stays clear of the headline. Loaded on the client only; without WebGL2 the component shows its own quiet CSS
 * fallback, and with reduced motion it draws one still frame.
 */
import dynamic from "next/dynamic";

const Topography = dynamic(() => import("@/components/vendor/reactbits/Topography"), { ssr: false });

export function HeroBackground() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[34rem] bg-canvas max-sm:opacity-45 sm:h-[44rem]">
      <div className="absolute inset-0 [mask-image:linear-gradient(to_bottom,black_30%,transparent_92%)]">
        {/* clear behind the copy on the left, full strength only past the headline on wide screens */}
        <div className="absolute inset-0 [mask-image:linear-gradient(to_right,transparent_22%,black_78%)] max-sm:[mask-image:linear-gradient(to_right,transparent,black_90%)]">
          <Topography
            lightMode
            color="#276b4a"
            lineCount={24}
            tilt={36}
            speed={0.08}
            morph={0.12}
            glow={0}
            depthOfField={0.25}
            fog={0.45}
            brightness={1.25}
            opacity={0.8}
            mouseStrength={0.4}
            clickEffect="none"
            dpr={1.5}
          />
        </div>
      </div>
    </div>
  );
}
