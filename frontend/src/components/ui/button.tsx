"use client";

import type { AnchorHTMLAttributes, ButtonHTMLAttributes, MouseEvent, ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/format";
import { Spinner } from "./spinner";

export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger" | "success";
export type ButtonSize = "sm" | "md" | "lg";

interface VisualProps {
  /** "primary" (the default) uses the portal accent (CSS variable --accent). */
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** shows a spinner and disables the control */
  loading?: boolean;
  /** leading icon (a lucide icon element); sized automatically */
  icon?: ReactNode;
  /** trailing icon */
  iconRight?: ReactNode;
  /** full width */
  block?: boolean;
}

function buttonClass(variant: ButtonVariant, size: ButtonSize, block: boolean | undefined, className?: string): string {
  return cn("ui-btn", `ui-btn-${variant}`, `ui-btn-${size}`, block && "ui-btn-block", className);
}

function Content({
  loading,
  icon,
  iconRight,
  children,
}: {
  loading?: boolean;
  icon?: ReactNode;
  iconRight?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <>
      {loading ? (
        <span className="ui-btn-icon">
          <Spinner />
        </span>
      ) : icon ? (
        <span className="ui-btn-icon" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      {children}
      {iconRight && !loading ? (
        <span className="ui-btn-icon" aria-hidden="true">
          {iconRight}
        </span>
      ) : null}
    </>
  );
}

// ───────────────────────────── Button ─────────────────────────────
export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & VisualProps;

/**
 * `type` defaults to "button" when an onClick is given and to "submit" otherwise, so a bare
 * `<Button>Save</Button>` inside a <form> submits it while click-handler buttons never submit by accident.
 */
export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  icon,
  iconRight,
  block,
  className,
  children,
  disabled,
  type,
  onClick,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type ?? (onClick ? "button" : "submit")}
      onClick={onClick}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClass(variant, size, block, className)}
    >
      <Content loading={loading} icon={icon} iconRight={iconRight}>
        {children}
      </Content>
    </button>
  );
}

// ───────────────────────────── LinkButton ─────────────────────────────
export type LinkButtonProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> &
  VisualProps & {
    href: string;
    target?: string;
    /** renders an inert, dimmed link */
    disabled?: boolean;
  };

function isExternal(href: string): boolean {
  return /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href);
}

/** A link that looks like a Button. Internal routes use next/link; absolute URLs and downloads use a plain <a>. */
export function LinkButton({
  href,
  target,
  variant = "primary",
  size = "md",
  loading = false,
  icon,
  iconRight,
  block,
  className,
  children,
  disabled,
  rel,
  onClick,
  download,
  ...rest
}: LinkButtonProps) {
  const inert = disabled || loading;
  const classes = buttonClass(variant, size, block, className);
  const relValue = rel ?? (target === "_blank" ? "noopener noreferrer" : undefined);
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (inert) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  };
  const content = (
    <Content loading={loading} icon={icon} iconRight={iconRight}>
      {children}
    </Content>
  );
  const shared = {
    ...rest,
    target,
    rel: relValue,
    className: classes,
    onClick: handleClick,
    "aria-disabled": inert || undefined,
    tabIndex: inert ? -1 : rest.tabIndex,
  };

  if (isExternal(href) || download !== undefined || href.startsWith("#")) {
    return (
      <a {...shared} href={href} download={download}>
        {content}
      </a>
    );
  }
  return (
    <Link {...shared} href={href}>
      {content}
    </Link>
  );
}

// ───────────────────────────── IconButton ─────────────────────────────
export type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  /** accessible name (also the tooltip) */
  label: string;
  icon: ReactNode;
  size?: "sm" | "md";
  variant?: "ghost" | "outline";
  loading?: boolean;
};

export function IconButton({
  label,
  icon,
  size = "md",
  variant = "ghost",
  loading = false,
  className,
  disabled,
  type,
  title,
  ...rest
}: IconButtonProps) {
  return (
    <button
      {...rest}
      type={type ?? "button"}
      aria-label={label}
      title={title ?? label}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn("ui-iconbtn", size === "sm" && "ui-iconbtn-sm", variant === "outline" && "ui-iconbtn-outline", className)}
    >
      <span className="ui-btn-icon" aria-hidden="true">
        {loading ? <Spinner /> : icon}
      </span>
    </button>
  );
}
