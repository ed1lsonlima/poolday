import test from 'node:test'
import assert from 'node:assert/strict'
import { entrouComGoogle } from '../src/lib/adminAccess.js'

test('administração: só vale login feito pelo Google', () => {
  assert.equal(entrouComGoogle([{ method: 'oauth', timestamp: 1 }]), true)
  assert.equal(entrouComGoogle([{ method: 'totp' }, { method: 'oauth' }]), true)
  assert.equal(entrouComGoogle([{ method: 'password' }]), false)
  assert.equal(entrouComGoogle([]), false)
  assert.equal(entrouComGoogle(undefined), false)
})
