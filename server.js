import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve, dirname, extname } from 'node:path'
import { start, run } from './public/engine.js'

const here = dirname(fileURLToPath(import.meta.url))
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
}
const error = (code, message) => Object.assign(new Error(message), { code })

export function openGame(path) {
  const db = new DatabaseSync(path)
  db.exec(`PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS game(
      id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, snapshot TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS journal(
      id INTEGER PRIMARY KEY, day INTEGER NOT NULL, shop INTEGER NOT NULL, kind TEXT NOT NULL,
      delta INTEGER NOT NULL, detail TEXT NOT NULL CHECK(json_valid(detail)));
    CREATE INDEX IF NOT EXISTS shop_day ON journal(shop, day);`)
  const current = db.prepare('SELECT revision, snapshot FROM game WHERE id=1')
  const save = db.prepare('INSERT OR REPLACE INTO game VALUES(1,?,?)')
  const append = db.prepare('INSERT INTO journal VALUES(?,?,?,?,?,?)')
  const history = db.prepare('SELECT * FROM journal ORDER BY id')
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      db.exec('COMMIT')
      return result
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
  function write({ g, rows }, revision) {
    save.run(revision, JSON.stringify(g))
    for (const { id, day, shop, kind, delta, ...detail } of rows)
      append.run(id, day, shop, kind, delta, JSON.stringify(detail))
    return { g, rows, revision }
  }
  transaction(() => {
    if (!current.get()) write(start(), 1)
  })
  return {
    load: () =>
      transaction(() => {
        const { revision, snapshot } = current.get()
        const rows = history.all().map(({ detail, ...r }) => ({ ...r, ...JSON.parse(detail) }))
        return { revision, g: JSON.parse(snapshot), rows }
      }),
    execute: (cmd) =>
      transaction(() => {
        const { revision, snapshot } = current.get()
        if (cmd?.revision !== revision)
          throw error(409, 'Игра изменилась в другой вкладке. Обновите страницу.')
        let result
        try {
          result = run(JSON.parse(snapshot), cmd)
        } catch (e) {
          throw error(422, e.message)
        }
        if (cmd.type === 'restart') db.exec('DELETE FROM journal')
        return write(result, revision + 1)
      }),
    close: () => db.close(),
  }
}

export function makeServer(store) {
  return createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline'; form-action 'none'",
    )
    const json = (status, obj) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(obj))
    }
    try {
      const hosts = ['localhost', '127.0.0.1'].map((x) => x + ':' + req.socket.localPort)
      if (!hosts.includes(req.headers.host)) throw error(403, 'Только локальный доступ')
      const url = req.url.split('?')[0]
      if (req.method === 'GET' && url === '/api/game') return json(200, store.load())
      if (req.method === 'POST' && url === '/api/action') {
        if (
          req.headers.origin !== 'http://' + req.headers.host ||
          req.headers['content-type'] !== 'application/json'
        )
          throw error(403, 'Проверьте источник запроса')
        let text = ''
        req.setEncoding('utf8')
        for await (const chunk of req) {
          text += chunk
          if (text.length > 8192) throw error(413, 'Запрос слишком длинный')
        }
        let cmd
        try {
          cmd = JSON.parse(text)
        } catch {
          throw error(400, 'Некорректный JSON')
        }
        return json(200, store.execute(cmd))
      }
      const file = url === '/' ? '/index.html' : url
      const type = types[extname(file)]
      if (req.method !== 'GET' || !type || !/^\/(assets\/)?[a-zA-Z0-9_-]+\.[a-z0-9]+$/.test(file))
        throw error(404, 'Файл не найден')
      let bytes
      try {
        bytes = readFileSync(here + '/public' + file)
      } catch {
        throw error(404, 'Файл не найден')
      }
      res.writeHead(200, { 'Content-Type': type })
      res.end(bytes)
    } catch (e) {
      if (!Number.isInteger(e.code)) console.error(e)
      json(Number.isInteger(e.code) ? e.code : 500, {
        error: Number.isInteger(e.code) ? e.message : 'Ошибка сервера',
      })
    }
  })
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4173)
  mkdirSync(here + '/data', { recursive: true })
  const store = openGame(process.env.LAVKA_DB || here + '/data/lavka.sqlite')
  const server = makeServer(store)
  server.listen(port, '127.0.0.1', () => console.log('Лавка • http://127.0.0.1:' + server.address().port))
  process.once('SIGINT', () => server.close(() => store.close()))
}
