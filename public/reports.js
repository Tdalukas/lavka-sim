import { goods, total, sum } from './engine.js'

export function statement(list) {
  const sums = {
    sales: 0,
    cost: 0,
    purchase: 0,
    fees: 0,
    withdrawn: 0,
    capital: 0,
    transfer: 0,
    missed: 0,
    receipts: 0,
    restocks: 0,
    denied: 0,
    stockChange: 0,
    net: 0,
  }
  for (const r of list) {
    sums.net += r.delta
    switch (r.kind) {
      case 'capital':
        sums.capital += r.delta
        break
      case 'sale':
        sums.receipts++
        sums.sales += r.delta
        sums.cost += sum(r.lines, (l) => l.n * goods[l.id].cost)
        sums.stockChange -= sum(r.lines, (l) => l.n)
        break
      case 'supply':
        if (r.auto) sums.restocks++
        sums.purchase -= r.delta
        sums.stockChange += sum(r.lines, (l) => l.n)
        break
      case 'blocked':
        sums.denied++
        break
      case 'expand':
        sums.fees -= r.delta
        break
      case 'take':
        sums.withdrawn -= r.delta
        break
      case 'send':
      case 'receive':
        sums.transfer += r.delta
        break
      case 'miss':
        sums.missed++
        break
    }
  }
  sums.flow = sums.sales - sums.purchase - sums.fees
  sums.profit = sums.sales - sums.cost - sums.fees
  return sums
}
// Reconstruct from the journal, independently of the game's counters.
export function audit(game, rows) {
  const errors = []
  const fail = (msg) => {
    if (errors.length < 8) errors.push(msg)
  }
  if (game.seq !== rows.length || rows.some((r, i) => r.id !== i + 1)) fail('Пропуск в номерах операций')
  const shops = game.shops.map((s) => {
    const list = rows.filter((r) => r.shop === s.id)
    const stat = statement(list)
    const stock = goods.map(() => 0)
    let cash = 0
    for (const r of list) {
      const dir = r.kind === 'sale' ? -1 : r.kind === 'supply' ? 1 : 0
      if (dir && (!r.lines.length || total(r.lines) * -dir !== r.delta)) fail('Сумма чека №' + r.id)
      if (r.before !== cash || r.after !== cash + r.delta || r.after < 0) fail('Касса №' + r.id)
      cash += r.delta
      for (const l of r.lines) {
        if (stock[l.id] !== l.before || l.n <= 0 || !Number.isInteger(l.n) || l.price <= 0)
          fail('Позиция №' + r.id)
        stock[l.id] += dir * l.n
        if (stock[l.id] !== l.after || l.after < 0) fail('Остаток №' + r.id)
      }
    }
    const balance = stat.capital + stat.transfer + stat.flow - stat.withdrawn
    if (cash !== s.cash || balance !== s.cash) fail(s.name + ' · деньги')
    if (stock.some((n, id) => n !== s.stock[id])) fail(s.name + ' · склад')
    if (
      s.taken !== stat.withdrawn ||
      s.revenue !== stat.sales ||
      s.spent !== stat.purchase + stat.fees ||
      s.receipts !== stat.receipts ||
      s.missed !== stat.missed ||
      s.fees !== stat.fees ||
      s.margin !== stat.sales - stat.cost
    )
      fail(s.name + ' · итоги')
    return { stat, stock, balance }
  })
  if (sum(shops, (x) => x.stat.transfer)) fail('Не сходятся переводы')
  if (rows.some((r) => !game.shops[r.shop])) fail('Неизвестная точка')
  return { shops, errors }
}
