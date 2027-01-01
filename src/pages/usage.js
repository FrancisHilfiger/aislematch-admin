import { h, clear, fmtDateTime, ago, plural } from '../lib.js'
import { card, stat, chart, hbars, pill, empty, modal, dataTable, skelBlock, COLORS } from '../ui.js'

const num = (n) => Number(n || 0).toLocaleString('en-AU')
const PLAT = { 'web-couple': 'Couple web app', 'web-vendor': 'Vendor portal', ios: 'iPhone app', android: 'Android app', unknown: 'Unknown' }
const PCOL = { 'web-couple': COLORS.ice, 'web-vendor': COLORS.gold, ios: COLORS.ink, android: COLORS.rose, unknown: COLORS.steel }

function sydneyStartOfDay(now = Date.now(), back = 0) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Australia/Sydney', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
  const p = Object.fromEntries(f.formatToParts(new Date(now)).map((x) => [x.type, x.value]))
  const sod = now - ((Number(p.hour) % 24) * 3600 + Number(p.minute) * 60 + Number(p.second)) * 1000 - (now % 1000)
  return sod - back * 86400000
}

function personOf(d, u) {
  const v = d.vendorByUser && d.vendorByUser.get(u.id), c = d.coupleByUser && d.coupleByUser.get(u.id)
  const name = [u.first_name, u.last_name].filter(Boolean).join(' ') || (c && c.derived && c.derived.display) || (v && v.business_name) || u.email || 'Unknown'
  const kind = u.user_type === 'vendor' ? 'Vendor' : u.user_type === 'couple' ? 'Couple' : (u.user_type || 'User')
  const detail = v ? v.business_name : c && c.derived ? c.derived.display : ''
  return { id: u.id, name, email: u.email || '', kind, detail, u }
}

function peopleModal(title, sub, rows, d, extra) {
  const table = dataTable({
    rows, pageSize: 25, search: (r) => `${r.name} ${r.email} ${r.detail}`, searchPlaceholder: 'Search people…',
    defaultSort: { col: 'when', dir: 'desc' }, empty: 'Nobody yet',
    onRow: extra && extra.onRow,
    columns: [
      { key: 'who', label: 'Who', render: (r) => h('div', null, h('div', { style: { fontWeight: 600 } }, r.name), h('div', { class: 'tiny' }, r.email)), sort: (r) => r.name.toLowerCase(), csv: (r) => `${r.name} <${r.email}>` },
      { key: 'kind', label: 'Type', render: (r) => pill(r.kind, r.kind === 'Vendor' ? 'gold' : 'info', true), sort: (r) => r.kind, csv: (r) => r.kind },
      { key: 'detail', label: 'Business / couple', render: (r) => r.detail || '—', sort: (r) => r.detail || '', csv: (r) => r.detail || '' },
      ...(extra && extra.cols ? extra.cols : []),
      { key: 'when', label: (extra && extra.whenLabel) || 'Last seen', render: (r) => h('div', null, fmtDateTime(r.when), h('div', { class: 'tiny' }, ago(r.when))), sort: (r) => (r.when ? new Date(r.when).getTime() : 0), csv: (r) => r.when || '', firstDir: 'desc' },
    ],
  })
  modal({ title, wide: true, body: h('div', null, sub ? h('div', { class: 'tiny', style: { marginBottom: '12px' } }, sub) : null, table.el || table) })
}

