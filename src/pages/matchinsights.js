import { h, clear, plural } from '../lib.js'
import { card, stat, hbars, pill, empty, skelBlock } from '../ui.js'

export function renderMatchInsights(C, view) {
  const host = h('div', { style: { marginTop: '16px' } })
  view.appendChild(host)
  let excl = true
  async function load() {
    clear(host)
    host.appendChild(skelBlock(4))
    const { data: r, error } = await C.sb.rpc('admin_match_insights', { p_exclude_test: excl })
    clear(host)
    const bar = h('div', { class: 'chips' }, [[true, 'Real accounts only'], [false, 'Include team and test accounts']].map(([v, l]) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(excl === v), onclick: () => { excl = v; load() } }, l)))
    host.appendChild(h('div', { class: 'row', style: { justifyContent: 'space-between', marginBottom: '8px' } }, h('h3', { style: { margin: 0 } }, 'Matches: who couples are saving'), bar))
    if (error || !r) { host.appendChild(card('Match insights', null, null, h('div', { class: 'note warn' }, 'Could not load match insights: ' + (error ? error.message : 'no data')))); return }
    const reach = r.live_vendors ? Math.round((r.live_saved / r.live_vendors) * 100) : 0
    host.appendChild(h('div', { class: 'grid g4', style: { marginBottom: '12px' } },
      stat('Saves', r.saves, `${plural(r.couples, 'couple')} saving, ${r.avg_per_couple || 0} each on average`),
      stat('Live vendors saved', `${r.live_saved} of ${r.live_vendors}`, `${reach}% have been picked at least once`),
      stat('Spread', `${r.top5_share}%`, `of saves go to the top 5 vendors (top 10: ${r.top10_share}%)`, { tone: r.top5_share > 50 ? 'warn' : 'ok' }),
      stat('Vendors with 5+ saves', r.five_plus, `${r.one_save} have just one, most saved has ${r.max_per_vendor || 0}`)))
    if (!r.saves) { host.appendChild(card('Match insights', null, null, empty('No saves yet'))); return }
    host.appendChild(h('div', { class: 'grid g2', style: { marginBottom: '12px' } },
      card('Most saved vendors', 'Click a vendor to open them', null, h('div', { class: 'list' }, (r.top_vendors || []).map((v) => h('div', { class: 'li click', onclick: () => C.open.vendor(v.vendor_id) }, h('div', { class: 'grow', style: { minWidth: 0 } }, h('div', { class: 'trunc' }, v.name), h('div', { class: 'tiny trunc' }, [v.cats, v.state].filter(Boolean).join(' · '))), v.founding ? pill('Founding', 'gold', true) : null, pill(plural(v.n, 'save'), '', true)))), { flush: true }),
      card('Saves by category', 'Saves, vendors picked and live vendors in that category', null, (r.by_category || []).length ? hbars(r.by_category.map((c) => ({ label: c.cat, value: c.saves, display: `${c.saves} saves · ${c.vendors_saved} of ${c.live} vendors` })), { tone: 'gold' }) : empty('No data'))))
    host.appendChild(h('div', { class: 'grid g2' },
      card('Saves by vendor state', null, null, (r.by_state || []).length ? hbars(r.by_state.map((s) => ({ label: s.state, value: s.saves, display: `${s.saves} · ${plural(s.vendors_saved, 'vendor')}` })), {}) : empty('No data')),
      card('Live vendors nobody has saved yet', `${(r.no_saves || []).length} vendors. Good ones to nudge about photos and packages.`, null, (r.no_saves || []).length ? h('div', { class: 'list', style: { maxHeight: '360px', overflowY: 'auto' } }, r.no_saves.map((v) => h('div', { class: 'li click', onclick: () => C.open.vendor(v.vendor_id) }, h('div', { class: 'grow', style: { minWidth: 0 } }, h('div', { class: 'trunc' }, v.name), h('div', { class: 'tiny trunc' }, [v.cats, v.state].filter(Boolean).join(' · ')))))) : empty('Every live vendor has been saved'), { flush: true })))
    if (r.excluded) host.appendChild(h('div', { class: 'tiny', style: { marginTop: '8px' } }, excl ? `${plural(r.excluded, 'save')} from team and test accounts left out.` : 'Includes team and test accounts.'))
  }
  load()
}
