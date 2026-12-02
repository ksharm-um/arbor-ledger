/**
 * Avatar Circles (Magic UI)
 * Source: https://magicui.design/r/avatar-circles.json (repo magicuidesign/magicui, registry/magicui/avatar-circles.tsx)
 * Licence: MIT
 *
 * Changes for Arbor Ledger:
 * - Tokens: the ring around each avatar is border-surface (it should match what the stack sits on) and the "+N"
 *   chip is bg-well / text-ink-2 (upstream: white / gray-800 rings and a black chip with dark: inversions).
 * - Avatars no longer need a photo or a link. `imageUrl` and `profileUrl` are optional and there is a new `name`:
 *   with no image the avatar shows the person's initials on bg-well; with no profileUrl it is not a link.
 *   (Upstream required both URLs; the app has names, not hosted portraits.)
 * - Accessibility: alt text / label is the person's name; the "+N" chip is a plain element with a label, not the
 *   upstream `<a href="">`, which reloaded the page when clicked.
 * - No demo avatar list: `avatarUrls` is required, as upstream.
 */
"use client"

import { cn } from "@/lib/utils"

interface Avatar {
  /** Portrait. Leave out to show initials taken from `name`. */
  imageUrl?: string
  /** Makes the avatar a link that opens in a new tab. */
  profileUrl?: string
  /** The person's name: alt text, tooltip and the source of the initials. */
  name?: string
}
interface AvatarCirclesProps {
  className?: string
  numPeople?: number
  avatarUrls: Avatar[]
}

const initialsOf = (name?: string) =>
  (name ?? "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("") || "?"

export const AvatarCircles = ({
  numPeople,
  className,
  avatarUrls,
}: AvatarCirclesProps) => {
  return (
    <div className={cn("z-10 flex -space-x-4 rtl:space-x-reverse", className)}>
      {avatarUrls.map((url, index) => {
        const label = url.name ?? `Avatar ${index + 1}`
        const face = url.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- a 40px avatar from a caller-supplied URL; next/image would need every avatar host configured
          <img
            className="border-surface bg-well h-10 w-10 rounded-full border-2 object-cover"
            src={url.imageUrl}
            width={40}
            height={40}
            alt={label}
            title={url.name}
          />
        ) : (
          <span
            role="img"
            aria-label={label}
            title={url.name}
            className="border-surface bg-well text-ink-2 flex h-10 w-10 items-center justify-center rounded-full border-2 font-mono text-xs font-medium uppercase"
          >
            {initialsOf(url.name)}
          </span>
        )
        return url.profileUrl ? (
          <a
            key={index}
            href={url.profileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full"
          >
            {face}
          </a>
        ) : (
          <span key={index} className="block">
            {face}
          </span>
        )
      })}
      {(numPeople ?? 0) > 0 && (
        <span
          role="img"
          aria-label={`${numPeople} more`}
          className="border-surface bg-well text-ink-2 flex h-10 w-10 items-center justify-center rounded-full border-2 text-center font-mono text-xs font-medium"
        >
          +{numPeople}
        </span>
      )}
    </div>
  )
}
