"use client";

/*
 * Pressable: shared base of the vendored Uiverse buttons (ArrowButton, FrameButton). Not a Uiverse element.
 * Renders a native <button>, or a link when `href` is given: next/link for internal routes, a plain <a> for
 * absolute URLs, hash links and downloads. Written for Arbor Ledger.
 */
import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, MouseEvent, ReactNode, Ref } from "react";

type PressableButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  href?: undefined;
  ref?: Ref<HTMLButtonElement>;
};

type PressableLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "children" | "href"> & {
  href: string;
  /** renders an inert, dimmed link */
  disabled?: boolean;
  ref?: Ref<HTMLAnchorElement>;
};

/** Native button props, or anchor props when `href` is set. */
export type PressableProps = (PressableButtonProps | PressableLinkProps) & { children?: ReactNode };

function isExternal(href: string): boolean {
  return /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href);
}

export function Pressable(props: PressableProps) {
  if (props.href === undefined) {
    const { type = "button", children, ...rest } = props;
    return (
      <button {...rest} type={type}>
        {children}
      </button>
    );
  }

  const { href, disabled = false, onClick, target, rel, tabIndex, download, children, ...rest } = props;
  const shared = {
    ...rest,
    target,
    rel: rel ?? (target === "_blank" ? "noopener noreferrer" : undefined),
    onClick: (event: MouseEvent<HTMLAnchorElement>) => {
      if (disabled) {
        event.preventDefault();
        return;
      }
      onClick?.(event);
    },
    "aria-disabled": disabled || undefined,
    tabIndex: disabled ? -1 : tabIndex,
  };

  if (isExternal(href) || href.startsWith("#") || download !== undefined) {
    return (
      <a {...shared} href={href} download={download}>
        {children}
      </a>
    );
  }
  return (
    <Link {...shared} href={href}>
      {children}
    </Link>
  );
}
