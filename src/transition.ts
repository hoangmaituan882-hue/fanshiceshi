import { flushSync } from 'react-dom'

type ViewTransitionLike = {
  finished: Promise<void>
  ready: Promise<void>
}

type StartViewTransitionOptions = {
  update: () => void
  types?: string[]
}

export function canTransition() {
  return (
    typeof document !== 'undefined' &&
    typeof document.startViewTransition === 'function' &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

export function isInViewport(element: HTMLElement | null): element is HTMLElement {
  if (!element?.isConnected) return false
  const rect = element.getBoundingClientRect()
  return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight
}

export function runTransition(update: () => void, types?: string[]): ViewTransitionLike | null {
  if (!canTransition()) {
    update()
    return null
  }
  const commit = () => flushSync(update)
  const start = document.startViewTransition.bind(document) as unknown as (
    arg: (() => void) | StartViewTransitionOptions,
  ) => ViewTransitionLike
  let transition: ViewTransitionLike
  try {
    transition = types?.length ? start({ update: commit, types }) : start(commit)
  } catch {
    transition = start(commit)
  }
  transition.ready.catch(() => {})
  transition.finished.catch(() => {})
  return transition
}

export function findPosterSource(trigger?: HTMLElement | null): HTMLElement | null {
  if (!trigger) return null
  if (trigger.matches('.cl-screen')) return trigger
  return trigger.querySelector<HTMLElement>('.strip-photo, .arc-thumb, .arc-card-media, .cl-slot, .art-cover, img, .tape-label')
}
