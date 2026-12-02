"use client";

/** What the firm does, as a ruled list beside one line on its scope. What it is not (a CPA firm) is said once, in the footer. */
import { SERVICES } from "./copy";
import { LandingSection } from "./landing-section";

export function Services() {
  return (
    <LandingSection
      id="services"
      label="Services"
      title="What the firm does"
      description="Client accounting services for small businesses, from the daily bank feed to the month-end close."
      layout="split"
    >
      <dl className="divide-y divide-line border-y border-line">
        {SERVICES.map((service) => (
          <div key={service.name} className="grid gap-1 py-4 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)] sm:gap-6">
            <dt className="text-sm font-medium text-ink">{service.name}</dt>
            <dd className="text-sm leading-6 text-ink-2">{service.detail}</dd>
          </div>
        ))}
      </dl>
    </LandingSection>
  );
}
