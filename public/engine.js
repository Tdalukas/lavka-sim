// All amounts are whole roubles. Commands work on a copy, never on a saved game.
export const goods = [
  ['Батон', 'Выпечка', 30, 55, 28],
  ['Молоко', 'Молочное', 55, 90, 22],
  ['Яблоко', 'Фрукты', 15, 30, 19],
  ['Сок', 'Напитки', 45, 80, 16],
  ['Сыр', 'Молочное', 95, 155, 15],
  ['Круассан', 'Выпечка', 50, 95, 17],
  ['Груша', 'Фрукты', 20, 45, 12],
  ['Лимонад', 'Напитки', 40, 85, 15],
].map(([name, group, cost, rrp, weight], id) => ({ id, name, group, cost, rrp, weight }))
export const buyers = ['Аня', 'Илья', 'Лиза', 'Борис', 'Маша', 'Олег', 'Алиса', 'Тимур']
export const kinds = {
  capital: 'Стартовый капитал',
  supply: 'Поставка',
  sale: 'Продажа',
  miss: 'Упущенный заказ',
  blocked: 'Не хватило денег',
  take: 'Выплата себе',
  expand: 'Расширение',
  send: 'Перевод в филиал',
  receive: 'Из головной кассы',
  price: 'Новая цена',
  rule: 'Автозаказ',
  reset: 'Сброс спроса',
  forecast: 'Пересчёт спроса',
}
export const goals = [
  { title: 'Магазин', count: 12, fee: 1500, transfer: 0 },
  { title: 'Торговая сеть', count: 60, fee: 3000, transfer: 2500 },
]
export const activeGoods = (g) => goods.slice(0, g.level ? 8 : 5)
const zeros = () => goods.map(() => 0)
const clamp = (x, min, max) => Math.min(max, Math.max(min, x))
const check = (condition, msg) => {
  if (!condition) throw new Error(msg)
}
function integer(n, min, max) {
  check(Number.isSafeInteger(n) && n >= min && n <= max, 'Нужно целое число от ' + min + ' до ' + max)
  return n
}
export const sum = (items, select = (x) => x) => items.reduce((total, x) => total + select(x), 0)
export const total = (lines) => sum(lines, (l) => l.n * l.price)
export const allowed = (s) => Math.max(0, Math.min(s.cash - 300, s.margin - s.fees - s.taken))
export const need = (s, lines) => lines.filter((l) => s.stock[l.id] < l.n)
export const goalMet = (g) => {
  const next = goals[g.level],
    s = g.shops[0]
  return next && s.receipts >= next.count && s.cash >= next.fee + next.transfer + 300
}
function shop(id, visits) {
  return {
    id,
    name: id ? 'Парковая, 3' : 'Садовая, 7',
    cash: 0,
    taken: 0,
    revenue: 0,
    spent: 0,
    margin: 0,
    fees: 0,
    receipts: 0,
    missed: 0,
    stock: zeros(),
    prices: goods.map((p) => p.rrp),
    bonus: zeros(),
    sold: zeros(),
    lost: zeros(),
    previous: null,
    rule: { on: false, min: 3, target: 10 },
    visits,
    served: 0,
    order: null,
  }
}
// Reproducible, per-game pseudo-random stream. Reopening the tab cannot reroll an order.
function random(g) {
  g.seed = (Math.imul(g.seed, 1664525) + 1013904223) >>> 0
  return g.seed / 4294967296
}
export function probabilities(g, s) {
  const weights = activeGoods(g).map(
    (p) => p.weight * (1 + s.bonus[p.id] / 100) * clamp((p.rrp / s.prices[p.id]) ** 1.6, 0.3, 1.8),
  )
  const all = sum(weights)
  return weights.map((w) => w / all)
}
function arrive(g, s) {
  if (s.served === s.visits) {
    s.order = null
    return
  }
  const weights = probabilities(g, s)
  const pick = () => {
    let r = random(g)
    const i = weights.findIndex((w) => (r -= w) < 0)
    return i < 0 ? 0 : i
  }
  const a = pick(),
    b = random(g) < 0.5 ? pick() : a
  const lines = [{ id: a, n: random(g) < 0.28 ? 2 : 1, price: s.prices[a] }]
  if (b !== a) lines.push({ id: b, n: 1, price: s.prices[b] })
  s.order = { buyer: Math.floor(random(g) * buyers.length), lines }
}
// One journal entry per receipt, even with multiple products. Only here may cash or stock change.
function record(ctx, s, kind, delta, note, items = [], auto = false, extra = {}) {
  const { g, rows } = ctx
  const dir = kind === 'supply' ? 1 : kind === 'sale' ? -1 : 0
  check(s.cash + delta >= 0 && Number.isSafeInteger(s.cash + delta), 'Недостаточно денег в кассе')
  const lines = items.map(({ id, n, price }) => {
    const before = s.stock[id],
      after = before + dir * n
    check(after >= 0, 'Не хватает товара. Пополните запас или пропустите покупателя.')
    s.stock[id] = after
    return { id, n, price, before, after }
  })
  rows.push({
    id: ++g.seq,
    day: g.day,
    shop: s.id,
    kind,
    delta,
    before: s.cash,
    after: s.cash + delta,
    note,
    lines,
    auto,
    ...extra,
  })
  s.cash += delta
  if (kind === 'supply' || kind === 'expand') s.spent -= delta
  if (kind === 'expand') s.fees -= delta
  if (kind === 'take') s.taken -= delta
  if (kind === 'sale') {
    s.receipts++
    s.revenue += delta
    s.margin += delta - sum(lines, (l) => goods[l.id].cost * l.n)
  }
  if (kind === 'miss') s.missed++
}
function buy(ctx, s, items, note, auto = false) {
  const lines = items.map(({ id, n }) => ({ id, n, price: goods[id].cost }))
  const bill = total(lines)
  if (bill > s.cash) {
    check(auto, 'Не хватает ' + (bill - s.cash) + ' ₽. Уменьшите партию. Заказ не списан.')
    record(ctx, s, 'blocked', 0, note + ' · нужно ' + bill + ' ₽', lines, true)
    return
  }
  record(ctx, s, 'supply', -bill, note, lines, auto)
}
function replenish(ctx, s) {
  const { on, min, target } = s.rule
  if (!on) return
  for (const { id } of activeGoods(ctx.g)) {
    if (s.stock[id] <= min) {
      buy(
        ctx,
        s,
        [{ id, n: target - s.stock[id] }],
        'Остаток ' + s.stock[id] + ' ≤ ' + min + ' · до ' + target + ' шт.',
        true,
      )
    }
  }
}
function serve(ctx, s, skip) {
  check(s.order, 'Смена закончена. Перейдите к следующему дню.')
  const { buyer, lines } = s.order
  const short = need(s, lines).length > 0
  check(skip || !short, 'Не хватает товара. Примите поставку или пропустите покупателя.')
  const note = buyers[buyer] + (skip ? (short ? ' · нет товара' : ' · пропуск') : '')
  record(ctx, s, skip ? 'miss' : 'sale', skip ? 0 : total(lines), note, lines)
  for (const { id, n } of lines) (skip ? s.lost : s.sold)[id] += n
  s.served++
  if (!skip) replenish(ctx, s)
  arrive(ctx.g, s)
}
export function adjust(old, sold, lost) {
  // Keep the signal responsive even when every basket has been fulfilled for weeks.
  return clamp(Math.round(old * 0.65 + clamp(3 * sold - 6 * lost, -25, 25)), -40, 60)
}
function closeDay(ctx) {
  const { g } = ctx
  for (const s of g.shops) {
    while (s.order) serve(ctx, s, need(s, s.order.lines).length > 0)
    const next = s.bonus.map((v, id) => adjust(v, s.sold[id], s.lost[id]))
    s.previous = { day: g.day, size: activeGoods(g).length, sold: s.sold, lost: s.lost, old: s.bonus, next }
    record(ctx, s, 'forecast', 0, 'Сигналы за день ' + g.day, [], false, { model: s.previous })
    s.bonus = next
    s.sold = zeros()
    s.lost = zeros()
  }
  g.day++
  for (const s of g.shops) {
    s.served = 0
    s.visits = g.level ? 24 : 12
    replenish(ctx, s)
    arrive(g, s)
  }
}
function setRule(ctx, s, { on, min, target }) {
  check(typeof on === 'boolean', 'Выберите режим правила')
  integer(min, 0, 50)
  integer(target, min + 1, 100)
  s.rule = { on, min, target }
  record(ctx, s, 'rule', 0, on ? 'При остатке ≤ ' + min + ' пополнить до ' + target : 'Выключен')
  replenish(ctx, s)
}
function expand(ctx) {
  const { g } = ctx,
    home = g.shops[0],
    next = goals[g.level]
  check(goalMet(g), 'Проверьте число продаж и запас денег на развитие')
  g.level++
  record(ctx, home, 'expand', -next.fee, next.title)
  if (!next.transfer) {
    home.visits = 24
    replenish(ctx, home)
    if (!home.order) arrive(g, home)
    return
  }
  const branch = shop(1, 24)
  g.shops.push(branch)
  record(ctx, home, 'send', -next.transfer, branch.name)
  record(ctx, branch, 'receive', next.transfer, home.name)
  buy(
    ctx,
    branch,
    activeGoods(g).map((p) => ({ id: p.id, n: 4 })),
    'Первая партия филиала',
  )
  arrive(g, branch)
}
export function start() {
  const home = shop(0, 12)
  const ctx = { g: { day: 1, seq: 0, level: 0, seed: 514, shops: [home] }, rows: [] }
  record(ctx, home, 'capital', 5000, 'Взнос владельца')
  buy(
    ctx,
    home,
    activeGoods(ctx.g).map((p) => ({ id: p.id, n: 8 })),
    'Первая партия',
  )
  home.order = {
    buyer: 0,
    lines: [
      { id: 0, n: 2, price: 55 },
      { id: 1, n: 1, price: 90 },
    ],
  }
  return ctx
}
export function run(snapshot, cmd) {
  if (cmd.type === 'restart') return start()
  const g = structuredClone(snapshot),
    ctx = { g, rows: [] }
  const s = g.shops[integer(cmd.shop, 0, g.shops.length - 1)]
  const product = (id) => integer(id, 0, activeGoods(g).length - 1)
  switch (cmd.type) {
    case 'sale':
    case 'skip':
      serve(ctx, s, cmd.type === 'skip')
      break
    case 'buy': {
      check(
        Array.isArray(cmd.items) && cmd.items.length > 0 && cmd.items.length <= 8,
        'Укажите состав поставки',
      )
      const items = cmd.items.map((l) => ({ id: product(l.id), n: integer(l.n, 1, 999) }))
      check(new Set(items.map((l) => l.id)).size === items.length, 'Повтор товара')
      buy(ctx, s, items, 'Оптовая база')
      break
    }
    case 'price': {
      const id = product(cmd.id),
        p = goods[id]
      const price = integer(cmd.price, p.cost, 3 * p.rrp)
      record(ctx, s, 'price', 0, p.name + ' · ' + s.prices[id] + ' → ' + price + ' ₽', [], false, {
        product: id,
      })
      s.prices[id] = price
      break
    }
    case 'take': {
      check(allowed(s) > 0, 'Пока нет доступной прибыли')
      integer(cmd.amount, 1, allowed(s))
      record(ctx, s, 'take', -cmd.amount, 'В личный кошелёк')
      break
    }
    case 'expand':
      expand(ctx)
      break
    case 'rule':
      setRule(ctx, s, cmd)
      break
    case 'fast': {
      integer(cmd.days, 1, 90)
      if (cmd.enable === true) {
        for (const t of g.shops) if (!t.rule.on) setRule(ctx, t, { ...t.rule, on: true })
      }
      for (let d = 0; d < cmd.days; d++) closeDay(ctx)
      break
    }
    case 'reset':
      s.previous = null
      s.bonus = zeros()
      s.sold = zeros()
      s.lost = zeros()
      record(ctx, s, 'reset', 0, 'Базовые веса восстановлены')
      break
    default:
      throw new Error('Неизвестное действие')
  }
  return ctx
}
