import {
  goods,
  kinds,
  goals,
  buyers,
  activeGoods,
  allowed,
  goalMet,
  probabilities,
  need,
  sum,
  total,
} from './engine.js'
import { statement, audit } from './reports.js'
import { icon } from './icons.js'
import { art, avatar } from './sprites.js'
import { serverStore, portableStore } from './store.js'

const pictures = { kiosk: 'assets/kiosk.png', store: 'assets/store.png' }
const $ = (id) => document.getElementById(id)
const root = $('root'),
  modal = $('modal')
const portable = document.querySelector('script[src="app.js"]') === null
const dispatch = portable ? portableStore() : serverStore
const formatter = new Intl.NumberFormat('ru-RU')
const num = (n) => formatter.format(n === 0 ? 0 : n)
const rub = (n) => num(n) + ' ₽'
const change = (n) => (n > 0 ? '+' : '') + n
const pc = (n) => (n * 100).toFixed(1).replace('.', ',') + '%'
const color = (n) => (n > 0 ? 'plus' : n < 0 ? 'minus' : '')
const escapeText = (text) =>
  String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const btn = (act, label, cls = '', attrs = '') =>
  `<button type="button" class="${cls}" data-action="${act}" ${attrs}>${label}</button>`
const smallBtn = (act, name, label, cls = '') =>
  btn(act, icon(name), 'square ' + cls, `title="${label}" aria-label="${label}"`)
const input = (id, val, min, max) =>
  `<input type="number" id="${id}" min="${min}" max="${max}" step="1" value="${val}" inputmode="numeric" required>`
const option = (v, label, sel) =>
  `<option value="${v}" ${String(sel) === String(v) ? 'selected' : ''}>${label}</option>`
const chip = (txt, cls = '') => `<span class="tag ${cls}">${txt}</span>`
const tabs = [
  ['play', 'store', 'Торговля'],
  ['stock', 'package', 'Склад'],
  ['log', 'scroll-text', 'Журнал'],
  ['demand', 'chart-no-axes-combined', 'Спрос'],
  ['report', 'chart-column', 'Отчёты'],
]
let g,
  rows,
  revision,
  s,
  tab = 'play',
  sid = 0,
  busy = false,
  muted = true,
  sound,
  timer
let search = '',
  category = '',
  scope = 'here',
  page = 0,
  period = 0,
  onlyAuto = false
