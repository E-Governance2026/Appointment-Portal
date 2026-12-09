import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useAllAppointments } from '../../hooks/useDashboard'
import { localISODate, type AppointmentStatus } from '../../data/mockAppointments'
import { SEED_HOLIDAY_SET } from '../../data/mockAppointments'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'] as const

type MarkType = 'confirmed' | 'pending' | 'completed' | 'holiday'

interface MarkConfig {
  bg: string
  text: string
  label: string
}

const MARK_CONFIG: Record<MarkType, MarkConfig> = {
  confirmed: {
    bg: 'var(--color-emerald)',
    text: '#ffffff',
    label: 'Confirmed',
  },
  pending: {
    bg: 'var(--color-amber)',
    text: 'var(--color-charcoal)',
    label: 'Awaiting approval',
  },
  completed: {
    bg: 'var(--color-info)',
    text: '#ffffff',
    label: 'Completed',
  },
  holiday: {
    bg: 'var(--color-danger)',
    text: '#ffffff',
    label: 'Holiday',
  },
}

function markFor(status: AppointmentStatus): MarkType | null {
  if (status === 'completed') return 'completed'
  if (status === 'confirmed' || status === 'approved') return 'confirmed'
  if (status === 'submitted' || status === 'additional-info') return 'pending'
  return null
}

function getPrimaryMark(types: Set<MarkType>): MarkType | null {
  if (types.has('holiday')) return 'holiday'
  if (types.has('confirmed')) return 'confirmed'
  if (types.has('pending')) return 'pending'
  if (types.has('completed')) return 'completed'
  return null
}

function pad2(n: number) { return String(n).padStart(2, '0') }

interface CalendarWidgetProps {
  selectedDate: string                  // ISO yyyy-mm-dd
  onSelectDate: (iso: string) => void
}

type ViewMode = 'Day' | 'Week' | 'Month'

