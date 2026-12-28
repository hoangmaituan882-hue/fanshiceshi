import { useLayoutEffect, useRef, type ReactNode } from 'react'

export function Overlay({ label, close, onDismiss, children, className = '' }: {
  label: string
  close: () => void
  onDismiss?: (layer: HTMLDialogElement) => boolean
  children: ReactNode
  className?: string
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const content = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const layer = dialog.current!
    const trigger = document.activeElement
    if (trigger && trigger !== document.body && content.current) {
      const bounds = trigger.getBoundingClientRect()
      const left = bounds.left + bounds.width / 2 - innerWidth / 2
      const top = bounds.top + bounds.height / 2 - innerHeight / 2
      content.current.style.transformOrigin = `calc(50% + ${left}px) calc(50% + ${top}px)`
    }
    layer.showModal()
    const canvas = document.querySelector('canvas.sakuga-fx')
    const previous = canvas?.parentElement
    if (canvas) layer.append(canvas)
    layer.querySelector<HTMLInputElement>('input[type=search]')?.focus()
    return () => {
      if (canvas) (previous?.isConnected ? previous : document.body).append(canvas)
      layer.close()
    }
  }, [])

  async function dismiss() {
    const layer = dialog.current
    if (!layer || layer.hasAttribute('data-closing')) return
    if (onDismiss?.(layer)) return
    layer.setAttribute('data-closing', '')
    const transitions = (content.current?.getAnimations() ?? []).filter(animation => animation instanceof CSSTransition)
    if (transitions.length) {
      await Promise.race([
        Promise.allSettled(transitions.map(animation => animation.finished)),
        new Promise(resolve => setTimeout(resolve, 400)),
      ])
    }
    if (layer.open) close()
  }

  return (
    <dialog className={`overlay ${className}`} ref={dialog} aria-label={label}
      onCancel={event => {
        event.preventDefault()
        dismiss()
      }}
      onKeyDown={event => {
        if (event.key === 'Escape' && !event.nativeEvent.isComposing && event.target instanceof HTMLInputElement && event.target.type === 'search') {
          event.preventDefault()
          dismiss()
        }
      }}
      onClick={event => {
        if (event.target === event.currentTarget) dismiss()
      }}>
      <div className="dialog-content" ref={content}>
        <button className="dismiss" type="button" aria-label="关闭" onClick={dismiss}>×</button>
        {children}
      </div>
    </dialog>
  )
}
