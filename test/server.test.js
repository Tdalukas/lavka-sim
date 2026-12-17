import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openGame, makeServer } from '../server.js'
import { audit } from '../public/reports.js'

test('SQLite сохраняет заказ, веса, настройки и журнал после переоткрытия', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lavka-test-'))
  const path = join(dir, 'save.sqlite')
  let db = openGame(path)
  try {
    db.execute({ revision: 1, shop: 0, type: 'fast', days: 7, enable: true })
    const before = db.load()
    db.close()
    db = openGame(path)
    const after = db.load()
    assert.deepEqual(after, before)
    assert.deepEqual(audit(after.g, after.rows).errors, [])
  } finally {
    db.close()
    rmSync(dir, { recursive: true })
  }
})
test('Откат ошибки и запрет повтора команды по старой ревизии, включая рестарт', () => {
  const db = openGame(':memory:')
  try {
    const before = db.load()
    assert.throws(() => db.execute({ revision: 1, type: 'take', shop: 0, amount: 50 }), { code: 422 })
    assert.deepEqual(db.load(), before)
    const cmd = { revision: 1, type: 'sale', shop: 0 }
    db.execute(cmd)
    const after = db.load()
    assert.throws(() => db.execute(cmd), { code: 409 })
    assert.deepEqual(db.load(), after)
    db.execute({ type: 'restart', revision: 2 })
    assert.throws(() => db.execute(cmd), { code: 409 })
    assert.deepEqual(db.load(), { ...before, revision: 3 })
  } finally {
    db.close()
  }
})
test('HTTP API ограничивает источник и тип запроса, один из двух параллельных чеков принят', async (t) => {
  const db = openGame(':memory:'),
    server = makeServer(db)
  t.after(() => {
    server.close()
    db.close()
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const url = 'http://127.0.0.1:' + server.address().port
  const post = (body, origin = url, mime = 'application/json') =>
    fetch(url + '/api/action', {
      method: 'POST',
      headers: { origin, 'Content-Type': mime },
      body,
    })
  const sale = JSON.stringify({ type: 'sale', revision: 1, shop: 0 })
  assert.equal((await fetch(url + '/')).status, 200)
  assert.equal((await fetch(url + '/data/lavka.sqlite')).status, 404)
  assert.equal((await post(sale, 'https://example.org')).status, 403)
  assert.equal((await post(sale, url, 'text/plain')).status, 403)
  assert.equal((await post('invalid')).status, 400)
  assert.equal((await post('a'.repeat(9000))).status, 413)
  const codes = await Promise.all([post(sale), post(sale)])
  assert.deepEqual(codes.map((r) => r.status).sort(), [200, 409])
  const loaded = await (await fetch(url + '/api/game')).json()
  assert.equal(loaded.g.shops[0].cash, 3280)
  assert.equal(loaded.rows.length, 3)
})
