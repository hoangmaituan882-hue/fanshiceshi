import { useEffect, useRef } from 'react'

export function PrintField() {
  const field = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      entry.target.toggleAttribute('data-paused', !entry.isIntersecting)
    })
    observer.observe(field.current!)
    return () => observer.disconnect()
  }, [])

  return <div className="print-field" aria-hidden ref={field} />
}
