"use client"

/*
 * Prompt Input (Prompt Kit, Julien Thibeaut).
 * Listed on 21st.dev as @ibelick/prompt-input (https://21st.dev/@ibelick/components/prompt-input);
 * source taken from the author's own registry: Prompt Kit (prompt-kit.com); licence MIT.
 *
 * Changes for Arbor Ledger:
 *  - upstream imported shadcn's Textarea and Tooltip. Neither exists here and the Tooltip needs Radix (not
 *    installed), so: the textarea is a native <textarea> carrying the same classes, and PromptInputAction shows a
 *    small CSS tooltip (role="tooltip", wired with aria-describedby, shown on hover and keyboard focus). Lost
 *    with Radix: collision-aware placement, the open delay and the controlled `open` / `onOpenChange` props.
 *    PromptInputAction therefore takes only tooltip, side, className and children.
 *  - colours and shape: border-input / bg-background / rounded-3xl became border-line-2 / bg-field /
 *    rounded-[var(--r-card)]; text-primary became text-ink (primary is the button colour here: lime on the
 *    console). The tooltip is bg-ink / text-canvas, the inverse of the surface in either theme. The placeholder is
 *    text-ink-3: it carries a real hint, and ink-3 keeps it at 4.5:1 or better on bg-field in both themes.
 *  - focus: the textarea itself has no outline (as upstream); the composer frame now shows the focus ring through
 *    :has(textarea:focus-visible).
 *  - the disabled state reaches action children that do not set `disabled` themselves (Radix's asChild did this).
 */

import { cn } from "@/lib/utils"
import React, {
  cloneElement,
  createContext,
  isValidElement,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react"

type PromptInputContextType = {
  isLoading: boolean
  value: string
  setValue: (value: string) => void
  maxHeight: number | string
  onSubmit?: () => void
  disabled?: boolean
  textareaRef: React.RefObject<HTMLTextAreaElement | null>
}

const PromptInputContext = createContext<PromptInputContextType>({
  isLoading: false,
  value: "",
  setValue: () => {},
  maxHeight: 240,
  onSubmit: undefined,
  disabled: false,
  textareaRef: React.createRef<HTMLTextAreaElement>(),
})

function usePromptInput() {
  return useContext(PromptInputContext)
}

export type PromptInputProps = {
  isLoading?: boolean
  value?: string
  onValueChange?: (value: string) => void
  maxHeight?: number | string
  onSubmit?: () => void
  children: React.ReactNode
  className?: string
  disabled?: boolean
} & React.ComponentProps<"div">

function PromptInput({
  className,
  isLoading = false,
  maxHeight = 240,
  value,
  onValueChange,
  onSubmit,
  children,
  disabled = false,
  onClick,
  ...props
}: PromptInputProps) {
  const [internalValue, setInternalValue] = useState(value || "")
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const handleChange = (newValue: string) => {
    setInternalValue(newValue)
    onValueChange?.(newValue)
  }

  const handleClick: React.MouseEventHandler<HTMLDivElement> = (e) => {
    if (!disabled) textareaRef.current?.focus()
    onClick?.(e)
  }

  return (
    <PromptInputContext.Provider
      value={{
        isLoading,
        value: value ?? internalValue,
        setValue: onValueChange ?? handleChange,
        maxHeight,
        onSubmit,
        disabled,
        textareaRef,
      }}
    >
      <div
        onClick={handleClick}
        className={cn(
          "border-line-2 bg-field shadow-card cursor-text rounded-[var(--r-card)] border p-2 transition-[border-color,box-shadow] duration-150",
          "has-[textarea:focus-visible]:border-[var(--focus)] has-[textarea:focus-visible]:shadow-[0_0_0_3px_var(--ring)]",
          disabled && "cursor-not-allowed opacity-60",
          className
        )}
        {...props}
      >
        {children}
      </div>
    </PromptInputContext.Provider>
  )
}

export type PromptInputTextareaProps = {
  disableAutosize?: boolean
} & React.ComponentProps<"textarea">

function PromptInputTextarea({
  className,
  onKeyDown,
  disableAutosize = false,
  ...props
}: PromptInputTextareaProps) {
  const { value, setValue, maxHeight, onSubmit, disabled, textareaRef } =
    usePromptInput()

  const adjustHeight = (el: HTMLTextAreaElement | null) => {
    if (!el || disableAutosize) return

    el.style.height = "auto"

    if (typeof maxHeight === "number") {
      el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`
    } else {
      el.style.height = `min(${el.scrollHeight}px, ${maxHeight})`
    }
  }

  const handleRef = (el: HTMLTextAreaElement | null) => {
    textareaRef.current = el
    adjustHeight(el)
  }

  useLayoutEffect(() => {
    if (!textareaRef.current || disableAutosize) return

    const el = textareaRef.current
    el.style.height = "auto"

    if (typeof maxHeight === "number") {
      el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`
    } else {
      el.style.height = `min(${el.scrollHeight}px, ${maxHeight})`
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, maxHeight, disableAutosize])

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    adjustHeight(e.target)
    setValue(e.target.value)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      onSubmit?.()
    }
    onKeyDown?.(e)
  }

  return (
    <textarea
      ref={handleRef}
      value={value}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      className={cn(
        "flex rounded-md px-3 py-2 text-base md:text-sm",
        "text-ink placeholder:text-ink-3 disabled:cursor-not-allowed disabled:opacity-50",
        "min-h-[44px] w-full resize-none border-none bg-transparent shadow-none outline-none focus-visible:ring-0 focus-visible:ring-offset-0",
        className
      )}
      rows={1}
      disabled={disabled}
      {...props}
    />
  )
}

