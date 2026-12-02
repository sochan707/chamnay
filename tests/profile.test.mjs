import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { transformWithOxc } from 'vite'

const source = readFileSync(new URL('../src/lib/profile.ts', import.meta.url), 'utf8')
const { code } = await transformWithOxc(source, 'profile.ts')
const { defaultProfile, loadProfile, persistProfile, profileStorageKey, validateProfile } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)

const profile = { displayName: '  Alex Student  ', username: 'alex.student', avatar: null }

test('profile validation rejects blank names and invalid usernames', () => {
  assert.deepEqual(validateProfile({ ...profile, displayName: '  ', username: 'a!' }), {
    displayName: 'Enter a display name.',
    username: 'Use 3–20 letters, numbers, dots, or underscores.',
  })
  assert.deepEqual(validateProfile(profile), {})
})

test('saved profile survives a reload from browser storage', () => {
  const values = new Map()
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  }
  persistProfile(storage, profile)
  assert.equal(values.has(profileStorageKey), true)
  assert.deepEqual(loadProfile(storage), profile)
})

test('invalid or unavailable browser storage falls back to the demo profile', () => {
  const invalid = { getItem: () => JSON.stringify({ ...profile, displayName: ' ' }) }
  const unavailable = { getItem: () => { throw new Error('Storage unavailable') } }
  assert.deepEqual(loadProfile(invalid), defaultProfile)
  assert.deepEqual(loadProfile(unavailable), defaultProfile)
})

test('storage failure is reported to the caller instead of treated as saved', () => {
  const unavailable = { setItem: () => { throw new Error('Quota exceeded') } }
  assert.throws(() => persistProfile(unavailable, profile), /Quota exceeded/)
})
