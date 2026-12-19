// Tests that a failed send becomes plain messages on the right fields, and that server text is never trusted blindly.
import { describe, expect, it } from 'vitest'
import { MSG_LONG, MSG_OFFLINE, MSG_OTHER, MSG_RATE, failureFrom } from '../src/features/request/serverErrors'

describe('failureFrom', () => {
  it('maps the status codes to the planned messages', () => {
    expect(failureFrom(429, {}).message).toBe(MSG_RATE)
    expect(failureFrom(413, null).message).toBe(MSG_LONG)
    expect(failureFrom(null, null).message).toBe(MSG_OFFLINE)
    expect(failureFrom(500, '<html>boom</html>').message).toBe(MSG_OTHER)
    expect(failureFrom(502, null).message).toBe(MSG_OTHER)
  })
  it('asks for nothing extra on 401, because the sign-in prompt says it', () => {
    expect(failureFrom(401, { detail: 'x' })).toEqual({ message: '', fields: {}, summary: [] })
  })
  it('puts each 400 message on its field, and the map point on lat and lon', () => {
    const f = failureFrom(400, { title: ['Too long.', 'again'], contactEmail: ['Enter a valid email address.'], lat: ['Outside the covered area.'], lon: ['Outside the covered area.'] })
    expect(f.fields).toEqual({ title: 'Too long.', contactEmail: 'Enter a valid email address.', point: 'Outside the covered area.' })
    expect(f.summary).toEqual([])
  })
  it('puts unknown fields and general errors in the summary', () => {
    const f = failureFrom(400, { startsAt: ['Unknown or not allowed field.'], non_field_errors: ['Try again.'], __proto__x: ['q'] })
    expect(f.fields).toEqual({})
    expect(f.summary).toEqual(['startsAt: Unknown or not allowed field.', 'Try again.', '__proto__x: q'])
  })
  it('ignores names that only exist on Object.prototype', () => {
    expect(failureFrom(400, { constructor: ['x'], toString: ['y'] }).fields).toEqual({})
  })
  it('falls back to a general message for a 400 it cannot read, never raw HTML', () => {
    for (const body of [null, '<html>bad</html>', [1, 2], 5, { title: 7 }, { title: [] }]) {
      const f = failureFrom(400, body)
      expect(f.fields).toEqual({})
      expect(f.summary).toEqual([])
      expect(f.message).toContain('check the form')
    }
  })
  it('cuts very long server text', () => {
    expect(failureFrom(400, { title: ['x'.repeat(5000)] }).fields.title).toHaveLength(200)
  })
})
