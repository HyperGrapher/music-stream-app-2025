"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      style={
        {
          "--normal-bg": "var(--color-ink-850)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--color-line-strong)",
          "--border-radius": "var(--radius-pad)",
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
