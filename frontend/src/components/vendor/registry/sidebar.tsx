"use client";

/*
 * Sidebar (Aceternity UI, Manu Arora): a rail that widens on hover, with a full-screen sheet below `md`.
 * Listed on 21st.dev as @manuarora700/sidebar (https://21st.dev/@manuarora700/components/sidebar);
 * source taken from the author's own registry: Aceternity UI (ui.aceternity.com); licence MIT.
 *
 * Changes for Arbor Ledger:
 *  - icons: @tabler/icons-react (not installed) became lucide-react (Menu, X).
 *  - colours: bg-neutral-100 / dark:bg-neutral-800 became bg-surface with a border-line edge; the mobile sheet is
 *    bg-canvas; link labels text-ink-2.
 *  - accessibility: the rail also opens while keyboard focus is inside it (upstream: mouse only); the mobile
 *    open / close icons were a bare svg and a div with onClick, they are real buttons with aria-labels and
 *    aria-expanded now; links show the global focus ring, drawn inside the link so a scrolling
 *    rail does not clip it.
 *  - prefers-reduced-motion: the rail and the sheet switch state without animating.
 *  - behaviour, widths (60px / 300px) and API are upstream's.
 *  - reduced motion is read with ./use-prefers-reduced-motion (false during hydration) rather than motion's
 *    useReducedMotion, which gives the server and the first client render different answers.
 */
import { cn } from "@/lib/utils";
import React, { useState, createContext, useContext } from "react";
import { AnimatePresence, motion } from "motion/react";
import { usePrefersReducedMotion } from "./use-prefers-reduced-motion";
import { Menu, X } from "lucide-react";

interface Links {
  label: string;
  href: string;
  icon: React.JSX.Element | React.ReactNode;
}

interface SidebarContextProps {
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
  animate: boolean;
}

const SidebarContext = createContext<SidebarContextProps | undefined>(
  undefined
);

export const useSidebar = () => {
  const context = useContext(SidebarContext);
  if (!context) {
    throw new Error("useSidebar must be used within a SidebarProvider");
  }
  return context;
};

export const SidebarProvider = ({
  children,
  open: openProp,
  setOpen: setOpenProp,
  animate = true,
}: {
  children: React.ReactNode;
  open?: boolean;
  setOpen?: React.Dispatch<React.SetStateAction<boolean>>;
  animate?: boolean;
}) => {
  const [openState, setOpenState] = useState(false);

  const open = openProp !== undefined ? openProp : openState;
  const setOpen = setOpenProp !== undefined ? setOpenProp : setOpenState;

  return (
    <SidebarContext.Provider value={{ open, setOpen, animate: animate }}>
      {children}
    </SidebarContext.Provider>
  );
};

export const Sidebar = ({
  children,
  open,
  setOpen,
  animate,
}: {
  children: React.ReactNode;
  open?: boolean;
  setOpen?: React.Dispatch<React.SetStateAction<boolean>>;
  animate?: boolean;
}) => {
  return (
    <SidebarProvider open={open} setOpen={setOpen} animate={animate}>
      {children}
    </SidebarProvider>
  );
};

export const SidebarBody = (props: React.ComponentProps<typeof motion.div>) => {
  return (
    <>
      <DesktopSidebar {...props} />
      <MobileSidebar {...(props as React.ComponentProps<"div">)} />
    </>
  );
};

export const DesktopSidebar = ({
  className,
  children,
  ...props
}: React.ComponentProps<typeof motion.div>) => {
  const { open, setOpen, animate } = useSidebar();
  const reduceMotion = usePrefersReducedMotion();
  return (
    <>
      <motion.div
        className={cn(
          "h-full px-4 py-4 hidden  md:flex md:flex-col border-r border-line bg-surface w-[300px] shrink-0",
          className
        )}
        animate={{
          width: animate ? (open ? "300px" : "60px") : "300px",
        }}
        transition={reduceMotion ? { duration: 0 } : undefined}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setOpen(false);
          }
        }}
        {...props}
      >
        {children}
      </motion.div>
    </>
  );
};

export const MobileSidebar = ({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) => {
  const { open, setOpen } = useSidebar();
  const reduceMotion = usePrefersReducedMotion();
  return (
    <>
      <div
        className={cn(
          "h-10 px-4 py-4 flex flex-row md:hidden  items-center justify-between border-b border-line bg-surface w-full"
        )}
        {...props}
      >
        <div className="flex justify-end z-20 w-full">
          <button
            type="button"
            aria-label="Open navigation"
            aria-expanded={open}
            className="rounded-[var(--r-ctl)] text-ink-2 hover:text-ink"
            onClick={() => setOpen(!open)}
          >
            <Menu aria-hidden="true" />
          </button>
        </div>
        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ x: "-100%", opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: "-100%", opacity: 0 }}
              transition={{
                duration: reduceMotion ? 0 : 0.3,
                ease: "easeInOut",
              }}
              className={cn(
                "fixed h-full w-full inset-0 bg-canvas p-10 z-[100] flex flex-col justify-between",
                className
              )}
            >
              <button
                type="button"
                aria-label="Close navigation"
                className="absolute right-10 top-10 z-50 rounded-[var(--r-ctl)] text-ink-2 hover:text-ink"
                onClick={() => setOpen(!open)}
              >
                <X aria-hidden="true" />
              </button>
              {children}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
};

export const SidebarLink = ({
  link,
  className,
  ...props
}: {
  link: Links;
  className?: string;
}) => {
  const { open, animate } = useSidebar();
  const reduceMotion = usePrefersReducedMotion();
  return (
    <a
      href={link.href}
      className={cn(
        "flex items-center justify-start gap-2  group/sidebar py-2 rounded-[var(--r-ctl)] text-ink-3 hover:text-ink focus-visible:-outline-offset-2",
        className
      )}
      {...props}
    >
      {link.icon}

      <motion.span
        animate={{
          display: animate ? (open ? "inline-block" : "none") : "inline-block",
          opacity: animate ? (open ? 1 : 0) : 1,
        }}
        transition={reduceMotion ? { duration: 0 } : undefined}
        className="text-ink-2 group-hover/sidebar:text-ink text-sm group-hover/sidebar:translate-x-1 motion-reduce:transform-none transition duration-150 whitespace-pre inline-block !p-0 !m-0"
      >
        {link.label}
      </motion.span>
    </a>
  );
};
