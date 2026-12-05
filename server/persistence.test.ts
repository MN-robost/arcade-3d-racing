import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase } from './db.js'
import { Store } from './store.js'

test('сессия и выбор машины сохраняются после перезапуска базы', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'nightsprint-profile-'))
  const database = join(directory, 'service.sqlite')
  let db = openDatabase(database)
  t.after(() => {
    if (db.isOpen) db.close()
    rmSync(directory, { recursive: true, force: true })
  })
  const store = new Store(db)
  const { id } = await store.register('Driver', 'test-password')
  const token = store.createSession(id)
  store.select(id, { car: 'vector-rs', paint: 'graphite' })
  db.close()
  db = openDatabase(database)
  const reopened = new Store(db)
  assert.equal(reopened.playerByToken(token), id)
  assert.deepEqual(reopened.profile(id), { name: 'Driver', car: 'vector-rs', paint: 'graphite' })
})
