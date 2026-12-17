import { useRef, useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, AlertCircle, ChevronLeft, ChevronRight, Clock, LayoutGrid, List } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import Button from '../components/ui/Button'
import { AUTHORITIES, MOCK_REQUESTER, canBook } from '../data/bookingSeeds'
import { submitAppointment, type BookingDraft } from '../data/bookingApi'
import AccessDenied from './AccessDenied'
import { useSessionManager } from '../components/session/SessionManager'
import { api } from '../services/apiClient'

// ─── Revised booking flow ─────────────────────────────────────────────────────
const STEP_LABELS = ['Appointment with', 'Authority', 'Date and time', 'Reason'] as const
const STEP_COUNT = STEP_LABELS.length

type BookingCategory = 'management' | 'university' | 'egov' | 'institute' | 'department'

interface CategoryOption {
  key:         BookingCategory
  label:       string
  sublabel:    string
  initials:    string
  comingSoon?: boolean
}

const CATEGORY_OPTIONS: CategoryOption[] = [
  {
    key: 'management',
    label: 'Management Office',
    sublabel: 'President & Vice Presidents',
    initials: 'MO',
    comingSoon: false,
  },
  {
    key: 'university',
    label: 'University Office',
    sublabel: 'Registrar, Pro VC & Provost',
    initials: 'UO',
    comingSoon: false,
  },
  {
    key: 'egov',
    label: 'E-Governance Cell',
    sublabel: 'MIS, University Portal & Administrative systems',
    initials: 'EG',
    comingSoon: false,
  },
  {
    key: 'institute',
    label: 'Institute',
    sublabel: 'Constituent institutes & colleges',
    initials: 'IN',
    comingSoon: true,
  },
  {
    key: 'department',
    label: 'Department',
    sublabel: 'Academic and administrative departments',
    initials: 'DP',
    comingSoon: true,
  },
]

interface AuthorityOption {
  key:         string
  label:       string
  sublabel:    string
  initials:    string
  authorityId: string
  image?:      string   // path to photo in /images/
}

const MANAGEMENT_AUTHORITIES: AuthorityOption[] = [
  { key: 'auth-pres',  label: 'Dr. Devanshu Patel',      sublabel: 'President',      initials: 'DP', authorityId: 'auth-pres',  image: '/images/Devanshu sir.png'   },
  { key: 'auth-vp-pp', label: 'Dr. Parul Patel',         sublabel: 'Vice President', initials: 'PP', authorityId: 'auth-vp-pp', image: '/images/Parul Mam.png'      },
  { key: 'auth-vp-kp', label: 'Dr. Komal Patel',         sublabel: 'Vice President', initials: 'KP', authorityId: 'auth-vp-kp', image: '/images/Komal Mam.png'      },
  { key: 'auth-vp-gp', label: 'Dr. Geetika Madan Patel', sublabel: 'Vice President', initials: 'GP', authorityId: 'auth-vp-gp', image: '/images/Geetika Mam (1).png' },
]

const UNIVERSITY_AUTHORITIES: AuthorityOption[] = [
  { key: 'auth-uo-mp', label: 'Dr. Manish Pandya',       sublabel: 'Registrar', initials: 'MP', authorityId: 'auth-uo-mp' },
  { key: 'auth-uo-ks', label: 'Dr. Kunjal Sinha',        sublabel: 'Pro VC',    initials: 'KS', authorityId: 'auth-uo-ks' },
  { key: 'auth-uo-km', label: 'Dr. K N Madhusoodanan',   sublabel: 'Provost',   initials: 'KM', authorityId: 'auth-uo-km' },
]

const EGOV_AUTHORITIES: AuthorityOption[] = [
  { key: 'auth-ss', label: 'Ms. Shivendra Singh Chauhan', sublabel: 'Academic Affairs', initials: 'SS', authorityId: 'auth-ss' },
  { key: 'auth-ap', label: 'Ms. Jaimeel Shah',            sublabel: 'Human Resources',  initials: 'JS', authorityId: 'auth-ap' },
]

const CATEGORY_AUTHORITIES: Partial<Record<BookingCategory, AuthorityOption[]>> = {
  management: MANAGEMENT_AUTHORITIES,
  university: UNIVERSITY_AUTHORITIES,
  egov:       EGOV_AUTHORITIES,
}

