import { useEffect, useMemo, useState } from 'react'
import { type Film, liveUrl } from './library'
import { useCatalog } from './CatalogContext'
import './schedule.css'

const dayMs = 86_400_000
const weekDays = ['日', '一', '二', '三', '四', '五', '六']
const dateKey = (date: Date) => date.toISOString().slice(0, 10)
const monthKey = (date: string) => date.slice(0, 7)
const twoDigits = (number: number) => String(number).padStart(2, '0')
const localClock = () => new Date(Date.now() + 8 * 3_600_000)
const shortDate = (date: string) => date.slice(5).replace('-', '.')
const dayOfWeek = (date: string) => new Date(date).getUTCDay()

function forecast(clock: Date) {
  const weekday = clock.getUTCDay()
  const days = weekday === 0 && clock.getUTCHours() < 20 ? 0 : 7 - weekday
  return dateKey(new Date(clock.getTime() + days * dayMs))
}

export function nextSunday(): string {
  return forecast(localClock())
}

function monthDays(month: string) {
  const [year, monthNumber] = month.split('-').map(Number)
  const count = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()
  return Array.from({ length: count }, (_, index) => `${month}-${twoDigits(index + 1)}`)
}

function shiftMonth(month: string, offset: number) {
  const [year, monthNumber] = month.split('-').map(Number)
  return monthKey(dateKey(new Date(Date.UTC(year, monthNumber - 1 + offset, 1))))
}