const sliceSize = 12
const fromDay = () => (period ? Math.max(1, g.day - period + 1) : 1)
const localRows = () => rows.filter((r) => (scope === 'all' || r.shop === sid) && r.day >= fromDay())
const currentName = () => (g.level === 0 ? 'Ларёк' : 'Магазин')
function notify(message, bad = false) {
  clearTimeout(timer)
  $('toast').textContent = message
  $('toast').className = 'show' + (bad ? ' error' : '')
  timer = setTimeout(() => ($('toast').className = ''), 4000)
}
function ding() {
  if (muted || !window.AudioContext) return
  sound ||= new AudioContext()
  for (const [i, f] of [784, 1047].entries()) {
    const osc = sound.createOscillator(),
      gain = sound.createGain(),
      at = sound.currentTime + i * 0.085
    osc.type = 'triangle'
    osc.frequency.value = f
    gain.gain.setValueAtTime(0.06, at)
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.18)
    osc.connect(gain).connect(sound.destination)
    osc.start(at)
    osc.stop(at + 0.2)
  }
}
function drawHead() {
  $('head').innerHTML = `<div class="wrap bar">
    ${btn('tab:play', art('logo', 36) + 'Лавка', 'brand')}
    <nav aria-label="Разделы">${tabs.map(([id, i, t]) => btn('tab:' + id, icon(i) + t, tab === id ? 'active' : '', tab === id ? 'aria-current="page"' : '')).join('')}</nav>
    <div class="settings"><span class="saved" title="${portable ? 'Браузер · IndexedDB' : 'Сервер · SQLite'}">${icon('cloud-check')} Сохранено</span>
      ${smallBtn('help', 'circle-question-mark', 'Как играть')}${smallBtn('settings', 'settings', 'Настройки игры')}</div></div>`
}
function shopSelector() {
  const title = icon('map-pin', 16) + s.name
  return g.level === 2
    ? btn('shops', title + icon('chevron-down', 16), 'light small')
    : `<span class="address">${title}</span>`
}
function titleBar() {
  const h = tab === 'play' ? currentName() : tabs.find((t) => t[0] === tab)[2]
  return `<div class="titlebar"><div class="line"><h1>${h}</h1>${shopSelector()}${g.level === 2 ? chip('Сеть · 2 точки', 'green') : ''}</div>
    <div class="line controls"><strong class="day">${art('sun', 28)} День ${g.day}</strong>
    ${btn('fast', icon('fast-forward', 18) + 'Промотать', 'light')}${btn('day', 'Завершить день' + icon('chevron-right', 17), 'primary')}</div></div>`
}
function metrics() {
  const entries = [
    ['coin', 'В кассе', s.cash, 'gold'],
    ['up', 'Выручка', s.revenue, 'mint'],
    ['spend', 'Расходы', s.spent, 'pink'],
    ['crate', 'В запасе', sum(s.stock), 'blue'],
    ['wallet', 'Забрали себе', s.taken, 'lilac'],
  ]
  return `<section class="panel metrics" aria-label="Итого за всё время по выбранной точке">${entries
    .map(([key, label, n, cls]) =>
      btn(
        key === 'wallet' ? 'take' : key === 'crate' ? 'tab:stock' : 'tab:report',
        `<span class="tile ${cls}">${art(key, 28)}</span><span>${label}<b>${key === 'crate' ? num(n) + ' шт.' : rub(n)}</b></span>${key === 'wallet' ? icon('arrow-up-right', 17) : ''}`,
        'metric',
        `title="${key === 'wallet' ? 'Забрать прибыль' : label + ' · ' + s.name + ' · за всё время'}"`,
      ),
    )
    .join('')}</section>`
}
function growth() {
  const next = goals[g.level],
    home = g.shops[0]
  if (!next)
    return btn(
      'shops',
      art('star', 32) +
        `<span class="grow"><b>Торговая сеть</b><small>Две точки · ${num(sum(g.shops, (t) => t.receipts))} продаж</small></span><span class="cost">${art('wallet', 22)} ${rub(sum(g.shops, (t) => t.taken))}</span>` +
        icon('arrow-left-right'),
      'growth',
      'title="Выбрать точку · общий кошелёк"',
    )
  const percent = Math.round(100 * Math.min(1, home.receipts / next.count))
  const ready = goalMet(g)
  return btn(
    'growth',
    `<span class="star">${art('star', 31)}</span>
    <span class="grow"><span class="split"><b>${ready ? 'Можно расширяться!' : g.level ? 'До торговой сети' : 'До магазина'}</b>
    <span>${num(home.receipts)} / ${next.count} продаж</span></span>
    <span class="track"><i style="width:${percent}%"></i></span></span>
    <span class="cost">${art('coin', 20)} ${rub(next.fee + next.transfer)}</span>${icon('chevron-right')}`,
    'growth' + (ready ? ' ready' : ''),
  )
}
function customer() {
  const order = s.order
  if (!order)
    return `<section class="panel order empty">${art('star', 52)}<h2>Покупатели разошлись</h2><p>Сегодня все заказы разобраны. Проверьте запас перед новой сменой.</p>${btn('day', 'К следующему дню', 'primary')}</section>`
  const lines = order.lines,
    missing = need(s, lines),
    ok = !missing.length
  return `<section class="panel order"><div class="split">
    <h2>Покупатель</h2>${chip(icon('users', 15) + (s.served + 1) + ' из ' + s.visits)}</div>
    <div class="person"><div class="avatar">${avatar(order.buyer)}</div><div class="bubble"><b>${buyers[order.buyer]}</b>
    <span>${['Здравствуйте! Мне, пожалуйста…', 'Добрый день! Можно мне…', 'А у вас есть…', 'Здравствуйте! Возьму…'][order.buyer % 4]}</span></div></div>
    <div class="receipt">${lines
      .map(
        (l) => `<div class="product ${s.stock[l.id] < l.n ? 'short' : ''}">${art(l.id, 30)}
      <b>${goods[l.id].name}</b><span>${l.n} × ${rub(l.price)}</span><b>${rub(l.n * l.price)}</b></div>`,
      )
      .join('')}</div>
    ${ok ? '' : `<small class="minus">Мало товара · ${missing.map((l) => goods[l.id].name + ' (' + s.stock[l.id] + ' шт.)').join(', ')}</small>`}
    <div class="orderBtns">${ok ? btn('sale', icon('shopping-basket', 21) + 'Продать за ' + rub(total(lines)), 'goldBtn') : btn('short', icon('truck') + 'Дозаказать товар', 'goldBtn')}
    ${smallBtn('skip', 'skip-forward', 'Пропустить покупателя', 'light')}</div></section>`
}
const autoButton = () =>
  btn(
    'rule',
    icon('zap', 17) + 'Автозаказ' + chip(s.rule.on ? 'Вкл' : 'Выкл', s.rule.on ? 'green' : ''),
    'light small',
  )