export async function renderUsage(C, view, d, act) {
  const now = Date.now()
  const today = sydneyStartOfDay(now)
  const people = d.users.filter((u) => u.user_type === 'vendor' || u.user_type === 'couple').map((u) => personOf(d, u))
  const uMap = new Map(people.map((p) => [p.id, p]))
  const within = (iso, from) => iso && new Date(iso).getTime() >= from

  const signedToday = people.filter((p) => within(p.u.auth && p.u.auth.last_sign_in_at, today)).map((p) => ({ ...p, when: p.u.auth.last_sign_in_at }))
  const activeToday = people.filter((p) => within(p.u.last_seen, today)).map((p) => ({ ...p, when: p.u.last_seen }))
  const active7 = people.filter((p) => within(p.u.last_seen, sydneyStartOfDay(now, 6))).map((p) => ({ ...p, when: p.u.last_seen }))
  const active30 = people.filter((p) => within(p.u.last_seen, sydneyStartOfDay(now, 29))).map((p) => ({ ...p, when: p.u.last_seen }))
  const newToday = people.filter((p) => within(p.u.created_at, today)).map((p) => ({ ...p, when: p.u.created_at }))
  const newWeek = people.filter((p) => within(p.u.created_at, sydneyStartOfDay(now, 6))).map((p) => ({ ...p, when: p.u.created_at }))
  const vendorsToday = activeToday.filter((p) => p.kind === 'Vendor').length, couplesToday = activeToday.filter((p) => p.kind === 'Couple').length
  const matchesToday = (d.matches || []).filter((m) => within(m.created_at, today))
  const bookingsToday = (d.bookings || []).filter((b) => within(b.created_at, today))
  const msgsToday = act && act.messages ? act.messages.filter((t) => within(t, today)).length : null

  const show = (t, sub, rows, wl) => peopleModal(t, sub, rows, d, { whenLabel: wl })

  view.appendChild(h('div', { class: 'grid g4' },
    stat('Signed in today', signedToday.length, 'Click to see who', { onClick: () => show('Signed in today', 'People who logged in since midnight (Sydney time).', signedToday, 'Signed in') }),
    stat('Active today', activeToday.length, `${couplesToday} couples · ${vendorsToday} vendors`, { onClick: () => show('Active today', 'Signed in or used the app today.', activeToday) }),
    stat('Active this week', active7.length, 'Last 7 days · click to see who', { onClick: () => show('Active in the last 7 days', null, active7) }),
    stat('Active this month', active30.length, 'Last 30 days · click to see who', { onClick: () => show('Active in the last 30 days', null, active30) })))
  view.appendChild(h('div', { class: 'grid g4', style: { marginTop: '12px' } },
    stat('New sign-ups today', newToday.length, 'Click to see who', { onClick: () => show('New sign-ups today', null, newToday, 'Joined') }),
    stat('New sign-ups this week', newWeek.length, 'Last 7 days', { onClick: () => show('New sign-ups in the last 7 days', null, newWeek, 'Joined') }),
    stat('Swipes that matched today', matchesToday.length, 'Couples matching with vendors', { onClick: () => matchesToday.length && peopleModal('Matches today', 'Couples who matched with a vendor today.', matchesToday.map((m) => { const c = d.coupleById.get(m.couple_id); const u = c && d.userById.get(c.user_id); const p = u ? personOf(d, u) : { id: m.couple_id, name: c && c.derived ? c.derived.display : 'Couple', email: '', kind: 'Couple', detail: '' }; return { ...p, detail: `matched ${d.nameOfVendor(m.vendor_id)}`, when: m.created_at } }), d, { whenLabel: 'Matched' }) }),
    stat('Bookings today', bookingsToday.length, msgsToday === null ? 'Booking requests made' : `${num(msgsToday)} messages sent today`)))

  const srcHost = h('div', { style: { marginTop: '16px' } })
  view.appendChild(srcHost)
  let srcRange = 1
  const srcOf = (r) => {
    if (r.on_waitlist) return 'From the waitlist'
    if (r.founding_invite) return 'Founding invite'
    if (r.ref_code || r.has_referrer) return 'Referral'
    if (r.user_type === 'vendor') return r.trial_source === 'launch_promo' ? 'Direct (launch promo)' : 'Direct sign-up'
    return 'Direct sign-up'
  }
  async function loadSources() {
    clear(srcHost)
    srcHost.appendChild(skelBlock(4))
    const from = new Date(sydneyStartOfDay(now, srcRange - 1)).toISOString()
    const { data, error } = await C.sb.rpc('admin_signup_sources', { p_from: from })
    clear(srcHost)
    const bar = h('div', { class: 'chips', style: { marginBottom: '14px' } }, [[1, 'Today'], [7, 'Last 7 days'], [30, 'Last 30 days'], [365, 'All time']].map(([n, l]) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(srcRange === n), onclick: () => { srcRange = n; loadSources() } }, l)))
    srcHost.appendChild(h('div', { class: 'row', style: { justifyContent: 'space-between', marginBottom: '8px' } }, h('h3', { style: { margin: 0 } }, 'Where sign-ups come from'), bar))
    if (error) { srcHost.appendChild(card('Sign-up sources', null, null, h('div', { class: 'note warn' }, 'Could not load sign-up sources: ' + error.message))); return }
    const rows = (data || []).map((r) => { const p = uMap.get(r.user_id) || { id: r.user_id, name: 'Unknown account', email: '', kind: r.user_type === 'vendor' ? 'Vendor' : 'Couple', detail: '' }; const src = srcOf(r); const extra = r.user_type === 'couple' && src === 'Direct sign-up' && r.how_heard ? `Said: ${String(r.how_heard).replace(/_/g, ' ')}` : ''; return { ...p, when: r.created_at, src, wl: !!r.on_waitlist, type: r.user_type, extra } })
    if (!rows.length) { srcHost.appendChild(card('Sign-up sources', null, null, empty('No sign-ups in this period', 'New accounts will show here with where they came from.'))); return }
    const wl = rows.filter((r) => r.wl), direct = rows.filter((r) => !r.wl)
    const cols = [{ key: 'src', label: 'Came from', render: (r) => h('div', null, r.src, r.extra ? h('div', { class: 'tiny' }, r.extra) : null), sort: (r) => r.src, csv: (r) => r.src + (r.extra ? ' (' + r.extra + ')' : '') }]
    const open = (t, list) => list.length && peopleModal(t, 'Matched by email against the waitlists.', list, d, { whenLabel: 'Joined', cols })
    srcHost.appendChild(h('div', { class: 'grid g3', style: { marginBottom: '12px' } },
      stat('New sign-ups', rows.length, `${rows.filter((r) => r.type === 'couple').length} couples · ${rows.filter((r) => r.type === 'vendor').length} vendors`, { onClick: () => open('All new sign-ups', rows) }),
      stat('From the waitlist', wl.length, `${rows.length ? Math.round((wl.length / rows.length) * 100) : 0}% of sign-ups`, { onClick: () => open('Sign-ups from the waitlist', wl) }),
      stat('Not on the waitlist', direct.length, 'Found us another way', { onClick: () => open('Sign-ups not on the waitlist', direct) })))
    const group = (type) => {
      const list = rows.filter((r) => r.type === type), m = new Map()
      list.forEach((r) => m.set(r.src, (m.get(r.src) || 0) + 1))
      return card(type === 'vendor' ? 'Vendors: where they came from' : 'Couples: where they came from', 'Click a line to see who', null,
        list.length ? h('div', null, ...[...m.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => h('div', { style: { cursor: 'pointer' }, onclick: () => open(`${type === 'vendor' ? 'Vendors' : 'Couples'}: ${k}`, list.filter((r) => r.src === k)) }, hbars([{ label: k, value: v, display: `${v} · ${Math.round((v / list.length) * 100)}%` }], { tone: 'gold' })))) : empty('None in this period'))
    }
    srcHost.appendChild(h('div', { class: 'grid g2' }, group('couple'), group('vendor')))
  }
  loadSources()

  const host = h('div', { style: { marginTop: '16px' } })
  view.appendChild(host)
  let range = 1

  async function load() {
    clear(host)
    host.appendChild(skelBlock(6))
    const from = new Date(sydneyStartOfDay(now, range - 1)).toISOString()
    const rpc = (fn) => C.sb.rpc(fn, { p_from: from })
    const [pg, dy, pp, hr] = await Promise.all([rpc('admin_usage_pages'), rpc('admin_usage_daily'), rpc('admin_usage_people'), rpc('admin_usage_hours')])
    clear(host)
    const bar = h('div', { class: 'chips', style: { marginBottom: '14px' } }, [[1, 'Today'], [7, 'Last 7 days'], [30, 'Last 30 days']].map(([n, l]) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(range === n), onclick: () => { range = n; load() } }, l)))
    host.appendChild(h('div', { class: 'row', style: { justifyContent: 'space-between', marginBottom: '8px' } }, h('h3', { style: { margin: 0 } }, 'Page and feature usage'), bar))
    const err = [pg, dy, pp, hr].find((r) => r.error)
    if (err) { host.appendChild(card('Usage tracking', null, null, h('div', { class: 'note warn' }, 'Could not load usage data: ' + err.error.message))); return }
    const pages = pg.data || [], daily = dy.data || [], ppl = pp.data || [], hours = hr.data || []
    if (!pages.length) {
      host.appendChild(card('Usage tracking', null, null, empty('No page views yet for this period', 'Page views are recorded from now on in the couple web app and the vendor portal. The phone apps start reporting once people update to the next app version.')))
      return
    }
    const totalViews = pages.reduce((a, r) => a + Number(r.views), 0)
    const users = new Set(ppl.map((r) => r.user_id)).size
    const sessions = daily.reduce((a, r) => a + Number(r.sessions), 0)
    host.appendChild(h('div', { class: 'grid g4', style: { marginBottom: '12px' } },
      stat('Page views', num(totalViews), range === 1 ? 'Today' : `Last ${range} days`), stat('People using the apps', num(users), 'Unique accounts'),
      stat('Sessions', num(sessions), 'Each visit or app open'), stat('Pages per session', sessions ? (totalViews / sessions).toFixed(1) : '—', 'Average depth')))

    // who visited which page
    const visitors = (page, plat) => {
      const m = new Map()
      ppl.filter((r) => r.page === page && (!plat || r.platform === plat)).forEach((r) => { const e = m.get(r.user_id) || { views: 0, last: r.last_at }; e.views += Number(r.views); if (r.last_at > e.last) e.last = r.last_at; m.set(r.user_id, e) })
      const rows = [...m.entries()].map(([id, e]) => { const p = uMap.get(id) || { id, name: 'Unknown account', email: '', kind: '', detail: '' }; return { ...p, views: e.views, when: e.last } })
      peopleModal(`${page}${plat ? ' · ' + (PLAT[plat] || plat) : ''}`, 'Everyone who opened this page in the period.', rows, d, { whenLabel: 'Last visited', cols: [{ key: 'views', label: 'Views', render: (r) => num(r.views), sort: (r) => r.views, csv: (r) => r.views, align: 'right' }] })
    }
    host.appendChild(card('Most used pages', 'Click a page to see who opened it', null, dataTable({
      rows: pages, pageSize: 15, search: (r) => `${r.page} ${PLAT[r.platform] || r.platform}`, searchPlaceholder: 'Search pages…', defaultSort: { col: 'views', dir: 'desc' }, empty: 'No pages',
      onRow: (r) => visitors(r.page, r.platform),
      columns: [
        { key: 'page', label: 'Page', render: (r) => h('div', { style: { fontWeight: 600 } }, r.page), sort: (r) => r.page, csv: (r) => r.page },
        { key: 'plat', label: 'Where', render: (r) => pill(PLAT[r.platform] || r.platform, '', true), sort: (r) => r.platform, csv: (r) => PLAT[r.platform] || r.platform },
        { key: 'views', label: 'Views', render: (r) => num(r.views), sort: (r) => Number(r.views), csv: (r) => r.views, align: 'right', firstDir: 'desc' },
        { key: 'users', label: 'People', render: (r) => num(r.users), sort: (r) => Number(r.users), csv: (r) => r.users, align: 'right', firstDir: 'desc' },
        { key: 'sess', label: 'Sessions', render: (r) => num(r.sessions), sort: (r) => Number(r.sessions), csv: (r) => r.sessions, align: 'right', firstDir: 'desc' },
      ],
    }).el, { flush: true }))

    // daily trend
    if (range > 1) {
      const dates = [...new Set(daily.map((r) => r.day))].sort()
      const plats = [...new Set(daily.map((r) => r.platform))]
      host.appendChild(card('Page views per day', 'Stacked by where people used Aisle Match', null, chart({
        labels: dates.map((x) => x.slice(8) + '/' + x.slice(5, 7)), kind: 'bars', height: 230,
        series: plats.map((pl) => ({ name: PLAT[pl] || pl, color: PCOL[pl] || COLORS.steel, values: dates.map((dt) => Number((daily.find((r) => r.day === dt && r.platform === pl) || {}).views || 0)) })),
      })))
    }

    // platforms + hours
    const byPlat = new Map(); pages.forEach((r) => byPlat.set(r.platform, (byPlat.get(r.platform) || 0) + Number(r.views)))
    const hv = Array.from({ length: 24 }, (_, i) => Number((hours.find((r) => r.hour === i) || {}).views || 0))
    host.appendChild(h('div', { class: 'grid g2' },
      card('Where people use it', 'Page views by app', null, hbars([...byPlat.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: PLAT[k] || k, value: v, display: `${num(v)} · ${Math.round((v / totalViews) * 100)}%`, color: PCOL[k] })))),
      card('Busiest times of day', 'Page views by hour (Sydney time)', null, chart({ labels: hv.map((_, i) => String(i)), kind: 'bars', height: 200, series: [{ name: 'Views', color: COLORS.gold, values: hv }] }))))

    // most active people
    const per = new Map()
    ppl.forEach((r) => { const e = per.get(r.user_id) || { views: 0, pages: new Map(), first: r.first_at, last: r.last_at }; e.views += Number(r.views); e.pages.set(r.page, (e.pages.get(r.page) || 0) + Number(r.views)); if (r.first_at < e.first) e.first = r.first_at; if (r.last_at > e.last) e.last = r.last_at; per.set(r.user_id, e) })
    const rows = [...per.entries()].map(([id, e]) => ({ ...(uMap.get(id) || { id, name: 'Unknown account', email: '', kind: '', detail: '' }), views: e.views, pagesN: e.pages.size, pagesMap: e.pages, first: e.first, when: e.last }))
    host.appendChild(card('Most active people', 'Click someone to see every page they used', null, dataTable({
      rows, pageSize: 15, search: (r) => `${r.name} ${r.email} ${r.detail}`, searchPlaceholder: 'Search people…', defaultSort: { col: 'views', dir: 'desc' }, empty: 'Nobody yet',
      onRow: (r) => modal({ title: r.name, wide: true, body: h('div', null, h('div', { class: 'tiny', style: { marginBottom: '12px' } }, `${r.email} · ${r.kind}${r.detail ? ' · ' + r.detail : ''} · first seen ${fmtDateTime(r.first)} · last ${fmtDateTime(r.when)}`),
        hbars([...r.pagesMap.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: k, value: v, display: plural(v, 'view') })), { tone: 'gold' })) }),
      columns: [
        { key: 'who', label: 'Who', render: (r) => h('div', null, h('div', { style: { fontWeight: 600 } }, r.name), h('div', { class: 'tiny' }, r.detail || r.email)), sort: (r) => r.name.toLowerCase(), csv: (r) => `${r.name} <${r.email}>` },
        { key: 'kind', label: 'Type', render: (r) => pill(r.kind || '—', r.kind === 'Vendor' ? 'gold' : 'info', true), sort: (r) => r.kind, csv: (r) => r.kind },
        { key: 'views', label: 'Page views', render: (r) => num(r.views), sort: (r) => r.views, csv: (r) => r.views, align: 'right', firstDir: 'desc' },
        { key: 'pagesN', label: 'Different pages', render: (r) => num(r.pagesN), sort: (r) => r.pagesN, csv: (r) => r.pagesN, align: 'right', firstDir: 'desc' },
        { key: 'when', label: 'Last seen', render: (r) => fmtDateTime(r.when), sort: (r) => new Date(r.when).getTime(), csv: (r) => r.when, firstDir: 'desc' },
      ],
    }).el, { flush: true }))
  }
  await load()
}