function fmtTime(hhmm: string): string {
  if (!hhmm) return ''
  if (hhmm.includes('-')) {
    const [a, b] = hhmm.split('-')
    return `${fmtTime(a)} – ${fmtTime(b)}`
  }
  const [h, m] = hhmm.split(':').map(Number)
  const suf = h >= 12 ? 'PM' : 'AM'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${String(m).padStart(2, '0')} ${suf}`
}

function parseTimeMinutes(raw: string): number | null {
  const m = /^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i.exec(raw.trim())
  if (!m) return null
  let h = Number(m[1])
  const min = Number(m[2])
  const mer = m[3]?.toUpperCase()
  if (mer === 'PM' && h < 12) h += 12
  if (mer === 'AM' && h === 12) h = 0
  if (h < 0 || h > 23 || min < 0 || min > 59) return null
  return h * 60 + min
}

function intervalsOverlap(a: string, b: string, defaultDuration = 30): boolean {
  const toInterval = (val: string): [number, number] | null => {
    const trimmed = val.trim()
    if (!trimmed) return null
    if (trimmed.includes('-')) {
      const [startStr, endStr] = trimmed.split('-')
      const s = parseTimeMinutes(startStr ?? '')
      const e = parseTimeMinutes(endStr ?? '')
      if (s === null || e === null || e <= s) return null
      return [s, e]
    }
    const s = parseTimeMinutes(trimmed)
    if (s === null) return null
    return [s, s + defaultDuration]
  }
  const ia = toInterval(a)
  const ib = toInterval(b)
  if (!ia || !ib) return false
  return ia[0] < ib[1] && ib[0] < ia[1]
}

function todayISO(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// 30-minute time slots for the inline slot grid
const TIME_SLOTS: string[] = []
for (let h = 9; h < 17; h++) {
  TIME_SLOTS.push(`${String(h).padStart(2, '0')}:00`)
  TIME_SLOTS.push(`${String(h).padStart(2, '0')}:30`)
}

export default function BookAppointmentNew() {
  const navigate = useNavigate()
  const { registerDraftAutosave } = useSessionManager()

  if (!canBook(MOCK_REQUESTER.role)) return <AccessDenied />

  const [step, setStep] = useState(1)
  const [category, setCategory] = useState<BookingCategory | ''>('')
  const [authorityKey, setAuthorityKey] = useState('')
  const [authorityView, setAuthorityView] = useState<'card' | 'list'>('card')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [subject, setSubject] = useState('')
  const [description, setDescription] = useState('')
  const [mode, setMode] = useState<'physical' | 'online'>('physical')

  // Custom time range (From → To) toggle for step 3
  const [customTimeMode, setCustomTimeMode] = useState(false)
  const [fromTime, setFromTime] = useState('')
  const [toTime, setToTime]     = useState('')
  const [bookedSlots, setBookedSlots] = useState<string[]>([])
  const [loadingSlots, setLoadingSlots] = useState(false)

  function applyTimeRange(f: string, t: string) {
    if (f && t && f < t) setTime(`${f}-${t}`)
    else setTime('')
    setErrors({})
  }
  function handleFromChange(val: string) { setFromTime(val); applyTimeRange(val, toTime)   }
  function handleToChange(val: string)   { setToTime(val);   applyTimeRange(fromTime, val) }
  function switchToSlotMode()   { setCustomTimeMode(false); setFromTime(''); setToTime(''); setTime(''); setErrors({}) }
  function switchToCustomMode() { setCustomTimeMode(true);  setTime(''); setErrors({}) }

  const timeDurationMins = (() => {
    if (!fromTime || !toTime || fromTime >= toTime) return 0
    const [fh, fm] = fromTime.split(':').map(Number)
    const [th, tm] = toTime.split(':').map(Number)
    return (th * 60 + tm) - (fh * 60 + fm)
  })()

  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [draftRestored, setDraftRestored] = useState(false)
  const idempotencyKey = useRef(crypto.randomUUID())

  // Check if form has unsaved modifications
  const isDirty = Boolean(category || authorityKey || date || time || subject || description)

  // Passive autosave function — never extends server session idle timer
  const saveDraftPassive = useCallback(async () => {
    try {
      await api.post('/appointments/draft', {
        draft: { category, authorityKey, optionKey: authorityKey, date, time, subject, description, mode, step },
      }, { passive: true })
    } catch { /* best effort */ }
  }, [category, authorityKey, date, time, subject, description, mode, step])

  // 1. Autosave when warning dialog opens if form has unsaved changes
  useEffect(() => {
    return registerDraftAutosave(() => {
      if (isDirty) {
        return saveDraftPassive()
      }
    })
  }, [registerDraftAutosave, isDirty, saveDraftPassive])

  // 2. Autosave every 20 seconds while the form is dirty
  useEffect(() => {
    if (!isDirty) return
    const interval = setInterval(() => {
      saveDraftPassive()
    }, 20_000)
    return () => clearInterval(interval)
  }, [isDirty, saveDraftPassive])

  // 3. Resume draft on mount (e.g. after login redirect with next)
  useEffect(() => {
    let mounted = true
    api.get<{ draft?: { category?: BookingCategory | 'president'; authorityKey?: string; optionKey?: string; date?: string; time?: string; subject?: string; description?: string; mode?: 'physical' | 'online'; step?: number } | null }>('/appointments/draft')
      .then(res => {
        if (!mounted || !res?.draft) return
        const d = res.draft
        if (d.category || d.authorityKey || d.optionKey || d.subject || d.description || d.date) {
          if (d.category) {
            setCategory(d.category === 'president' ? 'management' : d.category)
          } else if (d.optionKey) {
            setCategory('egov')
          }
          if (d.authorityKey) {
            setAuthorityKey(d.authorityKey)
          } else if (d.optionKey && d.optionKey !== 'department') {
            setAuthorityKey(d.optionKey)
          }
          if (d.date) setDate(d.date)
          if (d.time) {
            setTime(d.time)
            if (d.time.includes('-')) {
              const [f, t] = d.time.split('-')
              setCustomTimeMode(true)
              setFromTime(f ?? '')
              setToTime(t ?? '')
            }
          }
          if (d.subject) setSubject(d.subject)
          if (d.description) setDescription(d.description)
          if (d.mode) setMode(d.mode)
          if (d.step && d.step >= 1 && d.step <= STEP_COUNT) setStep(d.step)
          setDraftRestored(true)
        }
      })
      .catch(() => { /* ok */ })

    return () => { mounted = false }
  }, [])

  const activeAuthorityList = category ? (CATEGORY_AUTHORITIES[category] ?? []) : []
  const isActiveCategory = Boolean(category && CATEGORY_AUTHORITIES[category])
  const supportsCardView = category === 'management' || category === 'university'
  const effectiveAuthorityView: 'card' | 'list' = supportsCardView ? authorityView : 'list'
  const selectedAuthority = activeAuthorityList.find(o => o.key === authorityKey)
  const authority = AUTHORITIES.find(a => a.id === selectedAuthority?.authorityId)
  const withLabel = selectedAuthority?.label ?? 'the authority'

  // Fetch already-booked slots for the selected authority + date
  useEffect(() => {
    const authorityId = authority?.id
    if (!date || !authorityId || !import.meta.env.VITE_API_BASE_URL) {
      setBookedSlots([])
      return
    }
    let cancelled = false
    setLoadingSlots(true)
    api.get<{ bookedSlots: string[] }>(
      `/appointments/slots?authorityId=${encodeURIComponent(authorityId)}&date=${encodeURIComponent(date)}`,
    )
      .then(res => {
        if (cancelled) return
        const slots = Array.isArray(res?.bookedSlots) ? res.bookedSlots : []
        setBookedSlots(slots)
        setTime(prev => (prev && slots.some(b => intervalsOverlap(prev, b)) ? '' : prev))
      })
      .catch(() => {
        if (!cancelled) setBookedSlots([])
      })
      .finally(() => {
        if (!cancelled) setLoadingSlots(false)
      })
    return () => { cancelled = true }
  }, [authority?.id, date])

  const customRangeConflict = Boolean(
    customTimeMode && fromTime && toTime && fromTime < toTime &&
    bookedSlots.some(b => intervalsOverlap(`${fromTime}-${toTime}`, b)),
  )

  function validate(current: number): boolean {
    const e: Record<string, string> = {}
    if (current === 1) {
      if (!category) e.category = 'Select who the appointment is with.'
    }
    if (current === 2) {
      if (isActiveCategory) {
        if (!authorityKey) e.authority = 'Select an authority.'
      } else {
        e.authority = `Appointments for ${category === 'institute' ? 'Institute' : 'Department'} are coming soon.`
      }
    }
    if (current === 3) {
      if (date && !time) e.time = 'Select a time, or clear the date to let the authority propose one.'
      if (time && !date) e.date = 'Select a date, or clear the time to let the authority propose one.'
      if (customRangeConflict) {
        e.time = 'Selected time overlaps an already booked slot. Choose another time.'
      } else if (time && bookedSlots.some(b => intervalsOverlap(time, b))) {
        e.time = 'This time slot is already booked. Choose another slot.'
      }
    }
    if (current === 4) {
      if (!subject.trim()) e.subject = 'Enter a short subject.'
      if (!description.trim()) e.description = 'Describe the reason for the appointment.'
    }
    setErrors(e)
    return Object.keys(e).length === 0
  }

  function next() {
    if (!validate(step)) return
    setErrors({})
    if (step < STEP_COUNT) setStep(s => s + 1)
    else handleSubmit()
  }
  function back() {
    setErrors({})
    setStep(s => Math.max(1, s - 1))
  }

  async function handleSubmit() {
    if (!authority) return
    setSubmitError('')
    setSubmitting(true)

    const typeId = authority.typeIds[0] ?? 'general'
    const draft: BookingDraft = {
      id: 'new',
      status: 'draft',
      typeId,
      purposeId: '',
      authorityId: authority.id,
      autoAssigned: false,
      date,
      time,
      subject: subject.trim(),
      description: description.trim(),
      mode,
      locationId: '',
      participantCount: null,
      supportingReference: '',
      documents: [],
      createdAt: '',
      updatedAt: '',
    }

    try {
      const record = await submitAppointment(draft, idempotencyKey.current)
      // Clear autosaved draft on submission
      api.del('/appointments/draft', { passive: true }).catch(() => { /* ok */ })
      navigate(`/book/confirmation/${record.id}`, { replace: true })
    } catch (err: unknown) {
      const apiErr = err as { message?: string }
      setSubmitError(apiErr.message || 'Something went wrong. Try again.')
      setSubmitting(false)
    }
  }

  return (
    <div style={{ maxWidth: '720px' }}>
      <PageHeader title="Book appointment" description={`Step ${step} of ${STEP_COUNT}: ${STEP_LABELS[step - 1]}`} />

      {/* Draft restoration banner */}
      {draftRestored && (
        <div
          role="status"
          style={{
            fontFamily: 'var(--font-sans)',
            fontSize: '14px',
            color: '#166534',
            backgroundColor: '#f0fdf4',
            border: '1px solid #bbf7d0',
            borderRadius: 'var(--radius-md)',
            padding: '0.75rem 1rem',
            marginBottom: 'var(--space-4)',
            lineHeight: 1.5,
          }}
        >
          Your draft was restored.
        </div>
      )}

      {/* Stepper */}
      <ol style={{ display: 'flex', gap: 'var(--space-2)', listStyle: 'none', margin: '0 0 var(--space-6) 0', padding: 0, flexWrap: 'wrap' }}>
        {STEP_LABELS.map((label, i) => {
          const n = i + 1
          const done = n < step
          const active = n === step
          return (
            <li key={label} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <span aria-hidden="true" style={{ width: '28px', height: '28px', borderRadius: '50%',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontFamily: 'var(--font-sans)', fontSize: 'var(--text-xs)', fontWeight: 700,
                backgroundColor: active ? 'var(--color-forest)' : done ? 'var(--color-emerald)' : 'var(--color-sage)',
                color: active || done ? '#ffffff' : 'var(--color-text-secondary)' }}>
                {done ? <Check size={14} aria-hidden="true" /> : n}
              </span>
              <span style={{ fontFamily: 'var(--font-sans)', fontSize: 'var(--text-sm)',
                fontWeight: active ? 600 : 500, color: active ? 'var(--color-charcoal)' : 'var(--color-text-secondary)' }}>
                {label}
              </span>
              {n < STEP_COUNT && <span aria-hidden="true" style={{ width: '16px', height: '1px', backgroundColor: 'var(--color-sage)' }} />}
            </li>
          )
        })}
      </ol>

      <div className="card" style={{ padding: 'var(--space-6)' }}>
        {submitError && (
          <div role="alert" style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', padding: '10px 14px',
            backgroundColor: '#fce8e6', border: '1px solid #f5c6c4', borderRadius: 'var(--radius-md)', marginBottom: 'var(--space-5)' }}>
            <AlertCircle size={15} style={{ color: 'var(--color-danger)', flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
            <p style={{ fontFamily: 'var(--font-sans)', fontSize: 'var(--text-sm)', color: '#7d1c18', margin: 0 }}>{submitError}</p>
          </div>
        )}

        {/* ── Step 1: Appointment with (Management Office, University Office, E-Governance Cell, Institute, Department) ── */}
        {step === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            <span style={labelStyle}>Appointment with<span style={reqStyle}> *</span></span>
            <div role="radiogroup" aria-label="Appointment with" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              {CATEGORY_OPTIONS.map(opt => {
                const selected = opt.key === category
                return (
                  <button
                    key={opt.key}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => {
                      if (opt.key !== category) {
                        setAuthorityKey('')
                      }
                      setAuthorityView('card')
                      setCategory(opt.key)
                      setErrors({})
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 'var(--space-3)',
                      textAlign: 'left',
                      padding: '14px',
                      borderRadius: 'var(--radius-md)',
                      cursor: 'pointer',
                      border: `1.5px solid ${selected ? 'var(--color-forest)' : 'var(--color-sage)'}`,
                      backgroundColor: selected ? 'rgb(7 59 53 / 0.04)' : 'var(--color-ivory)',
                      transition: 'border-color 0.15s ease, background-color 0.15s ease',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', minWidth: 0 }}>
                      <span
                        aria-hidden="true"
                        style={{
                          width: '40px',
                          height: '40px',
                          borderRadius: '50%',
                          flexShrink: 0,
                          backgroundColor: selected ? 'var(--color-forest)' : 'var(--color-sage)',
                          color: selected ? '#ffffff' : 'var(--color-charcoal)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontFamily: 'var(--font-sans)',
                          fontWeight: 700,
                          fontSize: 'var(--text-sm)',
                          transition: 'background-color 0.15s ease, color 0.15s ease',
                        }}
                      >
                        {opt.initials}
                      </span>
                      <span style={{ minWidth: 0 }}>
                        <span style={{ display: 'block', fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: 'var(--text-base)', color: 'var(--color-charcoal)' }}>
                          {opt.label}
                        </span>
                        <span style={{ display: 'block', fontFamily: 'var(--font-sans)', fontSize: 'var(--text-xs)', color: 'var(--color-text-secondary)', marginTop: '2px' }}>
                          {opt.sublabel}
                        </span>
                      </span>
                    </div>

                    {opt.comingSoon && (
                      <span
                        style={{
                          flexShrink: 0,
                          fontFamily: 'var(--font-sans)',
                          fontSize: '11px',
                          fontWeight: 600,
                          letterSpacing: '0.03em',
                          textTransform: 'uppercase',
                          padding: '3px 8px',
                          borderRadius: '9999px',
                          backgroundColor: '#fef3c7',
                          color: '#92400e',
                          border: '1px solid #fde68a',
                        }}
                      >
                        Coming soon
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
            {errors.category && <p style={errStyle}>{errors.category}</p>}
          </div>
        )}

        {/* ── Step 2: Authority ── */}
        {step === 2 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            {isActiveCategory ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
                  <span style={{ ...labelStyle, marginBottom: 0 }}>Select authority<span style={reqStyle}> *</span></span>
                  {supportsCardView && (
                    <div
                      role="group"
                      aria-label="Authority view layout"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '2px',
                        padding: '3px',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--color-sage)',
                        backgroundColor: 'var(--color-cream)',
                      }}
                    >
                      <button
                        type="button"
                        aria-pressed={authorityView === 'card'}
                        onClick={() => setAuthorityView('card')}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '5px 10px',
                          borderRadius: 'calc(var(--radius-md) - 2px)',
                          border: 'none',
                          cursor: 'pointer',
                          fontFamily: 'var(--font-sans)',
                          fontSize: '12px',
                          fontWeight: 600,
                          backgroundColor: authorityView === 'card' ? 'var(--color-forest)' : 'transparent',
                          color: authorityView === 'card' ? '#ffffff' : 'var(--color-text-secondary)',
                          transition: 'background-color 0.15s ease, color 0.15s ease',
                        }}
                      >
                        <LayoutGrid size={13} aria-hidden="true" />
                        Card
                      </button>
                      <button
                        type="button"
                        aria-pressed={authorityView === 'list'}
                        onClick={() => setAuthorityView('list')}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '5px 10px',
                          borderRadius: 'calc(var(--radius-md) - 2px)',
                          border: 'none',
                          cursor: 'pointer',
                          fontFamily: 'var(--font-sans)',
                          fontSize: '12px',
                          fontWeight: 600,
                          backgroundColor: authorityView === 'list' ? 'var(--color-forest)' : 'transparent',
                          color: authorityView === 'list' ? '#ffffff' : 'var(--color-text-secondary)',
                          transition: 'background-color 0.15s ease, color 0.15s ease',
                        }}
                      >
                        <List size={13} aria-hidden="true" />
                        List
                      </button>
                    </div>
                  )}
                </div>

                {effectiveAuthorityView === 'card' ? (
                  <div
                    role="radiogroup"
                    aria-label="Select authority"
                    style={{
                      display: 'grid',
                      gridTemplateColumns: activeAuthorityList.length === 3
                        ? 'repeat(auto-fit, minmax(195px, 1fr))'
                        : 'repeat(auto-fit, minmax(240px, 1fr))',
                      gap: 'var(--space-3)',
                    }}
                  >
                    {activeAuthorityList.map(opt => {
                      const selected = opt.key === authorityKey
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => {
                            setAuthorityKey(opt.key)
                            setErrors({})
                          }}
                          style={{
                            position: 'relative',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            textAlign: 'center',
                            gap: '10px',
                            padding: '22px 16px',
                            borderRadius: 'var(--radius-md)',
                            cursor: 'pointer',
                            minWidth: 0,
                            border: `1.5px solid ${selected ? 'var(--color-forest)' : 'var(--color-sage)'}`,
                            backgroundColor: selected ? 'rgb(7 59 53 / 0.04)' : 'var(--color-ivory)',
                            boxShadow: selected ? '0 2px 10px rgb(7 59 53 / 0.08)' : '0 1px 2px rgb(23 37 34 / 0.03)',
                            transition: 'border-color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease',
                          }}
                        >
                          <span
                            aria-hidden="true"
                            style={{
                              position: 'absolute',
                              top: '12px',
                              right: '12px',
                              width: '18px',
                              height: '18px',
                              borderRadius: '50%',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              border: `1.5px solid ${selected ? 'var(--color-forest)' : 'var(--color-sage)'}`,
                              backgroundColor: selected ? 'var(--color-forest)' : 'transparent',
                              color: '#ffffff',
                              transition: 'border-color 0.15s ease, background-color 0.15s ease',
                            }}
                          >
                            {selected && <Check size={11} strokeWidth={3} />}
                          </span>

                          <span
                            aria-hidden="true"
                            style={{
                              width: '52px',
                              height: '52px',
                              borderRadius: '50%',
                              flexShrink: 0,
                              backgroundColor: selected ? 'var(--color-forest)' : 'var(--color-sage)',
                              color: selected ? '#ffffff' : 'var(--color-charcoal)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontFamily: 'var(--font-sans)',
                              fontWeight: 700,
                              fontSize: '15px',
                              letterSpacing: '0.02em',
                              transition: 'background-color 0.15s ease, color 0.15s ease',
                              overflow: 'hidden',
                            }}
                          >
                            {opt.image
                              ? <img src={opt.image} alt={opt.label} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                              : opt.initials}
                          </span>

                          <span style={{ minWidth: 0, width: '100%' }}>
                            <span
                              style={{
                                display: 'block',
                                fontFamily: 'var(--font-sans)',
                                fontWeight: 600,
                                fontSize: '15px',
                                lineHeight: 1.35,
                                color: 'var(--color-charcoal)',
                                wordBreak: 'break-word',
                              }}
                            >
                              {opt.label}
                            </span>
                            <span
                              style={{
                                display: 'inline-block',
                                marginTop: '6px',
                                padding: '2px 10px',
                                borderRadius: '9999px',
                                fontFamily: 'var(--font-sans)',
                                fontSize: '12px',
                                fontWeight: 500,
                                backgroundColor: selected ? 'rgb(7 59 53 / 0.1)' : 'var(--color-cream)',
                                color: selected ? 'var(--color-forest)' : 'var(--color-text-secondary)',
                                border: `1px solid ${selected ? 'rgb(7 59 53 / 0.2)' : 'var(--color-sage)'}`,
                              }}
                            >
                              {opt.sublabel}
                            </span>
                          </span>
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <div role="radiogroup" aria-label="Select authority" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                    {activeAuthorityList.map(opt => {
                      const selected = opt.key === authorityKey
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => {
                            setAuthorityKey(opt.key)
                            setErrors({})
                          }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 'var(--space-3)',
                            textAlign: 'left',
                            padding: '14px',
                            borderRadius: 'var(--radius-md)',
                            cursor: 'pointer',
                            border: `1.5px solid ${selected ? 'var(--color-forest)' : 'var(--color-sage)'}`,
                            backgroundColor: selected ? 'rgb(7 59 53 / 0.04)' : 'var(--color-ivory)',
                            transition: 'border-color 0.15s ease, background-color 0.15s ease',
                          }}
                        >
                          <span
                            aria-hidden="true"
                            style={{
                              width: '40px',
                              height: '40px',
                              borderRadius: '50%',
                              flexShrink: 0,
                              backgroundColor: selected ? 'var(--color-forest)' : 'var(--color-sage)',
                              color: selected ? '#ffffff' : 'var(--color-charcoal)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontFamily: 'var(--font-sans)',
                              fontWeight: 700,
                              fontSize: 'var(--text-sm)',
                              transition: 'background-color 0.15s ease, color 0.15s ease',
                              overflow: 'hidden',
                            }}
                          >
                            {opt.image
                              ? <img src={opt.image} alt={opt.label} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                              : opt.initials}
                          </span>
                          <span style={{ minWidth: 0 }}>
                            <span style={{ display: 'block', fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: 'var(--text-base)', color: 'var(--color-charcoal)' }}>
                              {opt.label}
                            </span>
                            <span style={{ display: 'block', fontFamily: 'var(--font-sans)', fontSize: 'var(--text-xs)', color: 'var(--color-text-secondary)', marginTop: '2px' }}>
                              {opt.sublabel}
                            </span>
                          </span>
                        </button>
                      )
                    })}
                  </div>
                )}
                {errors.authority && <p style={errStyle}>{errors.authority}</p>}
              </>
            ) : (
              /* Coming soon view for Institute or Department */
              <div
                style={{
                  padding: 'var(--space-6)',
                  textAlign: 'center',
                  backgroundColor: 'var(--color-ivory)',
                  border: '1px solid var(--color-sage)',
                  borderRadius: 'var(--radius-md)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 'var(--space-3)',
                }}
              >
                <div
                  style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '50%',
                    backgroundColor: '#fef3c7',
                    color: '#92400e',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Clock size={24} aria-hidden="true" />
                </div>
                <span
                  style={{
                    fontFamily: 'var(--font-sans)',
                    fontSize: '11px',
                    fontWeight: 700,
                    letterSpacing: '0.04em',
                    textTransform: 'uppercase',
                    padding: '3px 10px',
                    borderRadius: '9999px',
                    backgroundColor: '#fef3c7',
                    color: '#92400e',
                    border: '1px solid #fde68a',
                  }}
                >
                  Coming soon
                </span>
                <h3
                  style={{
                    fontFamily: 'var(--font-sans)',
                    fontSize: '18px',
                    fontWeight: 600,
                    color: 'var(--color-charcoal)',
                    margin: 0,
                  }}
                >
                  {category === 'institute' ? 'Institute' : 'Department'} appointments
                </h3>
                <p
                  style={{
                    fontFamily: 'var(--font-sans)',
                    fontSize: 'var(--text-sm)',
                    color: 'var(--color-text-secondary)',
                    margin: 0,
                    maxWidth: '440px',
                    lineHeight: 1.5,
                  }}
                >
                  Online appointment booking for {category === 'institute' ? 'Institute' : 'Department'} is currently coming soon. You can book an appointment with E-Governance Cell officers now.
                </p>
                <div style={{ marginTop: 'var(--space-2)' }}>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setCategory('egov')
                      setErrors({})
                    }}
                  >
                    Select E-Governance Cell
                  </Button>
                </div>
                {errors.authority && <p style={errStyle}>{errors.authority}</p>}
              </div>
            )}
          </div>
        )}

        {/* ── Step 3: Date and time (optional) ── */}
        {step === 3 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
            <div style={{ padding: '12px 14px', backgroundColor: 'var(--color-cream)', border: '1px solid var(--color-sage)', borderRadius: 'var(--radius-md)' }}>
              <p style={{ fontFamily: 'var(--font-sans)', fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)', margin: 0, lineHeight: 1.5 }}>
                Choosing a date and time is optional. Leave it blank and {withLabel} will propose a time when they review your request.
              </p>
            </div>

            <div>
              <label htmlFor="date" style={labelStyle}>Preferred date</label>
              <input id="date" type="date" className="input" value={date} min={todayISO()}
                aria-invalid={!!errors.date}
                onChange={e => { setDate(e.target.value); setErrors({}) }} />
              {date && (
                <p style={{ fontFamily: 'var(--font-sans)', fontSize: '12px', color: 'var(--color-text-secondary)', margin: '4px 0 0 0' }}>
                  {new Date(date + 'T00:00:00').toLocaleDateString('en-IN', {
                    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
                  })}
                </p>
              )}
              {errors.date && <p style={errStyle}>{errors.date}</p>}
            </div>

            {/* Time — toggle between 30-min slots and custom range */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                <span style={labelStyle}>Preferred time</span>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button type="button" onClick={switchToSlotMode} style={{
                    height: '30px', padding: '0 12px', borderRadius: '6px', fontSize: '12px',
                    fontWeight: 600, fontFamily: 'var(--font-sans)', cursor: 'pointer',
                    border: '1.5px solid', transition: 'all 0.15s',
                    borderColor: !customTimeMode ? 'var(--color-forest)' : 'var(--color-sage)',
                    backgroundColor: !customTimeMode ? 'var(--color-forest)' : 'var(--color-ivory)',
                    color: !customTimeMode ? '#ffffff' : 'var(--color-text-secondary)',
                  }}>30-min slots</button>
                  <button type="button" onClick={switchToCustomMode} style={{
                    height: '30px', padding: '0 10px', borderRadius: '6px', fontSize: '12px',
                    fontWeight: 600, fontFamily: 'var(--font-sans)', cursor: 'pointer',
                    border: '1.5px solid', transition: 'all 0.15s',
                    display: 'flex', alignItems: 'center', gap: '5px',
                    borderColor: customTimeMode ? 'var(--color-forest)' : 'var(--color-sage)',
                    backgroundColor: customTimeMode ? 'var(--color-forest)' : 'var(--color-ivory)',
                    color: customTimeMode ? '#ffffff' : 'var(--color-text-secondary)',
                  }}>
                    <Clock size={13} aria-hidden="true" /> Custom range
                  </button>
                </div>
              </div>

              {customTimeMode ? (
                <div style={{ padding: '14px', backgroundColor: 'var(--color-cream)',
                  border: '1px solid var(--color-sage)', borderRadius: '8px' }}>
                  <p style={{ fontFamily: 'var(--font-sans)', fontSize: '13px',
                    color: 'var(--color-text-secondary)', margin: '0 0 12px 0' }}>
                    Set a custom start and end time for any duration (e.g. 20 min, 40 min).
                  </p>
                  <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
                    <div>
                      <label htmlFor="book-from" style={{ display: 'block', fontFamily: 'var(--font-sans)',
                        fontSize: '13px', fontWeight: 500, color: 'var(--color-charcoal)', marginBottom: '4px' }}>From</label>
                      <input id="book-from" type="time" value={fromTime} min="09:00" max="17:00"
                        onChange={e => handleFromChange(e.target.value)}
                        className="input" style={{ width: '140px' }} />
                    </div>
                    <span style={{ paddingBottom: '7px', color: 'var(--color-text-secondary)', fontSize: '20px' }}>→</span>
                    <div>
                      <label htmlFor="book-to" style={{ display: 'block', fontFamily: 'var(--font-sans)',
                        fontSize: '13px', fontWeight: 500, color: 'var(--color-charcoal)', marginBottom: '4px' }}>To</label>
                      <input id="book-to" type="time" value={toTime} min={fromTime || '09:00'} max="17:00"
                        onChange={e => handleToChange(e.target.value)}
                        className="input" style={{ width: '140px' }} />
                    </div>
                    {timeDurationMins > 0 && (
                      <div style={{ paddingBottom: '5px' }}>
                        <span style={{ display: 'inline-block', padding: '4px 14px',
                          backgroundColor: 'var(--color-forest)', color: '#fff',
                          borderRadius: '20px', fontFamily: 'var(--font-sans)',
                          fontSize: '13px', fontWeight: 600 }}>{timeDurationMins} min</span>
                      </div>
                    )}
                  </div>
                  {fromTime && toTime && fromTime >= toTime && (
                    <p style={{ fontFamily: 'var(--font-sans)', fontSize: '12px',
                      color: 'var(--color-danger)', margin: '8px 0 0 0' }}>
                      End time must be after start time.
                    </p>
                  )}
                  {customRangeConflict && (
                    <p role="alert" style={{ fontFamily: 'var(--font-sans)', fontSize: '12px',
                      color: 'var(--color-danger)', margin: '8px 0 0 0', fontWeight: 500 }}>
                      This time overlaps an already booked slot for {withLabel}. Please choose another time.
                    </p>
                  )}
                  {date && bookedSlots.length > 0 && (
                    <p style={{ fontFamily: 'var(--font-sans)', fontSize: '12px',
                      color: '#a04040', margin: '8px 0 0 0' }}>
                      Already booked on this date: {bookedSlots.map(s => fmtTime(s)).join(', ')}
                    </p>
                  )}
                  {timeDurationMins > 0 && !customRangeConflict && (
                    <p style={{ fontFamily: 'var(--font-sans)', fontSize: '12px',
                      color: 'var(--color-text-secondary)', margin: '10px 0 0 0' }}>
                      Preferred slot: <strong>{fmtTime(fromTime)}</strong> – <strong>{fmtTime(toTime)}</strong> ({timeDurationMins} min).
                    </p>
                  )}
                  {errors.time && <p style={errStyle}>{errors.time}</p>}
                </div>
              ) : (
                <div>
                  {!date ? (
                    <p style={{ fontFamily: 'var(--font-sans)', fontSize: '13px',
                      color: 'var(--color-text-secondary)', margin: 0 }}>
                      Select a date first to choose a time slot.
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
                        {TIME_SLOTS.map(slot => {
                          const booked = bookedSlots.some(b => intervalsOverlap(slot, b))
                          const selected = slot === time && !booked
                          return (
                            <button key={slot} type="button" role="radio" aria-checked={selected}
                              disabled={booked}
                              title={booked ? 'Already booked' : undefined}
                              onClick={() => { if (!booked) { setTime(selected ? '' : slot); setErrors({}) } }}
                              style={{
                                height: '44px', display: 'flex', flexDirection: 'column',
                                alignItems: 'center', justifyContent: 'center', gap: '1px',
                                fontFamily: 'var(--font-sans)', fontSize: '12px',
                                fontWeight: selected ? 700 : 500, borderRadius: '6px',
                                border: `1.5px solid ${selected ? 'var(--color-forest)' : booked ? '#f5c6c4' : 'var(--color-sage)'}`,
                                backgroundColor: selected ? 'var(--color-forest)' : booked ? '#fce8e6' : 'var(--color-ivory)',
                                color: selected ? '#ffffff' : booked ? '#a04040' : 'var(--color-charcoal)',
                                cursor: booked ? 'not-allowed' : 'pointer',
                                opacity: booked ? 0.78 : 1,
                                transition: 'all 0.15s',
                              }}
                              onMouseEnter={e => { if (!booked && !selected) e.currentTarget.style.backgroundColor = 'var(--color-sage)' }}
                              onMouseLeave={e => { if (!booked && !selected) e.currentTarget.style.backgroundColor = booked ? '#fce8e6' : 'var(--color-ivory)' }}
                            >
                              <span>{fmtTime(slot)}</span>
                              {booked && <span style={{ fontSize: '10px', fontWeight: 600, lineHeight: 1 }}>Booked</span>}
                            </button>
                          )
                        })}
                      </div>

                      <div style={{ display: 'flex', gap: '16px', marginTop: '10px', flexWrap: 'wrap' }}>
                        {[
                          { color: 'var(--color-forest)',  bg: 'var(--color-forest)', label: 'Selected'       },
                          { color: 'var(--color-charcoal)', bg: 'var(--color-ivory)',  label: 'Available'      },
                          { color: '#a04040',               bg: '#fce8e6',             label: 'Already booked' },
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
                    </>
                  )}
                  {errors.time && <p style={errStyle}>{errors.time}</p>}
                </div>
              )}
            </div>

            {(date || time || fromTime || toTime) && (
              <button type="button" className="btn-ghost btn-sm" style={{ alignSelf: 'flex-start' }}
                onClick={() => { setDate(''); setTime(''); setFromTime(''); setToTime(''); setCustomTimeMode(false); setErrors({}) }}>
                Clear and let the authority propose a time
              </button>
            )}
          </div>
        )}

        {/* ── Step 4: Reason ── */}
        {step === 4 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
            <div>
              <label htmlFor="subject" style={labelStyle}>Subject<span style={reqStyle}> *</span></label>
              <input id="subject" type="text" className="input" value={subject} maxLength={120}
                placeholder="A short summary, for example: Project guidance"
                aria-invalid={!!errors.subject}
                onChange={e => { setSubject(e.target.value); setErrors({}) }} />
              {errors.subject && <p style={errStyle}>{errors.subject}</p>}
            </div>
            <div>
              <label htmlFor="reason" style={labelStyle}>Reason<span style={reqStyle}> *</span></label>
              <textarea id="reason" className="input" rows={5} value={description} maxLength={1000}
                placeholder="Describe the reason for the appointment."
                aria-invalid={!!errors.description}
                style={{ resize: 'vertical', lineHeight: 1.5 }}
                onChange={e => { setDescription(e.target.value); setErrors({}) }} />
              {errors.description && <p style={errStyle}>{errors.description}</p>}
            </div>

            {/* Meeting method (Online / Offline) dropdown */}
            <div>
              <label htmlFor="meeting-method" style={labelStyle}>Meeting method<span style={reqStyle}> *</span></label>
              <select
                id="meeting-method"
                className="input"
                value={mode}
                onChange={e => setMode(e.target.value as 'physical' | 'online')}
                style={{ width: '100%', cursor: 'pointer', backgroundColor: 'var(--color-ivory)' }}
              >
                <option value="physical">Offline (In-Person)</option>
                <option value="online">Online</option>
              </select>
              <p style={{ fontFamily: 'var(--font-sans)', fontSize: 'var(--text-xs)', color: 'var(--color-text-secondary)', margin: '6px 0 0 0' }}>
                {mode === 'physical'
                  ? 'In-person meeting at the authority\'s designated department office.'
                  : 'Online video meeting link will be shared once approved.'}
              </p>
            </div>

            {/* Summary */}
            <div style={{ padding: '12px 14px', backgroundColor: 'var(--color-bg)', border: '1px solid var(--color-sage)', borderRadius: 'var(--radius-md)' }}>
              <p style={{ fontFamily: 'var(--font-sans)', fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--color-text-secondary)', margin: '0 0 6px 0' }}>Summary</p>
              <p style={{ fontFamily: 'var(--font-sans)', fontSize: 'var(--text-sm)', color: 'var(--color-charcoal)', margin: 0, lineHeight: 1.6 }}>
                Appointment with <strong>{withLabel}</strong> ({mode === 'online' ? 'Online' : 'Offline / In-Person'}).{' '}
                {date && time ? <>Preferred {new Date(date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })} at {fmtTime(time)}.</> : 'Time to be proposed by the authority.'}
              </p>
            </div>
          </div>
        )}

        {/* Footer */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-3)',
          marginTop: 'var(--space-6)', paddingTop: 'var(--space-5)', borderTop: '1px solid var(--color-sage)' }}>
          <button type="button" className="btn-ghost btn-sm" onClick={() => navigate('/dashboard')}>Cancel</button>
          <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
            {step > 1 && (
              <Button variant="secondary" size="md" onClick={back} disabled={submitting}>
                <ChevronLeft size={16} aria-hidden="true" /> Back
              </Button>
            )}
            <Button
              variant="primary"
              size="md"
              onClick={next}
              loading={submitting}
              disabled={step === 2 && !isActiveCategory}
            >
              {step < STEP_COUNT ? <>Next <ChevronRight size={16} aria-hidden="true" /></> : 'Save appointment'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

const labelStyle: React.CSSProperties = {
  display: 'block', fontFamily: 'var(--font-sans)', fontWeight: 500, fontSize: 'var(--text-sm)',
  color: 'var(--color-charcoal)', marginBottom: '0.3rem',
}
const reqStyle: React.CSSProperties = { color: 'var(--color-danger)' }
const errStyle: React.CSSProperties = {
  fontFamily: 'var(--font-sans)', fontSize: 'var(--text-xs)', color: 'var(--color-danger)', margin: '0.3rem 0 0 0',
}