const deliveryBtn = () => btn('buy', icon('truck', 18) + 'Поставка', 'primary small')
function trade() {
  return `${metrics()}<div class="trading">
    <section class="panel scene"><div class="world"><img src="${g.level ? pictures.store : pictures.kiosk}" alt="${currentName()} на улице ${s.name} с полосатым навесом, продавцом и рыжим котом">
      <span class="status"><i class="${!s.order ? 'rest' : ''}"></i>${s.order ? 'Открыто' : 'Смена окончена'}</span>
      ${smallBtn('sound', muted ? 'volume-off' : 'volume-2', muted ? 'Включить звуки' : 'Выключить звуки', 'speaker')}
      <span id="float"></span></div>${growth()}</section>${customer()}</div>
    <section class="panel shelves"><div class="split"><h2>На прилавке</h2><div class="line">${autoButton()}${deliveryBtn()}</div></div>
    <div class="shelfGrid ${g.level ? 'wide' : ''}">${activeGoods(g)
      .map(({ id, name }) =>
        btn(
          'add:' + id,
          `${art(id, 35)}<span><b>${name}</b><small class="${s.stock[id] <= s.rule.min ? 'minus' : ''}">${num(s.stock[id])} шт.</small></span>${icon('plus', 17)}`,
          'shelf',
          `title="Заказать · ${name}"`,
        ),
      )
      .join('')}</div>
    </section>
    <div class="foot"><span>${icon('info', 15)} Итоги точки за всё время</span>${btn('take', icon('wallet', 16) + 'Забрать прибыль <span class="portableAmount">· ' + rub(s.taken) + ' в кошельке</span>', 'link')}${btn('tab:log', 'История операций' + icon('arrow-right', 16), 'link')}</div>`
}
function searchBox(label) {
  return `<label class="search">${icon('search', 17)}<input type="search" id="query" placeholder="${label}" aria-label="${label}" value="${escapeText(search)}"></label>`
}
function stockView() {
  const groups = [...new Set(activeGoods(g).map((p) => p.group))]
  return `<section class="panel content"><div class="split toolbar"><div class="line">${searchBox('Поиск товара')}
    <select id="category" aria-label="Категория">${option('', 'Все товары', category)}${option('low', 'Мало на складе', category)}${groups.map((c) => option(c, c, category)).join('')}</select></div>
    <div class="line">${autoButton()}${deliveryBtn()}</div></div><div id="results">${stockTable()}</div>
    <p class="hint">${icon('info', 16)} Нажмите на цену для изменения. Покупатель у кассы уже получил предложение по прежней цене.</p></section>`
}
const matches = (t) => t.toLocaleLowerCase('ru').includes(search.trim().toLocaleLowerCase('ru'))
function stockTable() {
  const products = activeGoods(g).filter(
    (p) =>
      matches(p.name + ' ' + p.group) &&
      (!category || category === p.group || (category === 'low' && s.stock[p.id] <= s.rule.min)),
  )
  return products.length
    ? `<div class="scroll"><table class="inventory"><thead><tr><th>Товар</th><th>Остаток</th><th>Закупка</th><th>Цена продажи</th><th>Наценка, ₽</th><th>Стоимость запаса</th><th></th></tr></thead>
  <tbody>${products
    .map(
      (
        p,
      ) => `<tr><td><div class="line">${art(p.id, 32)}<div><b>${p.name}</b><small>${p.group}</small></div></div></td>
    <td>${chip(num(s.stock[p.id]) + ' шт.', s.stock[p.id] <= s.rule.min ? 'red' : 'green')}</td><td>${rub(p.cost)}</td>
    <td>${btn('price:' + p.id, rub(s.prices[p.id]) + icon('pencil', 14), 'light small')}</td><td>${rub(s.prices[p.id] - p.cost)}</td>
    <td>${rub(s.stock[p.id] * p.cost)}</td><td>${btn('add:' + p.id, icon('plus', 16) + 'Заказать', 'link')}</td></tr>`,
    )
    .join('')}</tbody></table></div>`
    : empty()
}
const empty = () =>
  `<div class="empty">${icon('search', 28)} Ничего не найдено${btn('clear', 'Сбросить фильтры', 'light small')}</div>`
const scopePick = () =>
  g.level === 2
    ? `<select id="scope" aria-label="Точки">${option('here', s.name, scope)}${option('all', 'Вся сеть', scope)}</select>`
    : ''
const periodPick = () =>
  `<select id="period" aria-label="Период">${[0, 1, 7, 30, 90].map((d) => option(d, d === 0 ? 'Всё время' : d === 1 ? 'Сегодня' : 'Последние ' + d + ' дн.', period)).join('')}</select>`
