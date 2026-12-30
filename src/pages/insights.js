import { h, clear, ago, fmtMoney, fmtDate, plural } from '../lib.js'
import { card, stat, hbars, empty, btn, toast, confirmDialog, field } from '../ui.js'
import { loading } from './shared.js'

export async function renderInsights(C, view) {
  loading(view, 6)
  let d
  try { d = await C.store.insights() } catch (e) { clear(view); view.appendChild(empty('Could not load insights', e.message)); return }
  clear(view)
  const t = d.totals
  view.appendChild(h('div', { class: 'hb' }, h('div', { class: 'fxg' }), h('div', { class: 'fxn' }), h('div', { class: 'in' },
    h('h1', null, fmtMoney(d.mrr)), h('p', null, 'Monthly revenue from ' + plural(t.paying, 'paying vendor') + '. ' + fmtMoney(d.arr) + ' annual run rate.'),
    h('div', { class: 'big' }, h('div', null, h('b', { class: 'num' }, String(t.trialing)), h('span', null, 'in free trial')), h('div', null, h('b', { class: 'num' }, String(d.week.vendors)), h('span', null, 'new vendors this week')), h('div', null, h('b', { class: 'num' }, String(d.week.couples)), h('span', null, 'new couples this week'))))))
  view.appendChild(h('div', { class: 'grid g4' },
    stat('Vendors live', t.live, 'of ' + t.vendors + ' total'), stat('Featured', t.featured), stat('Founding vendors', t.founding), stat('Documents to review', d.pendingDocs, null, { onClick: () => C.go('documents'), tone: d.pendingDocs ? 'warn' : '' })))
  view.appendChild(h('div', { class: 'sp16' }))

  const open = (id) => C.open.vendor(id)
  const list = (rows, sub, act) => rows.length ? h('div', { class: 'list' }, rows.map((r) => h('div', { class: 'li' },
    h('button', { class: 'linkbtn grow', style: { textAlign: 'left' }, onclick: () => open(r.id) }, h('div', { class: 'trunc' }, r.name || r.email || 'Vendor'), h('div', { class: 'tiny' }, sub(r))), act ? act(r) : null))) : h('div', { class: 'small muted' }, 'Nothing here. Nice.')
  const nudge = (rows, title, body) => btn('Message all', async () => {
    if (!await confirmDialog({ title: 'Message ' + plural(rows.length, 'vendor'), body: '"' + title + '" will appear in their in-app notifications.', confirmText: 'Send' })) return
    let ok = 0
    for (const r of rows) { try { await C.store.plus('vendor_notify', { vendor_id: r.id, title, body }); ok++ } catch (e) { /* skip */ } }
    toast('Sent to ' + ok)
  }, 'ghost sm')

  const cols = h('div', { class: 'grid g2' })
  cols.append(
    card('Trials ending soon', 'Convert these first', d.trialsEnding.length ? nudge(d.trialsEnding, 'Your free trial ends soon', 'Add your payment details in Billing to keep your listing live and keep receiving leads.') : null, list(d.trialsEnding, (r) => (r.days <= 0 ? 'Ended' : 'Ends in ' + plural(r.days, 'day')) + ' · ' + fmtDate(r.at))),
    card('Failed payments', 'Past due or retrying', null, list(d.failed, (r) => plural(r.fails || 0, 'failed attempt') + (r.at ? ' · ' + ago(r.at) : ''))),
    card('Cancelling at period end', 'Win these back', null, list(d.cancelling, (r) => 'Ends ' + fmtDate(r.at))),
    card('Profiles that need work', 'Under 60% complete but live', d.incomplete.length ? nudge(d.incomplete, 'Finish your profile to get more matches', 'Couples swipe on photos and packages. Complete profiles get far more saves.') : null, list(d.incomplete, (r) => r.pct + '% complete')),
    card('Gone quiet', 'Paying or trialling, not seen for 3+ weeks', d.dormant.length ? nudge(d.dormant, 'Couples are waiting to hear from you', 'Open the app to check new leads and messages.') : null, list(d.dormant, (r) => 'Last seen ' + ago(r.seen))),
    card('Vendors by state', null, null, hbars(Object.entries(d.byState).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: k, value: v })))))
  view.appendChild(cols)
}
