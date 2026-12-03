"use client";

/**
 * Landing page: what Arbor Ledger is, and a way into each portal as a demo persona. It has no portal provider: it
 * loads the firm meta itself, keeps retrying every 5 s while the API is unreachable, and renders fully without it.
 * Light public appearance with a local toast stack. Sections live in components/landing.
 */
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Bots,
  Footer,
  Guardrails,
  Hero,
  HowItWorks,
  Portals,
  Services,
  TopBar,
  isLiveAi,
  personaFor,
  type EnterSource,
  type Entering,
  type LoginError,
  type MetaState,
} from "@/components/landing";
import { ToastProvider } from "@/components/providers/portal";
import { demoLogin, publicApi } from "@/lib/api";
import { ThemeScope } from "@/lib/theme";
import type { Portal } from "@/lib/types";

export default function LandingPage() {
  const router = useRouter();
  const [state, setState] = useState<MetaState>({ status: "loading", meta: null });
  const [attempt, setAttempt] = useState(0);
  const [entering, setEntering] = useState<Entering | null>(null);
  const [loginError, setLoginError] = useState<LoginError | null>(null);
  // the persona picked in each portal card; the hero's buttons sign in as the same person
  const [chosen, setChosen] = useState<Record<Portal, string | null>>({ client: null, employee: null });

  // Load firm meta; while the API is unreachable keep trying quietly every few seconds.
  useEffect(() => {
    let alive = true;
    let timer: number | undefined;
    publicApi
      .meta()
      .then((meta) => {
        if (alive) setState({ status: "ready", meta });
      })
      .catch(() => {
        if (!alive) return;
        setState({ status: "offline", meta: null });
        timer = window.setTimeout(() => setAttempt((value) => value + 1), 5000);
      });
    return () => {
      alive = false;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [attempt]);

  const meta = state.meta;
  const live = isLiveAi(meta);
  const personas: Record<Portal, ReturnType<typeof personaFor>> = {
    client: personaFor(meta, "client", chosen.client),
    employee: personaFor(meta, "employee", chosen.employee),
  };

  const retryMeta = () => {
    setState({ status: "loading", meta: null });
    setAttempt((value) => value + 1);
  };

  const enter = async (portal: Portal, userId: string | undefined, source: EnterSource) => {
    if (entering) return;
    setEntering({ portal, source });
    setLoginError(null);
    try {
      await demoLogin(portal, userId);
      router.push(`/${portal}`);
    } catch (err) {
      setLoginError({
        portal,
        source,
        message: err instanceof Error && err.message ? err.message : "Could not sign in. Is the backend running?",
      });
      setEntering(null);
    }
  };

  return (
    <ThemeScope theme="paper" root className="arbor-landing min-h-dvh bg-canvas text-ink">
      <ToastProvider>
        <TopBar state={state} live={live} onRetry={retryMeta} />
        <main>
          <Hero
            meta={meta}
            entering={entering}
            error={loginError?.source === "hero" ? loginError : null}
            onEnter={(portal) => void enter(portal, personas[portal].selected?.id, "hero")}
          />
          <div className="mx-auto w-full max-w-6xl px-5 sm:px-8">
            <Portals
              status={state.status}
              personas={personas}
              entering={entering}
              error={loginError?.source === "card" ? loginError : null}
              onSelect={(portal, userId) => setChosen((current) => ({ ...current, [portal]: userId }))}
              onEnter={(portal, userId) => void enter(portal, userId, "card")}
            />
            <HowItWorks ai={meta?.ai ?? null} />
            <Guardrails />
            <Bots />
            <Services />
          </div>
        </main>
        <Footer state={state} live={live} />
      </ToastProvider>
    </ThemeScope>
  );
}
