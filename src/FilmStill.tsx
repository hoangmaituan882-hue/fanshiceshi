import { dotted, hasStill, isExternalUrl, stillUrl, type Film } from './library'

export function FilmStill({ film }: { film: Film }) {
  if (hasStill(film)) {
    const src = stillUrl(film)
    return <img alt="" src={src} loading="lazy" referrerPolicy={isExternalUrl(src) ? 'no-referrer' : undefined} />
  }
  return (
    <span className="tape-label" aria-hidden>
      <span>{dotted(film.date)}</span>
    </span>
  )
}
