import { useEffect, useState } from 'react'
import { AlertCircle, Clock } from 'lucide-react'
import { useBookingStore } from '../../store/bookingStore'
import { api } from '../../services/apiClient'

// ─── 30-minute slots 09:00–17:00 ──────────────────────────────────────────────
const SLOTS: string[] = []
for (let h = 9; h < 17; h++) {
  SLOTS.push(`${String(h).padStart(2, '0')}:00`)
  SLOTS.push(`${String(h).padStart(2, '0')}:30`)
}

function fmt(hhmm: string): string {
  if (!hhmm) return ''
  const [h, m] = hhmm.split(':').map(Number)
  const suf = h >= 12 ? 'PM' : 'AM'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${String(m).padStart(2, '0')} ${suf}`
}

function todayISO(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function isRange(t: string)  { return t.includes('-') && t.length > 5 }
function rangeFrom(t: string) { return isRange(t) ? t.split('-')[0] : '' }
function rangeTo(t: string)   { return isRange(t) ? t.split('-')[1] : '' }

// ─── Step: Date and time (optional) ───────────────────────────────────────────
export default function Step3DateTime() {
  const date        = useBookingStore(s => s.date)
  const time        = useBookingStore(s => s.time)
  const authorityId = useBookingStore(s => s.authorityId)
  const errors      = useBookingStore(s => s.stepErrors[2])
  const setDate     = useBookingStore(s => s.setDate)
  const setTime     = useBookingStore(s => s.setTime)

  const [customMode, setCustomMode] = useState(() => isRange(time))
  const [fromTime,   setFromTime]   = useState(() => rangeFrom(time))
  const [toTime,     setToTime]     = useState(() => rangeTo(time))

  function applyRange(f: string, t: string) {
    if (f && t && f < t) setTime(`${f}-${t}`)
    else setTime('')
  }
  function handleFromChange(val: string) { setFromTime(val); applyRange(val, toTime) }
  function handleToChange(val: string)   { setToTime(val);   applyRange(fromTime, val) }

  function switchToSlot()   { setCustomMode(false); setFromTime(''); setToTime(''); setTime('') }
  function switchToCustom() { setCustomMode(true);  setTime('') }

  const authorityLabel = useBookingStore(s => {
    const opts: { authorityId: string; label: string }[] = [
      { authorityId: 'auth-vm',    label: 'the department'              },
      { authorityId: 'auth-ss',    label: 'Ms. Shivendra Singh Chauhan' },
      { authorityId: 'auth-ap',    label: 'Ms. Jaimeel Shah'            },
      { authorityId: 'auth-pres',  label: 'Dr. Devanshu Patel'      },
      { authorityId: 'auth-vp-pp', label: 'Dr. Parul Patel'         },
      { authorityId: 'auth-vp-kp', label: 'Dr. Komal Patel'         },
      { authorityId: 'auth-vp-gp', label: 'Dr. Geetika Madan Patel' },
    ]
    return opts.find(o => o.authorityId === s.authorityId)?.label ?? 'the authority'
  })

  const [bookedSlots,  setBookedSlots]  = useState<Set<string>>(new Set())
  const [loadingSlots, setLoadingSlots] = useState(false)

  useEffect(() => {
    if (!date || !authorityId || !import.meta.env.VITE_API_BASE_URL) {
      setBookedSlots(new Set()); return
    }
    let cancelled = false
    setLoadingSlots(true)
    api.get<{ bookedSlots: string[] }>(
      `/appointments/slots?authorityId=${encodeURIComponent(authorityId)}&date=${encodeURIComponent(date)}`,
    )
      .then(res  => { if (!cancelled) setBookedSlots(new Set(res.bookedSlots)) })
      .catch(()  => { if (!cancelled) setBookedSlots(new Set()) })
      .finally(() => { if (!cancelled) setLoadingSlots(false) })
    return () => { cancelled = true }
  }, [date, authorityId])

  function clear() {
    setDate(''); setTime('')
    setFromTime(''); setToTime(''); setCustomMode(false)
  }

  const hasTime = customMode
    ? (!!fromTime && !!toTime && fromTime < toTime)
    : !!time

  const durationMins = (() => {
    if (!fromTime || !toTime || fromTime >= toTime) return 0
    const [fh, fm] = fromTime.split(':').map(Number)
    const [th, tm] = toTime.split(':').map(Number)
    return (th * 60 + tm) - (fh * 60 + fm)
  })()

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

      {/* Optional banner */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center',
        justifyContent: 'space-between', gap: '12px', padding: '12px 14px',
        backgroundColor: 'var(--color-cream)', border: '1px solid var(--color-sage)',
        borderRadius: 'var(--radius-md)' }}>
        <p style={{ fontFamily: 'var(--font-sans)', fontSize: '14px',
          color: 'var(--color-text-secondary)', margin: 0, lineHeight: 1.5 }}>
          Choosing a date and time is optional. Leave it blank and{' '}
          <strong>{authorityLabel}</strong> will propose a time when they review your request.
        </p>
        {(date || hasTime) && (
          <button type="button" onClick={clear} style={{
            fontFamily: 'var(--font-sans)', fontSize: '13px', fontWeight: 600,
            color: 'var(--color-forest)', background: 'none', border: 'none',
            cursor: 'pointer', flexShrink: 0, padding: '4px 8px', borderRadius: 'var(--radius-sm)',
          }}>
            Let {authorityLabel} propose a time
          </button>
        )}
      </div>

      {/* Validation error */}
      {(errors.date || errors.time) && (
        <div role="alert" style={{ display: 'flex', alignItems: 'flex-start', gap: '8px',
          padding: '10px 14px', backgroundColor: '#fce8e6',
          border: '1px solid #f5c6c4', borderRadius: '8px' }}>
          <AlertCircle size={15} style={{ color: 'var(--color-danger)', flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
          <p style={{ fontFamily: 'var(--font-sans)', fontSize: '14px', color: '#7d1c18', margin: 0 }}>
            {errors.date || errors.time}
          </p>
        </div>
      )}

      {/* Date */}
      <div>
        <label htmlFor="pref-date" style={{ display: 'block', fontFamily: 'var(--font-sans)',
          fontWeight: 500, fontSize: '14px', color: 'var(--color-charcoal)', marginBottom: '6px' }}>
          Preferred date{' '}
          <span style={{ color: 'var(--color-text-secondary)', fontWeight: 400 }}>(optional)</span>
        </label>
        <input
          id="pref-date" type="date" value={date} min={todayISO()}
          onChange={e => {
            setDate(e.target.value)
            if (!e.target.value) { setTime(''); setFromTime(''); setToTime('') }
          }}
          className="input" style={{ width: '100%', maxWidth: '320px' }}
        />
        {date && (
          <p style={{ fontFamily: 'var(--font-sans)', fontSize: '12px',
            color: 'var(--color-text-secondary)', margin: '4px 0 0 0' }}>
            {new Date(date + 'T00:00:00').toLocaleDateString('en-IN', {
              weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
            })}
          </p>
        )}
      </div>

      {/* Time section */}
      <div>
        {/* Header: label + toggle buttons */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
          <p style={{ fontFamily: 'var(--font-sans)', fontWeight: 500, fontSize: '14px',
            color: 'var(--color-charcoal)', margin: 0 }}>
            Preferred time{' '}
            <span style={{ color: 'var(--color-text-secondary)', fontWeight: 400 }}>(optional)</span>
          </p>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button type="button" onClick={switchToSlot} style={{
              height: '30px', padding: '0 12px', borderRadius: '6px',
              fontSize: '12px', fontWeight: 600, fontFamily: 'var(--font-sans)',
              cursor: 'pointer', border: '1.5px solid', transition: 'all 0.15s',
              borderColor: !customMode ? 'var(--color-forest)' : 'var(--color-sage)',
              backgroundColor: !customMode ? 'var(--color-forest)' : 'var(--color-ivory)',
              color: !customMode ? '#ffffff' : 'var(--color-text-secondary)',
            }}>
              30-min slots
            </button>
            <button type="button" onClick={switchToCustom} style={{
              height: '30px', padding: '0 10px', borderRadius: '6px',
              fontSize: '12px', fontWeight: 600, fontFamily: 'var(--font-sans)',
              cursor: 'pointer', border: '1.5px solid', transition: 'all 0.15s',
              display: 'flex', alignItems: 'center', gap: '5px',
              borderColor: customMode ? 'var(--color-forest)' : 'var(--color-sage)',
              backgroundColor: customMode ? 'var(--color-forest)' : 'var(--color-ivory)',
              color: customMode ? '#ffffff' : 'var(--color-text-secondary)',
            }}>
              <Clock size={13} aria-hidden="true" /> Custom range
            </button>
          </div>
        </div>

        {/* ── Custom time range ── */}
        {customMode && (
          <div style={{ padding: '16px', backgroundColor: 'var(--color-cream)',
            border: '1px solid var(--color-sage)', borderRadius: '10px' }}>
            <p style={{ fontFamily: 'var(--font-sans)', fontSize: '13px',
              color: 'var(--color-text-secondary)', margin: '0 0 14px 0' }}>
              Set a custom start and end time for any duration (e.g. 20 min, 40 min).
            </p>
            <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <div>
                <label htmlFor="time-from" style={{ display: 'block', fontFamily: 'var(--font-sans)',
                  fontSize: '13px', fontWeight: 500, color: 'var(--color-charcoal)', marginBottom: '4px' }}>
                  From
                </label>
                <input id="time-from" type="time" value={fromTime} min="09:00" max="17:00"
                  onChange={e => handleFromChange(e.target.value)}
                  className="input" style={{ width: '140px' }} />
              </div>

              <span style={{ paddingBottom: '8px', fontSize: '20px', color: 'var(--color-text-secondary)' }}>→</span>

              <div>
                <label htmlFor="time-to" style={{ display: 'block', fontFamily: 'var(--font-sans)',
                  fontSize: '13px', fontWeight: 500, color: 'var(--color-charcoal)', marginBottom: '4px' }}>
                  To
                </label>
                <input id="time-to" type="time" value={toTime} min={fromTime || '09:00'} max="17:00"
                  onChange={e => handleToChange(e.target.value)}
                  className="input" style={{ width: '140px' }} />
              </div>

              {durationMins > 0 && (
                <div style={{ paddingBottom: '6px' }}>
                  <span style={{ display: 'inline-block', padding: '4px 14px',
                    backgroundColor: 'var(--color-forest)', color: '#fff',
                    borderRadius: '20px', fontFamily: 'var(--font-sans)',
                    fontSize: '13px', fontWeight: 600 }}>
                    {durationMins} min
                  </span>
                </div>
              )}
            </div>

            {fromTime && toTime && fromTime >= toTime && (
              <p style={{ fontFamily: 'var(--font-sans)', fontSize: '12px',
                color: 'var(--color-danger)', margin: '10px 0 0 0' }}>
                End time must be after start time.
              </p>
            )}

            {durationMins > 0 && (
              <p style={{ fontFamily: 'var(--font-sans)', fontSize: '12px',
                color: 'var(--color-text-secondary)', margin: '10px 0 0 0' }}>
                Preferred slot: <strong>{fmt(fromTime)}</strong> – <strong>{fmt(toTime)}</strong> ({durationMins} min).
                The authority must still approve.
              </p>
            )}
          </div>
        )}

        {/* ── 30-min slot grid ── */}
        {!customMode && (
          <>
            {!date ? (
              <p style={{ fontFamily: 'var(--font-sans)', fontSize: '13px',
                color: 'var(--color-text-secondary)', margin: 0 }}>
                Select a date first to see available slots.
              </p>
            ) : loadingSlots ? (
              <p style={{ fontFamily: 'var(--font-sans)', fontSize: '13px',
                color: 'var(--color-text-secondary)', margin: 0 }}>
                Checking availability…
              </p>
            ) : (
              <>
                <div role="radiogroup" aria-label="Preferred time slot"
                  style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
                  {SLOTS.map(slot => {
                    const selected = slot === time
                    const booked   = bookedSlots.has(slot)
                    const disabled = booked && !selected
                    return (
                      <button key={slot} type="button" role="radio" aria-checked={selected}
                        disabled={disabled} title={booked ? 'Already booked' : undefined}
                        onClick={() => { if (!disabled) setTime(selected ? '' : slot) }}
                        style={{
                          height: '44px', display: 'flex', flexDirection: 'column',
                          alignItems: 'center', justifyContent: 'center', gap: '1px',
                          fontFamily: 'var(--font-sans)', fontSize: '12px',
                          fontWeight: selected ? 700 : 500, borderRadius: '6px',
                          border: `1.5px solid ${selected ? 'var(--color-forest)' : booked ? '#f5c6c4' : 'var(--color-sage)'}`,
                          backgroundColor: selected ? 'var(--color-forest)' : booked ? '#fce8e6' : 'var(--color-ivory)',
                          color: selected ? '#ffffff' : booked ? '#a04040' : 'var(--color-charcoal)',
                          cursor: disabled ? 'not-allowed' : 'pointer',
                          opacity: disabled ? 0.75 : 1, transition: 'all 0.15s',
                        }}
                        onMouseEnter={e => { if (!disabled && !selected) e.currentTarget.style.backgroundColor = 'var(--color-sage)' }}
                        onMouseLeave={e => { if (!disabled && !selected) e.currentTarget.style.backgroundColor = booked ? '#fce8e6' : 'var(--color-ivory)' }}
                        onFocus={e => { if (!disabled) e.currentTarget.style.outline = '2px solid var(--color-emerald)' }}
                        onBlur={e  => { e.currentTarget.style.outline = 'none' }}
                      >
                        <span>{fmt(slot)}</span>
                        {booked && <span style={{ fontSize: '10px', fontWeight: 600, lineHeight: 1 }}>Booked</span>}
                      </button>
                    )
                  })}
                </div>

                <div style={{ display: 'flex', gap: '16px', marginTop: '10px', flexWrap: 'wrap' }}>
                  {[
                    { color: 'var(--color-forest)',   bg: 'var(--color-forest)',  label: 'Selected'       },
                    { color: 'var(--color-charcoal)',  bg: 'var(--color-ivory)',   label: 'Available'      },
                    { color: '#a04040',                bg: '#fce8e6',             label: 'Already booked' },
                  ].map(item => (
                    <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ width: '10px', height: '10px', borderRadius: '2px',
                        backgroundColor: item.bg, border: `1px solid ${item.color}`,
                        display: 'inline-block', flexShrink: 0 }} />
                      <span style={{ fontFamily: 'var(--font-sans)', fontSize: '11px',
                        color: 'var(--color-text-secondary)' }}>{item.label}</span>
                    </div>
                  ))}
                </div>

                {date && time && !bookedSlots.has(time) && (
                  <p style={{ fontFamily: 'var(--font-sans)', fontSize: '12px',
                    color: 'var(--color-text-secondary)', marginTop: '8px' }}>
                    This is a preferred slot — the authority must still approve.
                  </p>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  )
}
