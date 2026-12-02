"use client"

/*
 * Command (shadcn/ui, new-york-v4), built on the installed `cmdk` package.
 * Listed on 21st.dev as @shadcn/command (https://21st.dev/@shadcn/components/command);
 * source taken from the author's own registry: shadcn/ui (ui.shadcn.com,
 * registry/new-york-v4/ui/command.tsx); licence MIT.
 *
 * Changes for Arbor Ledger:
 *  - removed CommandDialog: it wraps shadcn's Dialog, which needs Radix (not installed). Put <Command> inside the
 *    app's own Modal instead.
 *  - imports: the registry pseudo-import `cn` from "cn" became "@/lib/utils"; the "@/registry/..." dialog import
 *    is gone with CommandDialog.
 *  - colours: the selected row used bg-accent / text-accent-foreground. In this design system `accent` is the solid
 *    signal colour (evergreen / lime), so the selected row is bg-hover + text-ink. `border-b` got an explicit
 *    border-line (Tailwind 4 borders default to currentColor). Everything else already resolves through the
 *    shadcn aliases (bg-popover, text-muted-foreground, bg-border).
 *  - shape and type: radii follow --r-card / --r-ctl; group headings are upstream's (the same size, weight and
 *    colour as the kit's ui-label); shortcuts are set in the mono face.
 *  - focus: cmdk keeps focus in the input, which has no outline; the input row's rule turns accent while the
 *    input has keyboard focus.
 *  - the input's placeholder is text-ink-3 (upstream muted-foreground): it carries a real hint, and ink-3 keeps it
 *    at 4.5:1 or better on the raised surface in both themes.
 */

import * as React from "react"
import { Command as CommandPrimitive } from "cmdk"
import { SearchIcon } from "lucide-react"

import { cn } from "@/lib/utils"

function Command({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive>) {
  return (
    <CommandPrimitive
      data-slot="command"
      className={cn(
        "flex h-full w-full flex-col overflow-hidden rounded-[var(--r-card)] bg-popover text-popover-foreground",
        className
      )}
      {...props}
    />
  )
}

function CommandInput({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Input>) {
  return (
    <div
      data-slot="command-input-wrapper"
      className="flex h-9 items-center gap-2 border-b border-line px-3 transition-colors has-[:focus-visible]:border-accent-line"
    >
      <SearchIcon className="size-4 shrink-0 opacity-50" />
      <CommandPrimitive.Input
        data-slot="command-input"
        className={cn(
          "flex h-10 w-full rounded-[var(--r-ctl)] bg-transparent py-3 text-sm outline-hidden placeholder:text-ink-3 disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        {...props}
      />
    </div>
  )
}

function CommandList({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.List>) {
  return (
    <CommandPrimitive.List
      data-slot="command-list"
      className={cn(
        "max-h-[300px] scroll-py-1 overflow-x-hidden overflow-y-auto",
        className
      )}
      {...props}
    />
  )
}

function CommandEmpty({
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Empty>) {
  return (
    <CommandPrimitive.Empty
      data-slot="command-empty"
      className="py-6 text-center text-sm text-muted-foreground"
      {...props}
    />
  )
}

function CommandGroup({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Group>) {
  return (
    <CommandPrimitive.Group
      data-slot="command-group"
      className={cn(
        "overflow-hidden p-1 text-foreground [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground",
        className
      )}
      {...props}
    />
  )
}

function CommandSeparator({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Separator>) {
  return (
    <CommandPrimitive.Separator
      data-slot="command-separator"
      className={cn("-mx-1 h-px bg-border", className)}
      {...props}
    />
  )
}

function CommandItem({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Item>) {
  return (
    <CommandPrimitive.Item
      data-slot="command-item"
      className={cn(
        "relative flex cursor-default items-center gap-2 rounded-[calc(var(--r-ctl)-2px)] px-2 py-1.5 text-sm text-ink-2 outline-hidden select-none data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50 data-[selected=true]:bg-hover data-[selected=true]:text-ink [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground",
        className
      )}
      {...props}
    />
  )
}

function CommandShortcut({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="command-shortcut"
      className={cn(
        "ml-auto font-mono text-[0.6875rem] tracking-widest text-muted-foreground",
        className
      )}
      {...props}
    />
  )
}

export {
  Command,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandShortcut,
  CommandSeparator,
}