export type PromptInputActionsProps = React.HTMLAttributes<HTMLDivElement>

function PromptInputActions({
  children,
  className,
  ...props
}: PromptInputActionsProps) {
  return (
    <div className={cn("flex items-center gap-2", className)} {...props}>
      {children}
    </div>
  )
}

export type PromptInputActionProps = {
  className?: string
  tooltip: React.ReactNode
  children: React.ReactNode
  side?: "top" | "bottom" | "left" | "right"
}

const TOOLTIP_SIDE = {
  top: "bottom-full left-1/2 mb-2 -translate-x-1/2",
  bottom: "top-full left-1/2 mt-2 -translate-x-1/2",
  left: "right-full top-1/2 mr-2 -translate-y-1/2",
  right: "left-full top-1/2 ml-2 -translate-y-1/2",
} as const

type ActionChildProps = {
  disabled?: boolean
  "aria-describedby"?: string
}

function PromptInputAction({
  tooltip,
  children,
  className,
  side = "top",
}: PromptInputActionProps) {
  const { disabled } = usePromptInput()
  const tooltipId = useId()

  // What Radix's `asChild` trigger did: describe the child by the tooltip and pass the disabled state down.
  const trigger = isValidElement<ActionChildProps>(children)
    ? cloneElement(children, {
        "aria-describedby": tooltipId,
        ...(disabled && children.props.disabled === undefined
          ? { disabled: true }
          : {}),
      })
    : children

  return (
    <span
      className="group/prompt-action relative inline-flex"
      onClick={(event) => event.stopPropagation()}
    >
      {trigger}
      <span
        id={tooltipId}
        role="tooltip"
        className={cn(
          "bg-ink text-canvas shadow-pop pointer-events-none absolute z-50 w-max max-w-56 rounded-md px-2 py-1 text-xs font-medium opacity-0 transition-opacity duration-150",
          "group-hover/prompt-action:opacity-100 group-has-[:focus-visible]/prompt-action:opacity-100",
          TOOLTIP_SIDE[side],
          disabled && "hidden",
          className
        )}
      >
        {tooltip}
      </span>
    </span>
  )
}

export {
  PromptInput,
  PromptInputTextarea,
  PromptInputActions,
  PromptInputAction,
}
