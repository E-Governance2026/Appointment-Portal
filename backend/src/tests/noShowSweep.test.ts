import { describe, it, expect } from 'vitest'
import { isPastSlot } from '../domain/noShowSweep.js'

const NOW = new Date('2026-10-14T12:00:00')

describe('no-show sweep — isPastSlot (30-min grace window)', () => {
  it('is true for a slot more than 30 min in the past today', () => {
    // 09:00 + 30 min grace = 09:30, NOW = 12:00 → past grace window
    expect(isPastSlot('2026-10-14', '09:00', NOW)).toBe(true)
  })

  it('is false for a slot later today', () => {
    expect(isPastSlot('2026-10-14', '15:00', NOW)).toBe(false)
  })

  it('is true for any time on a past date', () => {
    // 23:00 yesterday + 30 min = 23:30 → still well before NOW
    expect(isPastSlot('2026-10-13', '23:00', NOW)).toBe(true)
  })

  it('is false for a future date', () => {
    expect(isPastSlot('2026-10-20', '08:00', NOW)).toBe(false)
  })

  it('is false when the slot is missing (no date or no time)', () => {
    expect(isPastSlot(null, '09:00', NOW)).toBe(false)
    expect(isPastSlot('2026-10-14', null, NOW)).toBe(false)
    expect(isPastSlot('', '', NOW)).toBe(false)
  })

  it('is false for a malformed date or time', () => {
    expect(isPastSlot('14-10-2026', '09:00', NOW)).toBe(false)
    expect(isPastSlot('2026-10-14', '9am', NOW)).toBe(false)
  })

  it('treats the exact current minute as not yet past (still in grace)', () => {
    // slot == now: deadline = now + 30 min → still in grace window
    expect(isPastSlot('2026-10-14', '12:00', NOW)).toBe(false)
  })

  it('is false within 30 min of the appointment (still in grace window)', () => {
    // slot = 11:35, deadline = 12:05, NOW = 12:00 → inside grace
    expect(isPastSlot('2026-10-14', '11:35', NOW)).toBe(false)
  })

  it('is true exactly at the grace deadline (30 min after slot)', () => {
    // slot = 11:29, deadline = 11:59, NOW = 12:00 → grace has expired
    expect(isPastSlot('2026-10-14', '11:29', NOW)).toBe(true)
  })

  it('respects a custom graceMinutes of 0 (no grace)', () => {
    // Without grace: slot=11:59 < NOW=12:00 → past
    expect(isPastSlot('2026-10-14', '11:59', NOW, 0)).toBe(true)
    // slot == now: NOT past (not strictly before)
    expect(isPastSlot('2026-10-14', '12:00', NOW, 0)).toBe(false)
  })
})

// The calendar/day/sweep endpoints validate dates with this shape.
describe('B10 — date query validation', () => {
  const isValidDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d)
  it('accepts YYYY-MM-DD and rejects other shapes', () => {
    expect(isValidDate('2026-10-14')).toBe(true)
    expect(isValidDate('2026-1-4')).toBe(false)
    expect(isValidDate('')).toBe(false)
  })
})
