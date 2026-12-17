import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import BookAppointmentNew from '../pages/BookAppointmentNew'
import { api } from '../services/apiClient'

// Mock api client to prevent real network calls during tests
vi.mock('../services/apiClient', () => ({
  api: {
    get: vi.fn().mockResolvedValue({ draft: null }),
    post: vi.fn().mockResolvedValue({}),
    del: vi.fn().mockResolvedValue({}),
  },
}))

vi.mock('../components/session/SessionManager', () => ({
  useSessionManager: () => ({
    registerDraftAutosave: vi.fn(() => () => {}),
  }),
}))

describe('BookAppointmentNew — 4-step booking flow', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.get).mockResolvedValue({ draft: null })
  })

  it('renders Step 1 with Management Office, University Office, E-Governance Cell, Institute, and Department options in order', async () => {
    render(
      <MemoryRouter>
        <BookAppointmentNew />
      </MemoryRouter>
    )

    expect(screen.getByText(/Step 1 of 4: Appointment with/i)).toBeInTheDocument()
    const radios = screen.getAllByRole('radio')
    expect(radios).toHaveLength(5)
    expect(radios[0]).toHaveTextContent('Management Office')
    expect(radios[1]).toHaveTextContent('University Office')
    expect(radios[2]).toHaveTextContent('E-Governance Cell')
    expect(radios[3]).toHaveTextContent('Institute')
    expect(radios[4]).toHaveTextContent('Department')

    // Institute and Department should display "Coming soon"
    const comingSoonBadges = screen.getAllByText(/Coming soon/i)
    expect(comingSoonBadges.length).toBeGreaterThanOrEqual(2)
  })

  it('shows President and Vice Presidents in Step 2 in Card view by default with Card/List toggle', async () => {
    render(
      <MemoryRouter>
        <BookAppointmentNew />
      </MemoryRouter>
    )

    fireEvent.click(screen.getByText('Management Office').closest('button')!)
    fireEvent.click(screen.getByRole('button', { name: /Next/i }))

    expect(screen.getByText(/Step 2 of 4: Authority/i)).toBeInTheDocument()
    expect(screen.getByText('Dr. Devanshu Patel')).toBeInTheDocument()
    expect(screen.getByText('Dr. Parul Patel')).toBeInTheDocument()
    expect(screen.getByText('Dr. Komal Patel')).toBeInTheDocument()
    expect(screen.getByText('Dr. Geetika Madan Patel')).toBeInTheDocument()

    const cardBtn = screen.getByRole('button', { name: /Card/i })
    const listBtn = screen.getByRole('button', { name: /List/i })
    expect(cardBtn).toHaveAttribute('aria-pressed', 'true')
    expect(listBtn).toHaveAttribute('aria-pressed', 'false')

    // Select an authority in card view, switch to list view, and verify selection persists
    fireEvent.click(screen.getByText('Dr. Parul Patel').closest('button')!)
    fireEvent.click(listBtn)
    expect(listBtn).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Dr. Parul Patel').closest('button')).toHaveAttribute('aria-checked', 'true')
  })

  it('shows Registrar, Pro VC, and Provost in Step 2 in Card view by default with Card/List toggle', async () => {
    render(
      <MemoryRouter>
        <BookAppointmentNew />
      </MemoryRouter>
    )

    fireEvent.click(screen.getByText('University Office').closest('button')!)
    fireEvent.click(screen.getByRole('button', { name: /Next/i }))

    expect(screen.getByText(/Step 2 of 4: Authority/i)).toBeInTheDocument()
    expect(screen.getByText('Dr. Manish Pandya')).toBeInTheDocument()
    expect(screen.getByText('Dr. Kunjal Sinha')).toBeInTheDocument()
    expect(screen.getByText('Dr. K N Madhusoodanan')).toBeInTheDocument()

    expect(screen.getByRole('button', { name: /Card/i })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /List/i })).toHaveAttribute('aria-pressed', 'false')
  })

  it('validates category selection in Step 1 before proceeding', async () => {
    render(
      <MemoryRouter>
        <BookAppointmentNew />
      </MemoryRouter>
    )

    const nextBtn = screen.getByRole('button', { name: /Next/i })
    fireEvent.click(nextBtn)

    expect(screen.getByText(/Select who the appointment is with/i)).toBeInTheDocument()
  })

  it('shows Mr. Shivendra Singh Chauhan and Dr. Jaimeel Manojbhai Shah in Step 2 when E-Governance Cell is selected', async () => {
    render(
      <MemoryRouter>
        <BookAppointmentNew />
      </MemoryRouter>
    )

    // Select E-Governance Cell
    const egovBtn = screen.getByText('E-Governance Cell').closest('button')!
    fireEvent.click(egovBtn)

    const nextBtn = screen.getByRole('button', { name: /Next/i })
    fireEvent.click(nextBtn)

    // Step 2
    expect(screen.getByText(/Step 2 of 4: Authority/i)).toBeInTheDocument()
    expect(screen.getByText('Mr. Shivendra Singh Chauhan')).toBeInTheDocument()
    expect(screen.getByText('Dr. Jaimeel Manojbhai Shah')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: /Authority view layout/i })).not.toBeInTheDocument()
  })

  it('shows Coming Soon in Step 2 when Institute is selected, and disables Next', async () => {
    render(
      <MemoryRouter>
        <BookAppointmentNew />
      </MemoryRouter>
    )

    // Select Institute
    const instBtn = screen.getByText('Institute').closest('button')!
    fireEvent.click(instBtn)

    const nextBtn = screen.getByRole('button', { name: /Next/i })
    fireEvent.click(nextBtn)

    // Step 2 shows Coming Soon notice
    expect(screen.getByText(/Step 2 of 4: Authority/i)).toBeInTheDocument()
    expect(screen.getByText(/Institute appointments/i)).toBeInTheDocument()
    expect(screen.getByText(/Appointment booking for Institute is currently coming soon/i)).toBeInTheDocument()

    // Next button should be disabled
    expect(nextBtn).toBeDisabled()
  })

  it('allows switching to E-Governance Cell from the Coming Soon screen', async () => {
    render(
      <MemoryRouter>
        <BookAppointmentNew />
      </MemoryRouter>
    )

    // Select Department
    const deptBtn = screen.getByText('Department').closest('button')!
    fireEvent.click(deptBtn)

    const nextBtn = screen.getByRole('button', { name: /Next/i })
    fireEvent.click(nextBtn)

    expect(screen.getByText(/Department appointments/i)).toBeInTheDocument()

    // Click "Select E-Governance Cell" button
    const switchBtn = screen.getByRole('button', { name: /Select E-Governance Cell/i })
    fireEvent.click(switchBtn)

    // Now authorities should appear
    expect(screen.getByText('Mr. Shivendra Singh Chauhan')).toBeInTheDocument()
    expect(screen.getByText('Dr. Jaimeel Manojbhai Shah')).toBeInTheDocument()
  })

  it('progresses through all 4 steps to Reason and displays summary with Mr. Shivendra Singh Chauhan', async () => {
    render(
      <MemoryRouter>
        <BookAppointmentNew />
      </MemoryRouter>
    )

    // Step 1: Select E-Governance Cell
    fireEvent.click(screen.getByText('E-Governance Cell').closest('button')!)
    fireEvent.click(screen.getByRole('button', { name: /Next/i }))

    // Step 2: Select Mr. Shivendra Singh Chauhan
    fireEvent.click(screen.getByText('Mr. Shivendra Singh Chauhan').closest('button')!)
    fireEvent.click(screen.getByRole('button', { name: /Next/i }))

    // Step 3: Date and time
    expect(screen.getByText(/Step 3 of 4: Date and time/i)).toBeInTheDocument()
    expect(screen.getByText(/Mr\. Shivendra Singh Chauhan will propose a time/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Next/i }))

    // Step 4: Reason
    expect(screen.getByText(/Step 4 of 4: Reason/i)).toBeInTheDocument()
    expect(screen.getAllByText(/Appointment with/i).length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText(/Mr\. Shivendra Singh Chauhan/i)).toBeInTheDocument()
  })

  it('disables already booked slots with Booked label and blocks overlapping custom ranges', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:4000')
    vi.mocked(api.get).mockImplementation(async (url: string) => {
      if (url.startsWith('/appointments/slots')) {
        return { bookedSlots: ['10:00', '14:00-15:00'] }
      }
      return { draft: null }
    })

    try {
      render(
        <MemoryRouter>
          <BookAppointmentNew />
        </MemoryRouter>
      )

      fireEvent.click(screen.getByText('Management Office').closest('button')!)
      fireEvent.click(screen.getByRole('button', { name: /Next/i }))
      fireEvent.click(screen.getByText('Dr. Parul Patel').closest('button')!)
      fireEvent.click(screen.getByRole('button', { name: /Next/i }))

      const dateInput = document.querySelector('#date') as HTMLInputElement
      fireEvent.change(dateInput, { target: { value: '2026-12-11' } })

      await waitFor(() => {
        const slot10 = screen.getByRole('radio', { name: /10:00 AM/i })
        expect(slot10).toBeDisabled()
        expect(slot10).toHaveTextContent('Booked')
      })

      // Custom range overlapping 14:00-15:00 must show conflict and block Next
      fireEvent.click(screen.getByRole('button', { name: /Custom range/i }))
      fireEvent.change(screen.getByLabelText(/^From$/i), { target: { value: '14:15' } })
      fireEvent.change(screen.getByLabelText(/^To$/i), { target: { value: '14:45' } })

      expect(screen.getByText(/overlaps an already booked slot/i)).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: /Next/i }))
      expect(screen.getByText(/Step 3 of 4: Date and time/i)).toBeInTheDocument()
    } finally {
      vi.unstubAllEnvs()
    }
  })
})