function logView() {
  return `<section class="panel content"><div class="line toolbar">${searchBox('Товар, покупатель, №')}
    <select id="category" aria-label="Тип операции">${option('', 'Все операции', category)}${Object.entries(
      kinds,
    )
      .map(([v, n]) => option(v, n, category))
      .join('')}</select>
    ${scopePick()}${periodPick()}<label class="line tick"><input type="checkbox" id="onlyAuto" ${onlyAuto ? 'checked' : ''}>Автозаказ</label>
    ${btn('csv', icon('download', 16) + 'CSV', 'light small')}</div><div id="results">${logTable()}</div></section>`
}
const goodsText = (r) => r.lines.map((l) => goods[l.id].name + ' × ' + l.n).join(', ')
function filtered() {
  return localRows()
    .filter(
      (r) =>
        (!category || category === r.kind) &&
        (!onlyAuto || r.auto) &&
        (!search ||
          matches([kinds[r.kind], goodsText(r), r.note, '№' + r.id, g.shops[r.shop].name].join(' '))),
    )
    .reverse()
}
function logTable() {
  const list = filtered(),
    count = list.length,
    max = Math.ceil(count / sliceSize)
  if (!count) return empty()
  const roll = statement(list)
  return `<div class="summary"><span>Операций <b>${num(count)}</b></span><span>Изменение кассы <b>${rub(roll.net)}</b></span>
    <span>Изменение запаса <b>${change(roll.stockChange)} шт.</b></span>${btn('check', 'Сверить весь журнал', 'link')}</div>
    <div class="scroll"><table class="transactions"><thead><tr><th>№ · день</th><th>Операция</th><th>Состав / примечание</th><th>Сумма</th><th>Касса после</th><th></th></tr></thead><tbody>
    ${list
      .slice(page * sliceSize, (page + 1) * sliceSize)
      .map(
        (r) => `<tr data-action="row:${r.id}"><td>№${r.id}<small>День ${r.day}</small></td>
     <td><b>${kinds[r.kind]}</b> ${r.auto ? chip('Авто', 'green') : ''}<small>${g.shops[r.shop].name}</small></td>
     <td class="wrapCell">${goodsText(r) || r.note}${r.lines.length ? '<small>' + r.note + '</small>' : ''}</td>
     <td class="${color(r.delta)}"><b>${r.delta > 0 ? '+' : ''}${rub(r.delta)}</b></td><td>${rub(r.after)}</td><td>${smallBtn('row:' + r.id, 'chevron-right', 'Детали №' + r.id)}</td></tr>`,
      )
      .join('')}
    </tbody></table></div><div class="pager">${smallBtn('page:0', 'chevrons-left', 'Первая страница')}${smallBtn('page:' + Math.max(0, page - 1), 'chevron-left', 'Назад')}
    ${page + 1} / ${max} ${smallBtn('page:' + Math.min(max - 1, page + 1), 'chevron-right', 'Дальше')}${smallBtn('page:' + (max - 1), 'chevrons-right', 'Последняя страница')}</div>`
}
function demandTable(model, live = false) {
  const probs = probabilities(g, s)
  const list = live ? activeGoods(g) : goods.slice(0, model.size || model.old.length)
  return `<div class="scroll"><table class="demand"><thead><tr><th>Товар</th><th>Продано</th><th>Упущено</th><th>Поправка</th>
    ${live ? '<th>Сегодня, продано / упущено</th><th>Шанс первого выбора</th>' : ''}</tr></thead><tbody>
    ${list
      .map(
        (
          p,
        ) => `<tr><td><div class="line">${art(p.id, 27)}${p.name}</div></td><td>${model.sold[p.id]} шт.</td><td>${model.lost[p.id]} шт.</td>
    <td>${change(model.old[p.id])}% → <b class="${color(model.next[p.id])}">${change(model.next[p.id])}%</b></td>
    ${live ? `<td>${s.sold[p.id]} / ${s.lost[p.id]} шт.</td><td><div class="line"><span class="track"><i style="width:${100 * probs[p.id]}%"></i></span><b>${pc(probs[p.id])}</b></div></td>` : ''}</tr>`,
      )
      .join('')}</tbody></table></div>`
}
function demandView() {
  const data = s.previous || {
    old: s.bonus,
    next: s.bonus,
    sold: goods.map(() => 0),
    lost: goods.map(() => 0),
  }
  return `<section class="panel content"><div class="split toolbar"><h2>${s.previous ? 'Сигналы за день ' + data.day : 'Стартовый спрос'}</h2>
  ${btn('reset', icon('rotate-ccw', 16) + 'Сбросить спрос', 'light small')}</div>
  <p>${s.previous ? 'Показаны продажи и упущенные товары прошлой смены.' : 'Пока поправки нулевые. Завершите день, чтобы учесть первые заказы.'} Веса обновляются каждое утро. Шанс учитывает и текущую цену.</p>
  ${demandTable(data, true)}
  <details><summary>Как меняется спрос</summary><p>За каждую проданную штуку товар получает 3 пункта, за упущенную теряет 6. Суммарный сигнал дня ограничен диапазоном от −25 до +25. К нему прибавляется 65% старой поправки. Округляем результат и ограничиваем его от −40% до +60%.</p>
  <p>Базовый вес умножается на поправочный коэффициент и на (обычная цена / цена продажи)¹·⁶ в пределах 0,3–1,8. Вес товара делится на сумму всех весов. Сброс сохраняет цены и чек текущего покупателя.</p></details></section>`
}
const pair = (key, value, cls = '') =>
  `<div class="split pair"><span>${key}</span><b class="${cls}">${value}</b></div>`
