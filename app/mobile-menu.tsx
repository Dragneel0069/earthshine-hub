'use client'

import { Menu } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

export default function MobileMenu({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const menu = ref.current!
    function dismiss(event: Event) {
      if (!menu.contains(event.target as Node)) menu.open = false
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape' && menu.open) {
        menu.open = false
        menu.querySelector('summary')?.focus()
      }
    }
    document.addEventListener('keydown', escape)
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    return () => {
      document.removeEventListener('keydown', escape)
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
    }
  }, [])
  return (
    <details className="lg:hidden" ref={ref}>
      <summary aria-label="Menu"><Menu /></summary>
      <nav aria-label="Mobile" onClick={event => {
        if ((event.target as Element).closest('a')) ref.current!.open = false
      }}>{children}</nav>
    </details>
  )
}
