import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getStoredTheme,
  setStoredTheme,
  resolveTheme,
  applyTheme,
  THEME_STORAGE_KEY,
} from './theme.ts'

test('resolveTheme resolves fixed modes directly', () => {
  assert.equal(resolveTheme('dark'), 'dark')
  assert.equal(resolveTheme('light'), 'light')
})

test('resolveTheme resolves system mode to light or dark', () => {
  const resolved = resolveTheme('system')
  assert.ok(resolved === 'light' || resolved === 'dark')
})

test('getStoredTheme and setStoredTheme manage preference safely', () => {
  // In Node test runner without browser localStorage, falls back to 'system'
  const initial = getStoredTheme()
  assert.ok(initial === 'system' || initial === 'dark' || initial === 'light')

  // Calling setStoredTheme should not throw even in Node/restricted environments
  assert.doesNotThrow(() => setStoredTheme('dark'))
  assert.doesNotThrow(() => setStoredTheme('light'))
  assert.doesNotThrow(() => setStoredTheme('system'))
})

test('applyTheme returns resolved theme without throwing in Node', () => {
  const resDark = applyTheme('dark')
  assert.equal(resDark, 'dark')

  const resLight = applyTheme('light')
  assert.equal(resLight, 'light')
})

test('THEME_STORAGE_KEY is cvmatch_theme', () => {
  assert.equal(THEME_STORAGE_KEY, 'cvmatch_theme')
})
