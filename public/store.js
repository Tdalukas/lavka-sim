import { start, run } from './engine.js'

// Portable builds use a single IndexedDB transaction for the same unit of work as SQLite.
export function portableStore() {
  const opening = new Promise((ok, fail) => {
    const req = indexedDB.open('lavka-v1', 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore('state')
      req.result.createObjectStore('events', { keyPath: 'id' })
    }
    req.onerror = () => fail(req.error)
    req.onsuccess = () => ok(req.result)
  })
  return async (cmd) => {
    const db = await opening
    return new Promise((ok, fail) => {
      const tx = db.transaction(['state', 'events'], 'readwrite')
      const state = tx.objectStore('state'),
        events = tx.objectStore('events')
      const read = state.get(1)
      let reply
      tx.oncomplete = () => ok(reply)
      tx.onabort = () => fail(tx.error || new Error('Сохранение прервано'))
      read.onsuccess = () => {
        try {
          const prev = read.result
          if (prev && !cmd) {
            const log = events.getAll()
            log.onsuccess = () => {
              reply = { ...prev, rows: log.result }
            }
            return
          }
          if (cmd && cmd.revision !== prev?.revision)
            throw new Error('Игра изменилась в другой вкладке. Обновите страницу.')
          const { g, rows } = cmd ? run(prev.g, cmd) : start()
          const revision = (prev?.revision || 0) + 1
          if (cmd?.type === 'restart') events.clear()
          for (const row of rows) events.add(row)
          state.put({ g, revision }, 1)
          reply = { g, rows, revision }
        } catch (e) {
          fail(e)
          tx.abort()
        }
      }
    })
  }
}
export async function serverStore(cmd) {
  const response = cmd
    ? await fetch('/api/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cmd),
      })
    : await fetch('/api/game')
  const result = await response.json()
  if (!response.ok) throw new Error(result.error)
  return result
}
