import test from 'node:test'
import assert from 'node:assert/strict'
import { start, run, allowed, probabilities, adjust, goods, sum } from '../public/engine.js'
import { statement, audit } from '../public/reports.js'

function game() {
  let { g, rows } = start()
  return {
    get state() {
      return g
    },
    get shop() {
      return g.shops[0]
    },
    get rows() {
      return rows
    },
    check() {
      assert.deepEqual(audit(g, rows).errors, [])
    },
    do(type, options = {}) {
      const result = run(g, { type, shop: 0, ...options })
      g = result.g
      rows = type === 'restart' ? result.rows : rows.concat(result.rows)
      return result.rows
    },
  }
}

test('Взнос и стартовая партия попадают в кассу и журнал', () => {
  const a = game()
  assert.equal(a.shop.cash, 3080)
  assert.equal(sum(a.shop.stock), 40)
  assert.equal(a.rows[1].delta, -1920)
  assert.equal(allowed(a.shop), 0)
  a.check()
})
test('Ручная закупка, продажа, частичный вывод и отчёт согласованы', () => {
  const a = game()
  a.do('buy', {
    items: [
      { id: 0, n: 2 },
      { id: 1, n: 1 },
    ],
  })
  const [sale] = a.do('sale')
  assert.equal(sale.delta, 200)
  assert.deepEqual(
    sale.lines.map((l) => [l.before, l.after]),
    [
      [10, 8],
      [9, 8],
    ],
  )
  assert.equal(allowed(a.shop), 85)
  assert.throws(() => a.do('take', { amount: 86 }))
  a.do('take', { amount: 40 })
  assert.equal(a.shop.taken, 40)
  assert.equal(a.shop.cash, 3125)
  const b = statement(a.rows.slice(2))
  assert.equal(b.flow, 85)
  assert.equal(b.net, 45)
  assert.equal(b.profit, 85)
  a.check()
})
test('Отказ в целой покупке при нехватке, дроби, повторы и закрытые позиции', () => {
  const a = game(),
    initial = structuredClone(a.state)
  for (const items of [
    [],
    [
      { id: 0, n: 2 },
      { id: 4, n: 400 },
    ],
    [
      { id: 0, n: 1 },
      { id: 0, n: 2 },
    ],
    [{ id: 1, n: 0.1 }],
    [{ id: 2, n: -1 }],
    [{ id: 5, n: 2 }],
    [{ id: 0, n: NaN }],
    [{ id: 0, n: 0 }],
  ]) {
    assert.throws(() => a.do('buy', { items }))
  }
  assert.deepEqual(a.state, initial)
  assert.throws(() => a.do('fast', { days: 91 }))
  assert.throws(() => a.do('expand'))
  a.check()
})
test('Нельзя продать даже одну строку чека при нехватке второй', () => {
  const a = game()
  a.shop.stock[1] = 0
  const init = structuredClone(a.state)
  assert.throws(() => a.do('sale'), /Не хватает/)
  assert.deepEqual(a.state, init)
  const [miss] = a.do('skip')
  assert.equal(miss.delta, 0)
  assert.equal(a.shop.stock[0], 8)
  assert.equal(a.shop.lost[1], 1)
})
test('Зафиксированная цена защищает чек от переоценки', () => {
  const a = game()
  assert.throws(() => a.do('price', { id: 0, price: 29 }))
  a.do('price', { id: 0, price: 165 })
  assert.ok(probabilities(a.state, a.shop)[0] < 0.28)
  assert.equal(a.do('sale')[0].delta, 200)
  a.check()
})
test('Правило срабатывает на границе и пишет остатки до и после', () => {
  const a = game()
  assert.throws(() => a.do('rule', { on: true, min: 5, target: 5 }))
  a.do('rule', { on: true, min: 6, target: 10 })
  const [sale, order] = a.do('sale')
  assert.equal(sale.after, 3280)
  assert.equal(order.before, sale.after)
  assert.equal(order.delta, -120)
  assert.equal(order.auto, true)
  assert.equal(order.lines[0].before, 6)
  assert.equal(order.lines[0].after, 10)
  a.check()
})
test('Недостаток денег в автоматическом режиме виден и не уводит кассу в минус', () => {
  const a = game()
  const declined = a.do('rule', { on: true, min: 8, target: 100 }).filter((r) => r.kind === 'blocked')
  assert.ok(declined.length)
  for (const r of declined) {
    assert.equal(r.after, r.before)
    assert.equal(r.lines[0].before, r.lines[0].after)
  }
  assert.ok(a.shop.cash >= 0)
  a.check()
})
test('Правило без продаж, дневной предел сигнала и предел поправки', () => {
  assert.equal(adjust(0, 0, 0), 0)
  assert.equal(adjust(0, 2, 1), 0)
  assert.equal(adjust(0, 40, 0), 25)
  assert.equal(adjust(60, 40, 0), 60)
  assert.equal(adjust(-40, 0, 20), -40)
  assert.equal(adjust(20, 0, 0), 13)
})
test('Спрос учитывает продажи и потери. Сброс сохраняет текущий заказ и прошлые операции', () => {
  const a = game()
  const base = probabilities(a.state, a.shop)
  a.do('skip')
  a.do('fast', { days: 1 })
  assert.equal(a.shop.previous.lost[0], 2)
  assert.notDeepEqual(base, probabilities(a.state, a.shop))
  const history = structuredClone(a.rows),
    order = structuredClone(a.shop.order)
  a.do('reset')
  assert.deepEqual(base, probabilities(a.state, a.shop))
  assert.deepEqual(order, a.shop.order)
  assert.deepEqual(a.rows.slice(0, -1), history)
  assert.equal(sum(a.shop.sold) + sum(a.shop.lost), 0)
  a.check()
})
test('Промотка совпадает с ручным обслуживанием тех же покупателей', () => {
  const a = game(),
    b = game()
  a.do('fast', { days: 1, enable: true })
  b.do('rule', { on: true, min: 3, target: 10 })
  for (let i = 0; i < 12; i++) b.do('sale')
  assert.throws(() => b.do('sale'))
  b.do('fast', { days: 1 })
  assert.deepEqual(a.state, b.state)
  assert.deepEqual(a.rows, b.rows)
  a.check()
})
test('Расширение, внутренний перевод и массовая симуляция 90 дней', () => {
  const a = game()
  a.do('fast', { days: 1, enable: true })
  a.do('expand')
  assert.equal(a.shop.visits, 24)
  assert.equal(a.shop.stock[7], 10)
  a.do('fast', { days: 7 })
  const before = a.shop.cash
  a.do('expand')
  assert.equal(a.shop.cash, before - 5500)
  const branch = a.state.shops[1]
  assert.equal(branch.cash, 1100)
  assert.equal(sum(branch.stock), 32)
  assert.equal(statement(a.rows).transfer, 0)
  assert.throws(() => a.do('expand'))
  a.do('fast', { days: 90, enable: true })
  assert.equal(a.state.day, 99)
  assert.equal(a.rows.length, 5776)
  assert.equal(statement(a.rows).receipts, 4500)
  assert.equal(
    sum(a.state.shops, (s) => s.cash),
    258715,
  )
  assert.equal(
    sum(a.state.shops, (s) => s.taken),
    0,
  )
  assert.ok(a.state.shops.every((s) => s.stock.every((n) => n >= 0)))
  a.check()
  const first = structuredClone(a.shop)
  a.do('reset', { shop: 1 })
  assert.deepEqual(a.shop, first)
  a.check()
})
test('Сверка замечает испорченные суммы, остаток, номер и счётчик', () => {
  const a = game()
  a.do('sale')
  a.rows[2].lines[0].price++
  a.rows[2].id++
  a.shop.stock[1]++
  a.shop.taken++
  assert.ok(audit(a.state, a.rows).errors.length >= 4)
})
test('Разные стратегии и повторные сбросы не нарушают баланс', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const a = game()
    a.state.seed = seed
    for (let i = 0; i < 18; i++) {
      const id = (i + seed) % 5
      a.do('price', { id, price: goods[id].cost + 5 * seed })
      a.do('rule', { on: i % 3 !== 0, min: seed % 6, target: seed + 6 })
      if (i % 5 === 0) a.do('skip')
      if (i % 4 === 0) a.do('reset')
      if (allowed(a.shop) > 0) a.do('take', { amount: Math.min(allowed(a.shop), 200) })
      a.do('fast', { days: 2 })
    }
    a.check()
    a.do('restart')
    assert.deepEqual(a.state, start().g)
    a.check()
  }
})
