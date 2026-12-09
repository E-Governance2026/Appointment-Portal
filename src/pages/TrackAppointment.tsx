import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, ArrowLeft, CheckCircle2, Calendar, Clock, Building2, User, Video, MapPin, Mail } from 'lucide-react'
import StatusBadge from '../components/common/StatusBadge'
import Logo from '../components/ui/Logo'
import { SEED_APPOINTMENTS, getStatusTimeline, dtoToRecord, type AppointmentRecord } from '../data/mockAppointments'
import { api } from '../services/apiClient'
import GoogleMeetCard from '../components/common/GoogleMeetCard'
import { getAppointmentMeetLink } from '../utils/googleMeet'
import { useAuthStore } from '../store/authStore'

// Under the real backend, tracking uses the public GET /track/:id endpoint
// (no sign-in required). Under mock it searches the seed by id.
const USE_BACKEND = !!(import.meta.env.VITE_API_BASE_URL)

// Real seeded appointment IDs from the database — used as quick-fill hints.
// Update these to reflect actual IDs present in Supabase.
const HINT_IDS = [
  'APT-2026-5977',
  'APT-2026-110301',
  'APT-2026-110302',
  'APT-2026-110303',
  'APT-2026-110304',
]

// ─── TrackAppointment Page ────────────────────────────────────────────────────
export default function TrackAppointment() {
  const navigate = useNavigate()
  const currentUser = useAuthStore(s => s.user)
  const [inputId, setInputId] = useState('')
  // Pre-fill email from logged-in user; otherwise blank
  const [inputEmail, setInputEmail] = useState(currentUser?.email ?? '')
  const [searched, setSearched] = useState(false)
  const [result, setResult] = useState<AppointmentRecord | null>(null)

  async function handleSearch() {
    const ref = inputId.trim()
    if (!ref) return
    if (USE_BACKEND) {
      const email = inputEmail.trim()
      if (!email) {
        // Show a validation message by marking searched with null result
        setResult(null)
        setSearched(true)
        return
      }
      try {
        const res = await api.get<{ appointment: Parameters<typeof dtoToRecord>[0] }>(
          `/track/${encodeURIComponent(ref)}?identifier=${encodeURIComponent(email)}`
        )
        setResult(dtoToRecord(res.appointment))
      } catch (err) {
        console.error('[TrackAppointment] lookup failed:', err)
        setResult(null)
      }
      setSearched(true)
      return
    }
    const found = SEED_APPOINTMENTS.find(
      (a: AppointmentRecord) => a.id.toLowerCase() === ref.toLowerCase()
    )
    setResult(found ?? null)
    setSearched(true)
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter') handleSearch()
  }

  const timeline = result ? getStatusTimeline(result.status, result.createdAt) : []

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-IN', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    })

  return (
    <div
      className="min-h-screen"
      style={{ backgroundColor: 'var(--color-bg)' }}
    >
      {/* Topbar */}
      <nav
        className="sticky top-0 z-50 border-b px-6 h-14 flex items-center justify-between"
        style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
      >
        <Logo size="sm" variant="light" />
        <button
          onClick={() => navigate('/login')}
          className="btn-primary text-xs py-1.5 px-3"
        >
          Login
        </button>
      </nav>

      <div className="max-w-2xl mx-auto px-6 py-12">
        {/* Back */}
        <button
          onClick={() => navigate('/')}
          className="flex items-center gap-1.5 text-xs mb-6 transition-colors"
          style={{ color: 'var(--color-text-muted)' }}
          onMouseEnter={e => (e.currentTarget.style.color = 'var(--color-text)')}
          onMouseLeave={e => (e.currentTarget.style.color = 'var(--color-text-muted)')}
        >
          <ArrowLeft size={14} /> Back to Home
        </button>

        {/* Search card */}
        <div className="card mb-5">
          <div className="text-center mb-5">
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center mx-auto mb-3"
              style={{ backgroundColor: 'rgba(7,59,53,0.08)' }}
            >
              <Search size={22} style={{ color: 'var(--color-primary)' }} />
            </div>
            <h2 className="font-bold text-lg mb-1" style={{ color: 'var(--color-text)' }}>
              Track Your Appointment
            </h2>
            <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
              Enter your Appointment ID and registered email to check the current status.
            </p>
          </div>

          {/* Appointment ID row */}
          <div className="flex gap-2 mb-3">
            <div className="flex-1 relative">
              <Search
                size={13}
                className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--color-text-muted)' }}
              />
              <input
                type="text"
                value={inputId}
                onChange={e => { setInputId(e.target.value); setSearched(false) }}
                onKeyDown={handleKeyDown}
                placeholder="e.g. APT-2026-5977"
                className="input pl-8"
              />
            </div>
          </div>

          {/* Email (identifier / second factor) row */}
          {USE_BACKEND && (
            <div className="flex gap-2 mb-3">
              <div className="flex-1 relative">
                <Mail
                  size={13}
                  className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--color-text-muted)' }}
                />
                <input
                  type="email"
                  value={inputEmail}
                  onChange={e => { setInputEmail(e.target.value); setSearched(false) }}
                  onKeyDown={handleKeyDown}
                  placeholder="Your registered email address"
                  className="input pl-8"
                />
              </div>
            </div>
          )}

          {/* Track button */}
          <button
            onClick={handleSearch}
            className="btn-primary w-full text-sm py-2"
            disabled={!inputId.trim() || (USE_BACKEND && !inputEmail.trim())}
            style={{ opacity: (!inputId.trim() || (USE_BACKEND && !inputEmail.trim())) ? 0.6 : 1 }}
          >
            Track
          </button>

          {/* Quick fill hints */}
          <div className="mt-3 flex flex-wrap gap-2">
            <p className="text-xs w-full" style={{ color: 'var(--color-text-muted)' }}>
              Try these IDs:
            </p>
            {(USE_BACKEND ? HINT_IDS : SEED_APPOINTMENTS.slice(0, 4).map((a: AppointmentRecord) => a.id)).map((id: string) => (
              <button
                key={id}
                onClick={() => { setInputId(id); setSearched(false) }}
                className="text-xs px-2 py-1 rounded-lg transition-colors"
                style={{
                  backgroundColor: 'var(--color-bg)',
                  border: '1px solid var(--color-border)',
                  color: 'var(--color-secondary)',
                }}
                onMouseEnter={e => (e.currentTarget.style.borderColor = 'var(--color-secondary)')}
                onMouseLeave={e => (e.currentTarget.style.borderColor = 'var(--color-border)')}
              >
                {id}
              </button>
            ))}
          </div>
        </div>

        {/* Result */}
        {searched && !result && (
          <div className="card text-center py-8">
            <p className="font-semibold text-sm mb-1" style={{ color: 'var(--color-text)' }}>
              Appointment not found
            </p>
            <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
              No appointment found for ID: <strong>{inputId}</strong>.
              Please check the ID and try again.
            </p>
          </div>
        )}

        {searched && result && (
          <div className="space-y-4">
            {/* Status hero card — flat forest, no gradient */}
            <div
              style={{
                backgroundColor: 'var(--color-forest)',
                borderRadius: 'var(--radius-xl)',
                padding: '1.25rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                <div>
                  <p style={{ fontFamily: 'var(--font-sans)', fontSize: '12px', color: 'rgba(255,255,255,0.6)', margin: '0 0 4px 0' }}>
                    Appointment ID
                  </p>
                  <p style={{ fontFamily: 'var(--font-sans)', fontWeight: 700, fontSize: '16px', color: '#ffffff', letterSpacing: '0.03em', margin: 0 }}>
                    {result.id}
                  </p>
                </div>
                <StatusBadge status={result.status} size="md" />
              </div>
              <p style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: '15px', color: '#ffffff', margin: '0 0 2px 0' }}>
                {result.purpose}
              </p>
              <p style={{ fontFamily: 'var(--font-sans)', fontSize: '13px', color: 'rgba(255,255,255,0.7)', margin: 0 }}>
                {result.appointmentType}
              </p>
            </div>

            {/* Summary info */}
            <div className="card">
              <h3 className="text-xs font-bold uppercase tracking-wide mb-3" style={{ color: 'var(--color-text-muted)' }}>
                Details
              </h3>
              <div className="space-y-2">
                {[
                  { icon: <Building2 size={13} />, label: 'Department', value: result.department    },
                  { icon: <User      size={13} />, label: 'Authority',  value: result.authority     },
                  { icon: <Calendar  size={13} />, label: 'Date',       value: formatDate(result.date) },
                  { icon: <Clock     size={13} />, label: 'Time',       value: result.time          },
                  { icon: <Video     size={13} />, label: 'Method',     value: result.mode === 'online' ? 'Online' : 'Offline / In-Person' },
                  ...(result.mode !== 'online' && result.locationLabel
                    ? [{ icon: <MapPin size={13} />, label: 'Location', value: result.locationLabel }]
                    : []),
                ].map(row => (
                  <div key={row.label} className="flex items-center gap-2.5">
                    <span style={{ color: 'var(--color-text-muted)', flexShrink: 0 }}>{row.icon}</span>
                    <span className="text-xs" style={{ color: 'var(--color-text-muted)', width: '80px', flexShrink: 0 }}>
                      {row.label}
                    </span>
                    <span className="text-xs font-semibold" style={{ color: 'var(--color-text)' }}>
                      {row.value}
                    </span>
                  </div>
                ))}
              </div>

              {result.mode === 'online' && (
                <GoogleMeetCard
                  appointmentId={result.id}
                  meetUrl={getAppointmentMeetLink(result) || ''}
                  date={result.date ? formatDate(result.date) : undefined}
                  time={result.time || undefined}
                  rawDate={result.date}
                  rawTime={result.time}
                  subject={result.purpose}
                  authorityName={result.authority}
                  department={result.department}
                  requesterName={result.requester}
                  status={result.status}
                  showCalendarButton={['approved', 'confirmed'].includes(result.status)}
                />
              )}
            </div>

            {/* Timeline */}
            <div className="card">
              <h3 className="text-xs font-bold uppercase tracking-wide mb-4" style={{ color: 'var(--color-text-muted)' }}>
                Status Timeline
              </h3>
              <div className="relative">
                <div
                  className="absolute left-3.5 top-4 bottom-4 w-0.5 -translate-x-1/2"
                  style={{ backgroundColor: 'var(--color-border)' }}
                />
                <div className="space-y-5">
                  {timeline.map((step, idx) => (
                    <div key={idx} className="flex items-start gap-3 relative">
                      <div
                        className="w-7 h-7 rounded flex items-center justify-center flex-shrink-0 z-10"
                        style={{
                          backgroundColor: step.done
                            ? 'var(--color-secondary)'
                            : step.active
                            ? 'var(--color-warning)'
                            : 'var(--color-border)',
                        }}
                      >
                        {step.done ? (
                          <CheckCircle2 size={14} color="#fff" />
                        ) : step.active ? (
                          <div className="w-2.5 h-2.5 rounded bg-white animate-pulse" />
                        ) : (
                          <div className="w-2 h-2 rounded" style={{ backgroundColor: 'var(--color-text-muted)' }} />
                        )}
                      </div>
                      <div className="flex-1">
                        <p
                          className="text-xs font-semibold"
                          style={{
                            color: step.done ? 'var(--color-text)' : step.active ? 'var(--color-warning)' : 'var(--color-text-muted)',
                          }}
                        >
                          {step.label}
                        </p>
                        <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
                          {step.description}
                        </p>
                        {step.timestamp && (
                          <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)', fontSize: '0.62rem' }}>
                            {step.timestamp}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Login CTA */}
            <div
              className="p-4 rounded-xl text-center"
              style={{ backgroundColor: 'rgba(7,59,53,0.05)', border: '1px solid rgba(7,59,53,0.1)' }}
            >
              <p className="text-xs mb-3" style={{ color: 'var(--color-text-muted)' }}>
                Login to manage your appointment, cancel, or submit feedback.
              </p>
              <button onClick={() => navigate('/login')} className="btn-primary text-xs py-2 px-5">
                Login to your account
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