function reportView() {
  const list = localRows(),
    a = statement(list)
  const stores = scope === 'all' ? g.shops : [s],
    balance = sum(stores, (t) => t.cash)
  const chart = new Map()
  for (const r of list) {
    if (r.day < g.day - 13) continue
    const v = chart.get(r.day) || [0, 0]
    if (r.kind === 'sale') v[0] += r.delta
    if (r.kind === 'supply' || r.kind === 'expand') v[1] -= r.delta
    chart.set(r.day, v)
  }
  for (let day = Math.max(fromDay(), g.day - 13); day <= g.day; day++) {
    if (!chart.has(day)) chart.set(day, [0, 0])
  }
  const ceiling = Math.max(1, ...[...chart.values()].flat())
  return `<section class="panel content"><div class="split toolbar"><div><h2>${scope === 'all' ? 'Вся сеть' : s.name} · ${fromDay() === g.day ? 'день ' + g.day : 'дни ' + fromDay() + '–' + g.day}</h2></div>
    <div class="line">${scopePick()}${periodPick()}${btn('check', icon('scale', 17) + 'Сверить журнал', 'primary small')}</div></div>
    <div class="reportGrid"><div><h3>Движение денег</h3>
    ${pair('Касса на начало', rub(balance - a.net))}${pair('Стартовый капитал', rub(a.capital))}${pair('Выручка', rub(a.sales), 'plus')}
    ${pair('Закупки', rub(-a.purchase), 'minus')}${pair('Расширение', rub(-a.fees), 'minus')}
    ${pair('Сальдо переводов', rub(a.transfer))}${pair('Забрали себе', rub(-a.withdrawn))}
    ${pair('<b>Касса на конец</b>', rub(balance))}</div>
    <div><h3>Результат за период</h3>${pair('Продажи / пропуски', num(a.receipts) + ' / ' + num(a.missed))}${pair('Автопоставки / отказы', num(a.restocks) + ' / ' + num(a.denied))}
    ${pair('Себестоимость проданного', rub(a.cost))}${pair('Прибыль после расширения', rub(a.profit), color(a.profit))}
    ${pair('Выручка минус расходы', rub(a.flow), color(a.flow))}
    ${pair('Остаток на конец', num(sum(stores, (t) => sum(t.stock))) + ' шт.')}
    ${pair('Оценка склада по закупке', rub(sum(stores, (t) => sum(goods, (p) => p.cost * t.stock[p.id]))))}
    ${pair('<b>В кошельке за всё время</b>', rub(sum(stores, (t) => t.taken)))}</div></div>
    <div class="legend"><b>Динамика за период · до 14 дней</b>${chip('Выручка', 'green')}${chip('Расходы', 'red')}</div>
    <div class="chart">${[...chart]
      .sort(([x], [y]) => x - y)
      .map(
        ([d, v]) =>
          `<div><div class="bars" title="День ${d} · выручка ${rub(v[0])}, расходы ${rub(v[1])}"><i style="height:${(100 * v[0]) / ceiling}%"></i><i style="height:${(100 * v[1]) / ceiling}%"></i></div>${d}</div>`,
      )
      .join('')}</div>
    <details><summary>Какие расходы учтены</summary><p>Расходы включают закупки и расширение. Прибыль равна выручке минус себестоимость проданных товаров и расширение. Покупка запасов уменьшает кассу сразу, а в прибыль попадает при продаже. Выплаты и внутренние переводы меняют только деньги. Период включает текущий день.</p></details></section>`
}
function render() {
  s = g.shops[sid]
  if (tab === 'log' && page)
    page = Math.min(page, Math.max(0, Math.ceil(filtered().length / sliceSize) - 1))
  drawHead()
  root.innerHTML =
    titleBar() +
    { play: trade, stock: stockView, demand: demandView, log: logView, report: reportView }[tab]()
}
function clearFilters() {
  page = 0
  search = category = ''
  scope = 'here'
  period = 0
  onlyAuto = false
}
function navigate(id) {
  tab = id
  clearFilters()
  render()
  window.scrollTo(0, 0)
}
function popup(title, body, action = '', confirm = '', type = 'primary') {
  modal.innerHTML = `<form id="form"><div class="split"><h2 id="modalHeading">${title}</h2>${smallBtn('close', 'x', 'Закрыть')}</div>
    ${body}<div role="alert" id="warning"></div>
    ${action ? `<button class="${type} submit" type="submit" value="${action}">${confirm}</button>` : ''}</form>`
  modal.classList.toggle('compact', title === 'Всё сходится')
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}
function detail(r) {
  popup(
    kinds[r.kind] + ' №' + r.id,
    `<p>День ${r.day} · ${g.shops[r.shop].name} ${r.auto ? chip('Автозаказ', 'green') : ''}</p>
    <b>${r.note}</b>
    ${r.lines
      .map(
        (l) =>
          pair(
            art(l.id, 25) + ' ' + goods[l.id].name + ' · ' + l.n + ' × ' + rub(l.price),
            rub(l.n * l.price),
          ) + pair('Остаток', l.before + ' → ' + l.after + ' шт.'),
      )
      .join('')}
    ${r.model ? demandTable(r.model) : ''}${pair('Изменение денег', rub(r.delta), color(r.delta))}${pair('Касса', rub(r.before) + ' → ' + rub(r.after))}`,
  )
}
function orderBox(focus) {
  const short = focus === 'short'
  popup(
    'Поставка',
    `<p>Оптовая база · В кассе ${rub(s.cash)}</p>
    ${activeGoods(g)
      .map((p) => {
        let n = Number(focus) === p.id ? 5 : 0
        if (short) n = Math.max(0, (s.order.lines.find((l) => l.id === p.id)?.n || 0) - s.stock[p.id])
        return `<div class="split supply"><label for="n${p.id}">${art(p.id, 26)}<span>${p.name}<small>${rub(p.cost)} · есть ${s.stock[p.id]} шт.</small></span></label>
        <div class="line">${smallBtn('minus:' + p.id, 'minus', 'Уменьшить · ' + p.name)}${input('n' + p.id, n, 0, 999)}${smallBtn('plus:' + p.id, 'plus', 'Добавить · ' + p.name)}</div></div>`
      })
      .join('')}
    <div class="line quick">${btn('fill', 'Пополнить до 10 шт.', 'light small')}${btn('zero', 'Очистить', 'link')}</div>
    <div id="estimate"></div>`,
    'buy',
    'Принять поставку',
  )
  estimate()
}
const cart = () =>
  activeGoods(g)
    .map((p) => ({ id: p.id, price: p.cost, n: Number($('n' + p.id).value) }))
    .filter((l) => l.n)
