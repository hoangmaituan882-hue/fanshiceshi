type Effect = (left: number, top: number, options: { r: number; life?: number; col?: string; edge?: string }) => void

declare global {
  interface Window {
    SakugaFX?: {
      calm: boolean
      tune: { theme: string; accent: string }
      applyTune(): void
      at(target: Element, horizontal?: number, vertical?: number): { x: number; y: number }
      burst: Effect
      ticks: Effect
      kira: Effect
      sfx(word: string, left: number, top: number, options: {
        size: number; life: number; col: string; edge: string; dots: boolean
      }): void
    }
  }
}

export function impact(target: Element, kind: 'vote' | 'star' | 'spark' | 'flip' | 'cover') {
  const effects = window.SakugaFX
  if (!effects || effects.calm || target.closest('dialog') === null && document.querySelector('dialog[open]')) return
  if (effects.tune.theme !== 'Manga Ink') {
    Object.assign(effects.tune, { theme: 'Manga Ink', accent: '#ff504b' })
    effects.applyTune()
  }
  const { x: left, y: top } = effects.at(target)
  const gold = '#ffdf30'
  if (kind === 'cover') {
    const radius = Math.min(innerWidth * .027, 31)
    for (const [horizontal, vertical] of [[.25, .24], [.74, .06], [.82, .68], [.31, .87]]) {
      const point = effects.at(target, horizontal, vertical)
      effects.kira(point.x, point.y, { r: radius, col: '#fff', edge: '#171525', life: .54 })
      effects.kira(point.x - radius, point.y - radius, { r: radius * .5, col: gold, edge: '#171525' })
    }
    return
  }
  if (kind === 'flip') {
    effects.ticks(left, top, { r: 23, col: gold })
    return
  }
  effects.kira(left + 18, top - 15, { r: 16, col: gold })
  effects.kira(left - 17, top + 8, { r: 9, col: '#60e9ff' })
  if (kind === 'spark') return
  effects.burst(left, top, { r: 35, life: .3 })
  const center = Math.min(scrollX + innerWidth - 68, Math.max(scrollX + 68, left))
  effects.sfx(kind === 'star' ? 'kira' : 'don', center, top - 48, {
    size: 65, life: .7, col: gold, edge: '#151428', dots: false,
  })
}