function reminderHref(date: string, title = '泛式放映会（非官方预估·片目待定）', timeText = '20:00') {
  const stamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '')
  const [hh, mm] = timeText.split(':').map(v => Number(v) || 0)
  const utcMs = Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)), hh - 8, mm)
  const start = new Date(utcMs).toISOString().replace(/[-:]|\.\d{3}/g, '')
  const data = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//33989//Sunday Cinema//ZH',
    'BEGIN:VEVENT',
    `UID:${start}@33989.local`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${start}`,
    'STATUS:TENTATIVE',
    'TRANSP:TRANSPARENT',
    `SUMMARY:${title}`,
    `DESCRIPTION:北京时间 ${timeText}，以泛式动态为准。`,
    `URL:${liveUrl}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT15M',
    'ACTION:DISPLAY',
    'DESCRIPTION:泛式放映会即将开始，请查看直播间。',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(data)}`
}

function Reminder({ date, title, timeText }: { date: string; title?: string; timeText?: string }) {
  return (
    <a className="sc-reminder" aria-label={`下载 ${date} 放映提醒`} download={`33989-${date}.ics`} href={reminderHref(date, title, timeText)}>
      <span aria-hidden>＋</span> 下载日历提醒
    </a>
  )
}

export function Schedule({ openFilm }: { openFilm: (film: Film) => void }) {
  const { films: archive, upcoming: configuredUpcoming } = useCatalog()
  const [clock, setClock] = useState(localClock)
  const [choice, setChoice] = useState<string>()
  useEffect(() => {
    const timer = window.setInterval(() => setClock(localClock()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const { filmsByDate, archivedDates } = useMemo(() => {
    const map = new Map<string, Film[]>()
    for (const film of archive) {
      const list = map.get(film.date) ?? []
      list.push(film)
      map.set(film.date, list)
    }
    return { filmsByDate: map, archivedDates: [...map.keys()].sort() }
  }, [archive])

  const upcoming = configuredUpcoming?.date || forecast(clock)
  const upcomingTime = configuredUpcoming?.timeText || '20:00'
  const selected = choice ?? upcoming
  const today = dateKey(clock)
  const first = archivedDates[0] ?? today
  const latest = archivedDates.at(-1) ?? today
  const month = monthKey(selected)
  const lastMonth = shiftMonth(monthKey(upcoming), 12)
  const days = monthDays(month)
  const offset = (dayOfWeek(days[0]) + 6) % 7
  const isConfiguredDay = (date: string) => Boolean(configuredUpcoming && configuredUpcoming.date === date)
  const isEstimate = (date: string) =>
    isConfiguredDay(date) || (date >= upcoming && dayOfWeek(date) === 0 && !filmsByDate.has(date))
  const isScreening = (date: string) => filmsByDate.has(date) || isEstimate(date)
  const screenings = days.filter(isScreening)
  const inRange = (value: string) => value >= monthKey(first) && value <= lastMonth
  const years = Array.from({ length: Number(lastMonth.slice(0, 4)) - Number(first.slice(0, 4)) + 1 }, (_, index) => Number(first.slice(0, 4)) + index)

  function showMonth(value: string) {
    const bounded = value < monthKey(first) ? monthKey(first) : value > lastMonth ? lastMonth : value
    const candidates = monthDays(bounded)
    setChoice(candidates.includes(upcoming) ? upcoming : candidates.find(isScreening) ?? candidates[0])
  }

  const badgeText = configuredUpcoming
    ? configuredUpcoming.status === 'confirmed'
      ? '已确认排期'
      : configuredUpcoming.status === 'cancelled'
        ? '本期休映'
        : '后台预告'
    : '非官方预估'

  const upcomingSummary = configuredUpcoming
    ? [
        configuredUpcoming.title,
        configuredUpcoming.films.length ? configuredUpcoming.films.map(item => `《${item.title}》`).join(' + ') : '',
        configuredUpcoming.announcement,
      ].filter(Boolean).join(' · ') || '北京时间 · 片目待定，以泛式动态为准'
    : '北京时间 · 片目待定，以泛式动态为准'

  return (
    <div className="wrap sc-page">
      <header className="page-head"><span>02 / SCHEDULE</span><h1>放映日程</h1></header>
      <section className="sc-ticket" aria-label="下次放映">
        <div className="sc-main">
          <div className="sc-info">
            <h2>下次放映 <span>{badgeText}</span></h2>
            <p className="sc-time"><time dateTime={`${upcoming}T${upcomingTime}:00+08:00`}>{shortDate(upcoming)} <small>周{weekDays[dayOfWeek(upcoming)]}</small> {upcomingTime}</time></p>
            <p className="sc-caption">{upcomingSummary}</p>
          </div>
          <div className="sc-stamp" aria-hidden="true">SUNDAY<br />CINEMA <span>★</span><small>NO. 33989</small></div>
        </div>
        <div className="sc-stub">
          <Reminder
            date={upcoming}
            title={configuredUpcoming?.title ? `泛式放映会：${configuredUpcoming.title}` : undefined}
            timeText={upcomingTime}
          />
          <a className="sc-live" href={liveUrl} target="_blank" rel="noreferrer">前往直播间 <span aria-hidden>↗</span></a>
        </div>
      </section>

      <section className="sc-board" aria-label="放映日历">
        <div className="sc-calendar">
          <div className="sc-toolbar">
            <div className="sc-controls">
              <button type="button" aria-label="上个月" disabled={!inRange(shiftMonth(month, -1))} onClick={() => showMonth(shiftMonth(month, -1))}>‹</button>
              <div className="sc-select sc-select-year comic-select">
                <select aria-label="选择年份" value={month.slice(0, 4)} onChange={event => showMonth(`${event.target.value}-${month.slice(5)}`)}>
                  {years.map(year => <option key={year} value={year}>{year} 年</option>)}
                </select>
              </div>
              <div className="sc-select sc-select-month comic-select">
                <select aria-label="选择月份" value={month} onChange={event => showMonth(event.target.value)}>
                  {Array.from({ length: 12 }, (_, index) => {
                    const value = `${month.slice(0, 4)}-${twoDigits(index + 1)}`
                    return <option key={value} value={value} disabled={!inRange(value)}>{twoDigits(index + 1)} 月</option>
                  })}
                </select>
              </div>
              <button type="button" aria-label="下个月" disabled={!inRange(shiftMonth(month, 1))} onClick={() => showMonth(shiftMonth(month, 1))}>›</button>
            </div>
            <div className="sc-shortcuts">
              <button type="button" onClick={() => setChoice(latest)}>最近收录</button>
              <button type="button" onClick={() => setChoice(undefined)}>下次放映</button>
            </div>
          </div>
          <div className="sc-grid">
            {['一', '二', '三', '四', '五', '六', '日'].map(day => <span className="sc-week" key={day}>{day}</span>)}
            {days.map((date, index) => {
              const count = filmsByDate.get(date)?.length
              const configured = isConfiguredDay(date)
              const estimate = isEstimate(date)
              const annotation = count ? `，已收录 ${count} 部` : configured ? '，已排期预告' : estimate ? '，预估场次' : ''
              return (
                <button key={date} type="button" style={index === 0 ? { gridColumnStart: offset + 1 } : undefined}
                  aria-label={`${date} 周${weekDays[dayOfWeek(date)]}${annotation}`}
                  aria-pressed={selected === date} aria-current={date === today ? 'date' : undefined}
                  className={count ? 'sc-watched' : estimate ? 'sc-estimate' : ''}
                  onClick={() => setChoice(date)}>
                  {Number(date.slice(8))}
                  {count ? <small>{count} 部</small> : configured ? <small>{configuredUpcoming?.status === 'cancelled' ? '休映' : upcomingTime}</small> : estimate && <small>20:00</small>}
                </button>
              )
            })}
          </div>
          <div className="sc-key">
            <span>已收录</span><span>预告 / 预估</span><span>今天</span>
          </div>
        </div>

        <aside className="sc-docket">
          <div aria-live="polite">
            <div key={selected} className="sc-day-detail">
              <h2>{shortDate(selected)} <small>周{weekDays[dayOfWeek(selected)]}</small></h2>
              {filmsByDate.has(selected) ? (
                filmsByDate.get(selected)?.map(film => (
                  <button type="button" key={film.id} className="sc-film" onClick={() => openFilm(film)}>
                    <span><small>{film.kind}</small>{film.title}</span><span aria-hidden>→</span>
                  </button>
                ))
              ) : isConfiguredDay(selected) && configuredUpcoming ? (
                <div className="sc-tentative">
                  <h3>{upcomingTime}　{configuredUpcoming.title || (configuredUpcoming.status === 'cancelled' ? '本期休映' : '排期预告')}</h3>
                  {configuredUpcoming.films.length > 0 && (
                    <p>{configuredUpcoming.films.map(item => `${item.kind ? `[${item.kind}] ` : ''}《${item.title}》${item.note ? `（${item.note}）` : ''}`).join('\n')}</p>
                  )}
                  <p>{configuredUpcoming.announcement || '以泛式直播动态为准。'}</p>
                </div>
              ) : isEstimate(selected) ? (
                <div className="sc-tentative">
                  <h3>20:00　片目待定</h3>
                  <p>本场时间按往期惯例推算。导入日历后，将于当天 19:45 提醒。</p>
                  {selected !== upcoming && <Reminder date={selected} />}
                </div>
              ) : <p className="sc-blank">{selected <= today ? '这一天暂未收录放映记录。' : '这一天暂无放映安排。'}</p>}
            </div>
          </div>
          <div className="sc-stops">
            <h3>本月班表</h3>
            {screenings.length ? screenings.map(date => (
              <button key={date} type="button" aria-pressed={selected === date} onClick={() => setChoice(date)}>
                <span>{shortDate(date)} 周{weekDays[dayOfWeek(date)]}</span>
                <span>
                  {filmsByDate.has(date)
                    ? `${filmsByDate.get(date)?.length} 部已收录`
                    : isConfiguredDay(date)
                      ? `${upcomingTime}  ${badgeText}`
                      : '20:00  预估'}
                </span>
              </button>
            )) : <button type="button" onClick={() => setChoice(latest)}>本月暂无记录，查看最近收录 →</button>}
          </div>
        </aside>
      </section>
    </div>
  )
}
