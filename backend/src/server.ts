import { createApp } from './app.js'
import { env, validateEnv } from './config/env.js'
import { assertAllRoutesDeclared } from './middleware/permission.js'
import { getSupabase } from './lib/supabase.js'
import { sweepNoShows } from './domain/noShowSweep.js'
import { logger } from './lib/logger.js'

// ─── Server entry ─────────────────────────────────────────────────────────────
// Validate configuration first: in production a missing Supabase config is
// fatal; in development it only warns so /health still works.
validateEnv()

const app = createApp()
// Enforce Deny by Default: ensure all registered routes declare permissions or allowlist
assertAllRoutesDeclared(app)

app.listen(env.port, () => {
  // eslint-disable-next-line no-console
  console.log(`[server] Appointment Portal API listening on http://localhost:${env.port}`)

  // ── Auto no-show sweep ─────────────────────────────────────────────────────
  // Every 60 seconds: mark confirmed appointments as 'not-reported' if the
  // requester has not checked in within 30 minutes of the scheduled time.
  const SWEEP_INTERVAL_MS = 60_000 // check every minute

  async function runSweep() {
    try {
      const result = await sweepNoShows(getSupabase())
      if (result.swept.length > 0) {
        logger.info(`[no-show sweep] Marked ${result.swept.length} appointment(s) not-reported: ${result.swept.join(', ')}`)
      }
    } catch (err) {
      logger.error('[no-show sweep] Sweep failed:', { message: err instanceof Error ? err.message : String(err) })
    }
  }

  // Run once immediately on startup to catch any missed ones, then on interval
  runSweep()
  setInterval(runSweep, SWEEP_INTERVAL_MS)
})
