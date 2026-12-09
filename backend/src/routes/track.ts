import { Router, type Request, type Response, type NextFunction } from 'express'
import { getSupabase } from '../lib/supabase.js'
import { HttpError } from '../lib/httpError.js'

// ─── Public track route ───────────────────────────────────────────────────────
// GET /track/:id?identifier=<email> — look up an appointment's public status.
// UNAUTHENTICATED by design: a requester tracks a request without signing in.
//
// Security (PRD B8 — 2FA hardening):
//   • identifier (email) query param is required — acts as a soft second factor.
//   • Mismatched identifier returns generic 404 (no existence disclosure).
//   • Only non-PII fields are returned (no requester name/id, no meeting links).
export const trackRouter = Router()

trackRouter.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { identifier } = req.query

    // Identifier is mandatory — reject without it
    if (!identifier || typeof identifier !== 'string' || !identifier.trim()) {
      throw new HttpError('validation', 'identifier query parameter is required.')
    }

    const supabase = getSupabase()

    // Fetch the appointment (minimal columns — no PII exposed in response)
    const { data: appt, error: apptErr } = await supabase
      .from('appointments')
      .select('id, status, purpose_label, type_name, department, authority_name, requester_id, date, time, submitted_at')
      .eq('id', req.params.id)
      .maybeSingle()

    if (apptErr) throw new HttpError('internal_error', apptErr.message)

    // Generic 404 — do not disclose whether the appointment exists at all
    // if the identifier doesn't match (timing-safe: always check user even when appt missing)
    const email = identifier.trim().toLowerCase()

    // Look up user by email to verify the second factor
    const { data: user, error: userErr } = await supabase
      .from('users')
      .select('id')
      .ilike('email', email)
      .maybeSingle()

    if (userErr) throw new HttpError('internal_error', userErr.message)

    // Reject if: appointment not found, user not found, or requester_id mismatch
    if (!appt || !user || appt.requester_id !== user.id) {
      throw new HttpError('not_found', 'No matching appointment found.')
    }

    res.setHeader('Cache-Control', 'no-store')
    res.json({
      appointment: {
        id:           appt.id,
        status:       appt.status,
        purposeLabel: appt.purpose_label ?? '',
        typeName:     appt.type_name ?? '',
        department:   appt.department ?? '',
        authorityName: appt.authority_name ?? '',
        date:         appt.date ?? '',
        time:         appt.time ?? '',
        submittedAt:  appt.submitted_at,
      },
    })
  } catch (err) {
    next(err)
  }
})