export default function CalendarWidget({ selectedDate, onSelectDate }: CalendarWidgetProps) {
  const today = new Date()
  const todayISO = localISODate(today)
  const [viewDate, setViewDate] = useState(new Date(today.getFullYear(), today.getMonth(), 1))
  const [viewMode, setViewMode] = useState<ViewMode>('Month')

  const { data: appointments = [] } = useAllAppointments()

  const year = viewDate.getFullYear()
  const month = viewDate.getMonth()

  // Marks for the visible month: date -> set of mark types, plus counts for aria.
  const marksByDay = useMemo(() => {
    const map = new Map<string, { types: Set<MarkType>; count: number }>()
    for (const a of appointments) {
      const d = new Date(a.date + 'T00:00:00')
      if (d.getFullYear() !== year || d.getMonth() !== month) continue
      const key = a.date
      const t = markFor(a.status)
      const entry = map.get(key) ?? { types: new Set<MarkType>(), count: 0 }
      if (t) entry.types.add(t)
      entry.count++
      map.set(key, entry)
    }
    // Holidays for the visible month.
    for (const iso of SEED_HOLIDAY_SET) {
      const d = new Date(iso + 'T00:00:00')
      if (d.getFullYear() === year && d.getMonth() === month) {
        const entry = map.get(iso) ?? { types: new Set<MarkType>(), count: 0 }
        entry.types.add('holiday')
        map.set(iso, entry)
      }
    }
    return map
  }, [appointments, year, month])

  // ── Nav helpers per view ─────────────────────────────────────────────────────
  function navigatePrev() {
    if (viewMode === 'Month') setViewDate(new Date(year, month - 1, 1))
    else if (viewMode === 'Week') {
      const d = new Date(selectedDate + 'T00:00:00'); d.setDate(d.getDate() - 7)
      onSelectDate(localISODate(d)); setViewDate(new Date(d.getFullYear(), d.getMonth(), 1))
    } else {
      const d = new Date(selectedDate + 'T00:00:00'); d.setDate(d.getDate() - 1)
      onSelectDate(localISODate(d)); setViewDate(new Date(d.getFullYear(), d.getMonth(), 1))
    }
  }
  function navigateNext() {
    if (viewMode === 'Month') setViewDate(new Date(year, month + 1, 1))
    else if (viewMode === 'Week') {
      const d = new Date(selectedDate + 'T00:00:00'); d.setDate(d.getDate() + 7)
      onSelectDate(localISODate(d)); setViewDate(new Date(d.getFullYear(), d.getMonth(), 1))
    } else {
      const d = new Date(selectedDate + 'T00:00:00'); d.setDate(d.getDate() + 1)
      onSelectDate(localISODate(d)); setViewDate(new Date(d.getFullYear(), d.getMonth(), 1))
    }
  }

  // ── Navigator label ───────────────────────────────────────────────────────────
  function navLabel() {
    if (viewMode === 'Month') return `${MONTHS[month]} ${year}`
    if (viewMode === 'Week') {
      const selD = new Date(selectedDate + 'T00:00:00')
      const dow = (selD.getDay() + 6) % 7   // Mon=0
      const mon = new Date(selD); mon.setDate(selD.getDate() - dow)
      const sun = new Date(mon); sun.setDate(mon.getDate() + 6)
      const fmt = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`
      if (mon.getMonth() === sun.getMonth()) return `${fmt(mon)} – ${sun.getDate()}, ${sun.getFullYear()}`
      return `${fmt(mon)} – ${fmt(sun)} ${sun.getFullYear()}`
    }
    // Day
    const selD = new Date(selectedDate + 'T00:00:00')
    return selD.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  }

  // ── Week view: 7 days starting from Monday of selectedDate's week ─────────────
  function weekDays(): string[] {
    const selD = new Date(selectedDate + 'T00:00:00')
    const dow = (selD.getDay() + 6) % 7
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(selD); d.setDate(selD.getDate() - dow + i)
      return localISODate(d)
    })
  }

  const focusRing = (e: React.FocusEvent<HTMLElement>) => (e.currentTarget.style.outline = '')
  const navBtn: React.CSSProperties = {
    width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center',
    borderRadius: 'var(--radius-md)', border: 'none', backgroundColor: 'transparent',
    color: 'var(--color-text-secondary)', cursor: 'pointer',
  }

  // ── Appointment list for a single ISO date ────────────────────────────────────
  function aptsForDay(iso: string) {
    return appointments.filter(a => a.date === iso)
  }

  return (
    <div className="card" style={{ padding: 'var(--space-4)' }}>
      {/* Header + segmented control */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)', marginBottom: 'var(--space-3)' }}>
        <h2 style={{ fontFamily: 'var(--font-serif)', fontWeight: 600, fontSize: 'var(--text-lg)', color: 'var(--color-charcoal)', margin: 0 }}>
          Calendar
        </h2>
        <div role="group" aria-label="Calendar view" style={{ display: 'flex', gap: '4px', padding: '3px',
          border: '1px solid var(--color-sage)', borderRadius: 'var(--radius-lg)', backgroundColor: 'var(--color-bg)' }}>
          {(['Day', 'Week', 'Month'] as ViewMode[]).map(m => {
            const active = viewMode === m
            return (
              <button key={m} onClick={() => setViewMode(m)} aria-pressed={active}
                style={{ fontFamily: 'var(--font-sans)', fontSize: 'var(--text-xs)', fontWeight: 600,
                  padding: '4px 10px', borderRadius: 'var(--radius-md)', border: 'none', cursor: 'pointer',
                  backgroundColor: active ? 'var(--color-forest)' : 'transparent',
                  color: active ? '#ffffff' : 'var(--color-text-secondary)',
                  transition: 'background-color var(--motion-fast) var(--ease-out)' }}>
                {m}
              </button>
            )
          })}
        </div>
      </div>

      {/* Navigator (label + prev/next) */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-3)' }}>
        <button onClick={navigatePrev} aria-label="Previous" style={navBtn}
          onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'var(--color-sage)')}
          onMouseLeave={e => (e.currentTarget.style.backgroundColor = 'transparent')}>
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <p style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: 'var(--text-sm)', color: 'var(--color-charcoal)', margin: 0, textAlign: 'center' }}>
          {navLabel()}
        </p>
        <button onClick={navigateNext} aria-label="Next" style={navBtn}
          onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'var(--color-sage)')}
          onMouseLeave={e => (e.currentTarget.style.backgroundColor = 'transparent')}>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>

      {/* ══════════════ MONTH VIEW ══════════════ */}
      {viewMode === 'Month' && (() => {
        const daysInMonth = new Date(year, month + 1, 0).getDate()
        const daysInPrev  = new Date(year, month, 0).getDate()
        const firstOffset = (new Date(year, month, 1).getDay() + 6) % 7
        const cells: { iso: string | null; day: number; cur: boolean }[] = []
        for (let i = firstOffset - 1; i >= 0; i--) cells.push({ iso: null, day: daysInPrev - i, cur: false })
        for (let d = 1; d <= daysInMonth; d++) cells.push({ iso: `${year}-${pad2(month + 1)}-${pad2(d)}`, day: d, cur: true })
        while (cells.length < 42) cells.push({ iso: null, day: cells.length - (firstOffset + daysInMonth) + 1, cur: false })

        return (
          <div role="grid" aria-label={`${MONTHS[month]} ${year}`}
            style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)' }}
            onKeyDown={e => {
              if (e.key === 'ArrowRight') { e.preventDefault(); const d = new Date(selectedDate+'T00:00:00'); d.setDate(d.getDate()+1); onSelectDate(localISODate(d)) }
              else if (e.key === 'ArrowLeft') { e.preventDefault(); const d = new Date(selectedDate+'T00:00:00'); d.setDate(d.getDate()-1); onSelectDate(localISODate(d)) }
              else if (e.key === 'ArrowDown') { e.preventDefault(); const d = new Date(selectedDate+'T00:00:00'); d.setDate(d.getDate()+7); onSelectDate(localISODate(d)) }
              else if (e.key === 'ArrowUp') { e.preventDefault(); const d = new Date(selectedDate+'T00:00:00'); d.setDate(d.getDate()-7); onSelectDate(localISODate(d)) }
            }}>
            {WEEKDAYS.map(d => (
              <div key={d} role="columnheader" style={{ height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontFamily: 'var(--font-sans)', fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--color-text-secondary)' }}>
                {d}
              </div>
            ))}
            {cells.map((cell, i) => {
              const isToday    = cell.cur && cell.iso === todayISO
              const isSelected = cell.cur && cell.iso === selectedDate
              const entry      = cell.iso ? marksByDay.get(cell.iso) : undefined
              const primaryMark = entry ? getPrimaryMark(entry.types) : null
              const markStyle   = primaryMark ? MARK_CONFIG[primaryMark] : null

              let circleBg = 'transparent'
              let circleColor = cell.cur ? 'var(--color-charcoal)' : 'var(--color-sage-strong)'
              let circleWeight: number | string = 400
              let circleShadow = 'none'
              if (markStyle) {
                circleBg = markStyle.bg; circleColor = markStyle.text; circleWeight = 600
                if (isSelected) circleShadow = '0 0 0 2px var(--color-surface), 0 0 0 4px var(--color-forest)'
                else if (isToday) circleShadow = '0 0 0 2px var(--color-surface), 0 0 0 3px var(--color-forest)'
              } else if (isToday) {
                circleBg = 'var(--color-forest)'; circleColor = '#ffffff'; circleWeight = 700
                if (isSelected) circleShadow = '0 0 0 2px var(--color-surface), 0 0 0 4px var(--color-forest)'
              } else if (isSelected) {
                circleBg = 'var(--color-sage)'; circleColor = 'var(--color-charcoal)'; circleWeight = 700
                circleShadow = '0 0 0 2px var(--color-surface), 0 0 0 4px var(--color-forest)'
              }

              return (
                <button key={i} role="gridcell"
                  onClick={() => { if (cell.cur && cell.iso) onSelectDate(cell.iso) }}
                  disabled={!cell.cur} tabIndex={isSelected ? 0 : -1}
                  aria-selected={isSelected} aria-current={isToday ? 'date' : undefined}
                  style={{ height: '40px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    border: 'none', padding: 0, cursor: cell.cur ? 'pointer' : 'default',
                    backgroundColor: 'transparent', borderRadius: 'var(--radius-md)' }}
                  onFocus={focusRing}
                  onMouseEnter={e => { if (cell.cur && !isToday && !isSelected && !markStyle) e.currentTarget.style.backgroundColor = 'var(--color-sage)' }}
                  onMouseLeave={e => { if (!isToday && !isSelected && !markStyle) e.currentTarget.style.backgroundColor = 'transparent' }}>
                  <span className="tnum" style={{ width: '32px', height: '32px', display: 'flex', alignItems: 'center',
                    justifyContent: 'center', borderRadius: '50%', backgroundColor: circleBg, color: circleColor,
                    fontFamily: 'var(--font-sans)', fontSize: 'var(--text-xs)', fontWeight: circleWeight,
                    boxShadow: circleShadow, lineHeight: 1,
                    transition: 'background-color var(--motion-fast) var(--ease-out), box-shadow var(--motion-fast) var(--ease-out)' }}>
                    {cell.day}
                  </span>
                </button>
              )
            })}
          </div>
        )
      })()}

      {/* ══════════════ WEEK VIEW ══════════════ */}
      {viewMode === 'Week' && (() => {
        const days = weekDays()
        return (
          <div>
            {/* Day headers */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', marginBottom: '8px' }}>
              {days.map(iso => {
                const d = new Date(iso + 'T00:00:00')
                const isToday    = iso === todayISO
                const isSelected = iso === selectedDate
                return (
                  <button key={iso} onClick={() => onSelectDate(iso)}
                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px',
                      padding: '8px 4px', borderRadius: 'var(--radius-md)', border: 'none', cursor: 'pointer',
                      backgroundColor: isSelected ? 'var(--color-forest)' : isToday ? 'var(--color-sage)' : 'transparent',
                      transition: 'background-color var(--motion-fast) var(--ease-out)' }}
                    onMouseEnter={e => { if (!isSelected && !isToday) e.currentTarget.style.backgroundColor = 'var(--color-sage)' }}
                    onMouseLeave={e => { if (!isSelected && !isToday) e.currentTarget.style.backgroundColor = 'transparent' }}>
                    <span style={{ fontFamily: 'var(--font-sans)', fontSize: '10px', fontWeight: 600,
                      color: isSelected ? 'rgba(255,255,255,0.8)' : 'var(--color-text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      {WEEKDAYS[(d.getDay() + 6) % 7]}
                    </span>
                    <span className="tnum" style={{ fontFamily: 'var(--font-sans)', fontSize: 'var(--text-sm)', fontWeight: 700,
                      color: isSelected ? '#ffffff' : isToday ? 'var(--color-forest)' : 'var(--color-charcoal)' }}>
                      {d.getDate()}
                    </span>
                    {/* dot if has appointments */}
                    {(() => {
                      const e = marksByDay.get(iso)
                      const m = e ? getPrimaryMark(e.types) : null
                      return m ? <span style={{ width: '5px', height: '5px', borderRadius: '50%',
                        backgroundColor: isSelected ? 'rgba(255,255,255,0.8)' : MARK_CONFIG[m].bg }} /> : <span style={{ width: '5px', height: '5px' }} />
                    })()}
                  </button>
                )
              })}
            </div>

            {/* Appointment list for selected day */}
            <div style={{ borderTop: '1px solid var(--color-sage)', paddingTop: '12px', minHeight: '120px' }}>
              <p style={{ fontFamily: 'var(--font-sans)', fontSize: '12px', fontWeight: 600,
                color: 'var(--color-text-secondary)', margin: '0 0 8px 0', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                {new Date(selectedDate + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })}
              </p>
              {aptsForDay(selectedDate).length === 0 ? (
                <p style={{ fontFamily: 'var(--font-sans)', fontSize: 'var(--text-xs)', color: 'var(--color-text-secondary)',
                  margin: 0, padding: '16px 0', textAlign: 'center' }}>No appointments this day</p>
              ) : aptsForDay(selectedDate).map(a => {
                const mark = markFor(a.status)
                const cfg = mark ? MARK_CONFIG[mark] : null
                return (
                  <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '7px 10px',
                    borderRadius: 'var(--radius-md)', marginBottom: '4px', backgroundColor: 'var(--color-bg)',
                    border: '1px solid var(--color-sage)' }}>
                    {cfg && <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: cfg.bg, flexShrink: 0 }} />}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontFamily: 'var(--font-sans)', fontSize: '12px', fontWeight: 600, color: 'var(--color-charcoal)',
                        margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {a.purpose || a.appointmentType}
                      </p>
                      {a.time && <p className="tnum" style={{ fontFamily: 'var(--font-sans)', fontSize: '11px',
                        color: 'var(--color-text-secondary)', margin: '1px 0 0 0' }}>{a.time}</p>}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })()}

      {/* ══════════════ DAY VIEW ══════════════ */}
      {viewMode === 'Day' && (() => {
        const dayApts = aptsForDay(selectedDate)
        const isToday = selectedDate === todayISO
        const selD = new Date(selectedDate + 'T00:00:00')

        // Build hourly slots 08:00 – 18:00
        const hours = Array.from({ length: 11 }, (_, i) => i + 8)

        // Map appointments to hour slots
        function aptHour(time?: string): number {
          if (!time) return -1
          const m = /^(\d{1,2}):(\d{2})/.exec(time)
          return m ? parseInt(m[1], 10) : -1
        }

        return (
          <div>
            {/* Date pill */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
              <span style={{ width: '40px', height: '40px', borderRadius: '50%', display: 'flex', alignItems: 'center',
                justifyContent: 'center', flexShrink: 0,
                backgroundColor: isToday ? 'var(--color-forest)' : 'var(--color-sage)',
                fontFamily: 'var(--font-sans)', fontSize: '18px', fontWeight: 700,
                color: isToday ? '#ffffff' : 'var(--color-charcoal)' }}>
                {selD.getDate()}
              </span>
              <div>
                <p style={{ fontFamily: 'var(--font-sans)', fontSize: '13px', fontWeight: 600,
                  color: 'var(--color-charcoal)', margin: 0 }}>
                  {selD.toLocaleDateString('en-IN', { weekday: 'long' })}
                </p>
                <p style={{ fontFamily: 'var(--font-sans)', fontSize: '11px',
                  color: 'var(--color-text-secondary)', margin: 0 }}>
                  {selD.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
                  {isToday && <span style={{ marginLeft: '6px', color: 'var(--color-emerald)', fontWeight: 600 }}>Today</span>}
                </p>
              </div>
            </div>

            {/* Hour timeline */}
            <div style={{ borderTop: '1px solid var(--color-sage)', overflowY: 'auto', maxHeight: '260px' }}>
              {hours.map(h => {
                const hStr = `${String(h).padStart(2, '0')}:00`
                const slotApts = dayApts.filter(a => aptHour(a.time) === h)
                const isCurrent = isToday && new Date().getHours() === h
                return (
                  <div key={h} style={{ display: 'flex', gap: '8px', minHeight: '44px', borderBottom: '1px solid var(--color-sage)',
                    backgroundColor: isCurrent ? 'rgba(15,128,107,0.04)' : 'transparent', padding: '6px 0' }}>
                    <span className="tnum" style={{ fontFamily: 'var(--font-sans)', fontSize: '11px', fontWeight: 500,
                      color: isCurrent ? 'var(--color-emerald)' : 'var(--color-text-secondary)',
                      width: '36px', flexShrink: 0, paddingTop: '2px', textAlign: 'right' }}>
                      {hStr}
                    </span>
                    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '3px' }}>
                      {slotApts.length === 0 && isCurrent && (
                        <div style={{ height: '2px', backgroundColor: 'var(--color-emerald)', borderRadius: '1px', margin: '4px 0 0 0' }} />
                      )}
                      {slotApts.map(a => {
                        const mark = markFor(a.status)
                        const cfg = mark ? MARK_CONFIG[mark] : null
                        return (
                          <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '4px 8px',
                            borderRadius: 'var(--radius-sm)', backgroundColor: cfg ? cfg.bg + '22' : 'var(--color-sage)',
                            borderLeft: `3px solid ${cfg ? cfg.bg : 'var(--color-sage)'}` }}>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <p style={{ fontFamily: 'var(--font-sans)', fontSize: '12px', fontWeight: 600,
                                color: 'var(--color-charcoal)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {a.purpose || a.appointmentType}
                              </p>
                              {a.time && <p className="tnum" style={{ fontFamily: 'var(--font-sans)', fontSize: '11px',
                                color: 'var(--color-text-secondary)', margin: '1px 0 0 0' }}>{a.time}</p>}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>

            {dayApts.length === 0 && (
              <p style={{ fontFamily: 'var(--font-sans)', fontSize: 'var(--text-xs)',
                color: 'var(--color-text-secondary)', textAlign: 'center', margin: '12px 0 0 0' }}>
                No appointments scheduled
              </p>
            )}
          </div>
        )
      })()}

      {/* Legend (Month + Week only) */}
      {viewMode !== 'Day' && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)', marginTop: 'var(--space-3)',
          paddingTop: 'var(--space-3)', borderTop: '1px solid var(--color-sage)' }}>
          {[
            { label: 'Confirmed',         color: MARK_CONFIG.confirmed.bg },
            { label: 'Awaiting approval', color: MARK_CONFIG.pending.bg },
            { label: 'Completed',         color: MARK_CONFIG.completed.bg },
            { label: 'Holiday',           color: MARK_CONFIG.holiday.bg },
          ].map(item => (
            <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span aria-hidden="true" style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: item.color, display: 'inline-block', flexShrink: 0 }} />
              <span style={{ fontFamily: 'var(--font-sans)', fontSize: 'var(--text-xs)', color: 'var(--color-text-secondary)' }}>{item.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