function estimate() {
  const cost = total(cart()),
    left = s.cash - cost
  $('estimate').innerHTML =
    pair('К оплате', rub(cost)) +
    pair(left < 0 ? 'Не хватает' : 'Останется в кассе', rub(Math.abs(left)), color(left))
  $('warning').textContent = left < 0 ? 'Уменьшите партию. При нехватке денег весь заказ отклоняется.' : ''
  modal.querySelector('.submit').disabled = !(cost > 0 && left >= 0)
}
function reconciliation() {
  const a = audit(g, rows)
  popup(
    a.errors.length ? 'Найдены расхождения' : 'Всё сходится',
    `<p>Проверено ${num(rows.length)} операций за всё время. Слева расчёт по журналу, справа состояние игры.</p>
    ${a.errors.map((e) => '<p class="minus">' + e + '</p>').join('')}
    ${a.shops
      .map(({ stat, stock, balance }, id) => {
        const t = g.shops[id]
        return `<h3>${t.name}</h3>${pair('Касса', rub(balance) + ' / ' + rub(t.cash))}${pair('Выручка', rub(stat.sales) + ' / ' + rub(t.revenue))}
        ${pair('Расходы', rub(stat.purchase + stat.fees) + ' / ' + rub(t.spent))}${pair('Забрали себе', rub(stat.withdrawn) + ' / ' + rub(t.taken))}
        ${pair('Запас, шт.', sum(stock) + ' / ' + sum(t.stock))}
        <details><summary>Остатки по каждому товару</summary>${activeGoods(g)
          .map((p) => pair(p.name, stock[p.id] + ' / ' + t.stock[p.id]))
          .join('')}</details>`
      })
      .join('')}`,
  )
}
function growthBox() {
  const next = goals[g.level],
    reserve = next.fee + next.transfer + 300
  const ready = goalMet(g)
  popup(
    next.title,
    `<p>${g.level ? 'Откройте вторую точку на Парковой. У неё будут своя касса, цены, спрос и автозаказ. В отчётах появится сводка сети.' : 'В магазине появятся круассаны, груши и лимонад. Поток вырастет с 12 до 24 покупателей в день.'}</p>
    ${pair('Продаж', s.receipts + ' / ' + next.count)}${pair('Стоимость расширения', rub(next.fee))}
    ${next.transfer ? pair('В кассу филиала', rub(next.transfer)) : ''}${pair('Резерв в кассе', rub(300))}
    ${pair('Доступно / нужно', rub(s.cash) + ' / ' + rub(reserve))}
    <p>${ready ? (g.level ? 'Из перевода филиал сразу закупит первую партию на 1 400 ₽.' : s.rule.on ? 'Автозаказ сразу проверит три новых товара.' : 'Не забудьте закупить три новых товара.') : 'Для перехода нужны и продажи, и деньги. Попробуйте промотку с автозаказом.'}</p>`,
    ready ? 'expand' : '',
    g.level ? 'Открыть филиал' : 'Открыть магазин',
  )
}
function timeBox(fast) {
  const off = g.shops.filter((t) => !t.rule.on)
  popup(
    fast ? 'Промотать дни' : 'Завершить день ' + g.day,
    `<p>До конца смены осталось покупателей · ${sum(g.shops, (t) => t.visits - t.served)}. Кассир обслужит их во всех точках. Если товара не хватит, заказ будет упущен.</p>
    ${
      fast
        ? `<label class="split">Сколько дней, от 1 до 90 ${input('days', 7, 1, 90)}</label>
    <div class="line quick">${[1, 7, 30, 90].map((d) => btn('days:' + d, d + ' дн.', 'light small')).join('')}</div>`
        : ''
    }
    ${
      off.length
        ? `<label class="tick"><input id="enable" type="checkbox" ${fast ? 'checked' : ''}> Включить автозаказ и оставить включённым</label>
    <p>${off.map((t) => t.name + ' · при остатке ≤ ' + t.rule.min + ' до ' + t.rule.target + ' шт.').join('<br>')}</p>`
        : '<p>Автозаказ работает во всех точках.</p>'
    }`,
    'fast',
    fast ? 'Запустить промотку' : 'Завершить смену',
  )
}
function summaryBox(events) {
  const a = statement(events)
  popup(
    'Итоги · ' + (g.shops.length === 1 ? 'Садовая, 7' : 'вся сеть'),
    `<p>За время промотки · ${num(events.length)} новых записей. Начался день ${g.day}.</p>
    ${pair('Продажи / пропуски', a.receipts + ' / ' + a.missed)}${pair('Выручка', rub(a.sales), 'plus')}${pair('Поставки', rub(-a.purchase))}
    ${pair('Изменение кассы', rub(a.net), color(a.net))}${pair('Автопоставки / отказы', a.restocks + ' / ' + a.denied)}
    <p>${a.denied ? 'На часть поставок не хватило денег. Уменьшите целевой запас. ' : ''}Спрос пересчитан. ${a.missed ? 'Проверьте запасы и цены.' : ''}</p>
    <div class="line">${goalMet(g) ? btn('growth', 'Расшириться', 'goldBtn') : ''}${btn('tab:demand', 'Спрос', 'light')}${btn('check', 'Сверка', 'light')}</div>`,
  )
}
function openAction(action, id) {
  switch (action) {
    case 'tab':
      modal.close()
      navigate(id)
      break
    case 'sound':
      muted = !muted
      render()
      ding()
      break
    case 'close':
      modal.close()
      break
    case 'clear':
      clearFilters()
      render()
      break
    case 'day':
    case 'fast':
      timeBox(action === 'fast')
      break
    case 'days':
      $('days').value = id
      break
    case 'buy':
    case 'add':
    case 'short':
      orderBox(action === 'add' ? id : action)
      break
    case 'plus':
    case 'minus': {
      const field = $('n' + id)
      if (action === 'plus') field.stepUp()
      else field.stepDown()
      estimate()
      break
    }
    case 'fill':
    case 'zero':
      for (const p of activeGoods(g))
        $('n' + p.id).value = action === 'fill' ? Math.max(0, 10 - s.stock[p.id]) : 0
      estimate()
      break
    case 'price': {
      const p = goods[id]
      popup(
        'Цена · ' + p.name,
        `<p>Закупка ${rub(p.cost)} · обычная цена ${rub(p.rrp)}. Чем выше цена, тем ниже шанс выбора этого товара. Новый ценник увидит следующий покупатель.</p>
        <label class="split">Цена от ${p.cost} до ${3 * p.rrp} ₽ ${input('price', s.prices[id], p.cost, 3 * p.rrp)}</label>`,
        'price:' + id,
        'Сохранить цену',
      )
      break
    }
    case 'take': {
      const amount = allowed(s)
      popup(
        'Забрать прибыль',
        `<p>Можно забрать прибыль от продаж за вычетом расширений и предыдущих выплат. В кассе должно остаться хотя бы 300 ₽.</p>
        ${pair('Прибыль', rub(s.margin - s.fees))}${pair('В личном кошельке от точки', rub(s.taken))}${pair('Можно забрать', rub(amount))}
        ${amount ? `<label class="split quick">Сумма, ₽ ${input('amount', Math.min(100, amount), 1, amount)}</label>` : '<p>Пока нет доступной суммы. Проведите ещё несколько продаж.</p>'}`,
        amount ? 'take' : '',
        'Перевести в кошелёк',
      )
      break
    }
    case 'rule':
      popup(
        'Автозаказ',
        `<p>${s.name} · Для каждого товара отдельно. Проверка при включении, после продажи, при расширении до магазина и в начале дня.</p>
        <label class="tick"><input type="checkbox" id="on" ${s.rule.on ? 'checked' : ''}>Включить автозаказ</label>
        <label class="split quick">Если осталось не больше, шт. ${input('min', s.rule.min, 0, 50)}</label>
        <label class="split quick">Пополнить до, шт. ${input('target', s.rule.target, 1, 100)}</label>
        <p>Если денег не хватит на всю партию одного товара, списания не будет. Отказ появится в журнале. Повторим при следующей проверке.</p>`,
        'rule',
        'Сохранить правило',
      )
      break
    case 'growth':
      growthBox()
      break
    case 'page':
      page = Number(id)
      $('results').innerHTML = logTable()
      window.scrollTo(0, 0)
      break
    case 'row':
      detail(rows[Number(id) - 1])
      break
    case 'check':
      reconciliation()
      break
    case 'shops':
      popup(
        'Выберите магазин',
        `<p>Игровой день общий. Кассы и заказы независимы.</p>${g.shops
          .map((t) =>
            btn(
              'shop:' + t.id,
              icon('store') + t.name + ' · ' + rub(t.cash) + (sid === t.id ? ' ✓' : ''),
              'light submit',
            ),
          )
          .join('')}
        ${btn('network', 'Сводный отчёт', 'primary submit')}`,
      )
      break
    case 'network':
      modal.close()
      navigate('report')
      scope = 'all'
      render()
      break
    case 'shop':
      sid = Number(id)
      modal.close()
      navigate(tab)
      break
    case 'skip':
      popup(
        'Пропустить покупателя?',
        '<p>Чек не будет оплачен. Позиции заказа попадут в упущенный спрос и повлияют на завтрашние веса.</p>',
        'skip',
        'Пропустить',
      )
      break
    case 'reset':
      popup(
        'Сбросить спрос?',
        '<p>Сбросим поправки и сегодняшние сигналы для точки «' +
          s.name +
          '». История, цены, склад и текущий чек сохранятся.</p>',
        'reset',
        'Сбросить спрос',
      )
      break
    case 'restart':
      popup(
        'Начать заново?',
        '<p>Весь прогресс обеих точек и журнал в этой версии игры будут удалены. Для сброса весов используйте вкладку «Спрос».</p>',
        'restart',
        'Удалить прогресс и начать сначала',
        'danger',
      )
      break
    case 'settings':
      popup(
        'Настройки игры',
        `<p>Автосохранение после каждого действия · ${portable ? 'в этом браузере (IndexedDB)' : 'на локальном сервере (SQLite)'}. Версия сохранения ${revision}.</p>
        ${btn('check', icon('scale') + 'Сверить журнал', 'light submit')}${btn('restart', icon('rotate-ccw') + 'Начать заново', 'light submit minus')}`,
      )
      break
    case 'help':
      popup(
        'Как играть',
        `<p>Откройте торговую сеть, начиная с небольшого ларька. Время идёт только по вашей команде.</p>
      <ol><li>Продайте первый заказ. Чтобы пополнить запас, нажмите на товар под витриной.</li>
      <li>Включите автозаказ и завершите смену. Проверьте изменения спроса и записи в журнале.</li>
      <li>После 12 продаж откройте магазин. Подготовьте запас и промотайте несколько дней до открытия филиала.</li>
      <li>Нажмите на кошелёк, чтобы забрать прибыль. Оставьте деньги на новые поставки.</li></ol>${btn('growth', 'Условия расширения', 'primary submit').repeat(g.level < 2 ? 1 : 0)}`,
      )
      break
    case 'csv':
      exportCsv()
      break
    case 'sale':
      act({ type: 'sale' })
      break
  }
}
function exportCsv() {
  const csv = [
    [
      'Номер',
      'День',
      'Точка',
      'Тип',
      'Авто',
      'Состав',
      'Примечание',
      'Касса до',
      'Изменение',
      'Касса после',
    ],
  ]
  for (const r of filtered()) {
    const lines = r.lines
      .map((l) => goods[l.id].name + ' ' + l.n + ' × ' + l.price + ' (' + l.before + ' → ' + l.after + ')')
      .join(', ')
    csv.push([
      r.id,
      r.day,
      g.shops[r.shop].name,
      kinds[r.kind],
      +r.auto,
      lines,
      r.note,
      r.before,
      r.delta,
      r.after,
    ])
  }
  const link = document.createElement('a')
  const txt = csv
    .map((row) => row.map((x) => '"' + String(x).replaceAll('"', '""') + '"').join(';'))
    .join('\r\n')
  link.href = URL.createObjectURL(new Blob(['\ufeff', txt], { type: 'text/csv;charset=utf-8' }))
  link.download = 'lavka-day-' + g.day + '.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
function saved(type, events) {
  if (type === 'fast') return summaryBox(events)
  if (type === 'expand') {
    ding()
    return popup(
      g.level === 2 ? 'Филиал открыт!' : 'Магазин открыт!',
      g.level === 2
        ? '<p>На Парковой, 3 уже есть стартовый запас. Для перехода между точками нажимайте на адрес.</p>' +
            btn('shop:1', 'Перейти на Парковую', 'primary submit')
        : '<p>Теперь за день придут 24 покупателя. На складе открылись три новых товара. Проверьте запас перед продажей.</p>' +
            btn('tab:stock', 'Открыть склад', 'primary submit'),
    )
  }
  let text = {
    rule: 'Правило сохранено',
    reset: 'Спрос сброшен',
    price: 'Цена обновлена',
    restart: 'Игра начата заново',
    skip: 'Заказ пропущен',
    take: 'В кошелёк · ' + rub(-events[0].delta),
    buy: 'Поставка принята · ' + rub(-events[0].delta),
  }[type]
  if (type === 'sale') {
    text = 'Продажа · +' + rub(events[0].delta)
    ding()
    if ($('float')) {
      $('float').textContent = '+' + rub(events[0].delta)
      $('float').classList.add('rise')
    }
  }
  const a = statement(events)
  if (a.restocks) text += ' · Автопоставок ' + a.restocks + ' на ' + rub(a.purchase)
  if (a.denied) text += ' · Отказов ' + a.denied + ' из-за нехватки денег'
  notify(text, a.denied > 0)
}
async function act(cmd) {
  if (busy) return
  busy = true
  try {
    const upd = await dispatch({ ...cmd, shop: sid, revision })
    g = upd.g
    revision = upd.revision
    const resetAll = cmd.type === 'restart'
    if (resetAll) {
      rows = []
      sid = 0
      tab = 'play'
    }
    rows = rows.concat(upd.rows)
    if (resetAll || cmd.type === 'expand') {
      tab = 'play'
      clearFilters()
    }
    if (cmd.type === 'fast') page = 0
    modal.close()
    render()
    saved(cmd.type, upd.rows)
  } catch (e) {
    if (modal.open) $('warning').textContent = e.message
    else notify(e.message, true)
  } finally {
    busy = false
  }
}
document.addEventListener('click', (e) => {
  const control = e.target.closest('[data-action]')
  if (!control || busy) return
  const [name, id] = control.dataset.action.split(':')
  openAction(name, id)
})
modal.addEventListener('submit', (e) => {
  e.preventDefault()
  const [type, id] = modal.querySelector('.submit[type=submit]').value.split(':')
  const value = (key) => Number($(key).value)
  const cmd = { type }
  if (type === 'buy') cmd.items = cart().map(({ id, n }) => ({ id, n }))
  if (type === 'fast') {
    cmd.days = $('days') ? value('days') : 1
    cmd.enable = !!$('enable')?.checked
  }
  if (type === 'rule') {
    if (value('min') >= value('target')) {
      $('warning').textContent = 'Целевой запас должен быть больше порога.'
      return
    }
    Object.assign(cmd, { on: $('on').checked, min: value('min'), target: value('target') })
  }
  if (type === 'price') Object.assign(cmd, { id: Number(id), price: value('price') })
  if (type === 'take') cmd.amount = value('amount')
  act(cmd)
})
modal.addEventListener('input', () => {
  if ($('estimate')) estimate()
})
root.addEventListener('input', (e) => {
  if (e.target.id !== 'query') return
  search = e.target.value
  page = 0
  $('results').innerHTML = tab === 'stock' ? stockTable() : logTable()
})
root.addEventListener('change', (e) => {
  if (e.target.id === 'category') category = e.target.value
  else if (e.target.id === 'period') period = Number(e.target.value)
  else if (e.target.id === 'scope') scope = e.target.value
  else if (e.target.id === 'onlyAuto') onlyAuto = e.target.checked
  else return
  page = 0
  render()
})
try {
  const loaded = await dispatch()
  g = loaded.g
  rows = loaded.rows
  revision = loaded.revision
  render()
} catch (e) {
  root.textContent =
    'Не удалось открыть сохранение. ' +
    e.message +
    ' Проверьте доступ к локальному хранилищу или запустите серверную версию.'
}
