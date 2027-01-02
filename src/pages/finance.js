import { h, clear, fmtDate, fmtDateTime, ago, cap, fmtMoney } from '../lib.js'
import { dataTable, card, stat, pill, empty, btn, toast, modal, field, confirmDialog } from '../ui.js'
import { loading } from './shared.js'

const ADMINS = ['chevvy@aislematch.com.au', 'kass@aislematch.com.au', 'kerri@aislematch.com.au']
const SUPER = 'chevvy@aislematch.com.au'
const EXPENSE_CATS = ['Software and subscriptions', 'Hosting and infrastructure', 'Marketing and advertising', 'Payment and app store fees', 'Professional fees', 'Travel', 'Equipment', 'Wages and contractors', 'Insurance', 'Events and expos', 'Other']
const INCOME_CATS = ['Subscriptions (Stripe)', 'Subscriptions (Apple)', 'Grants and funding', 'Capital contribution', 'Other income']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const cents = (n) => Number(n || 0) / 100
const money = (n) => fmtMoney(cents(n), 2)
const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
const name = (e) => cap(String(e || '').split('@')[0])

function dropdown(options, value, onChange, label) {
  let cur = value
  const btnEl = h('button', { type: 'button', class: 'input ddbtn', 'aria-haspopup': 'listbox' }, h('span', { class: 'ddv' }, cur || label || 'Choose'), h('span', { class: 'ddc' }, '▾'))
  const list = h('div', { class: 'ddlist hidden', role: 'listbox' })
  const wrap = h('div', { class: 'dd' }, btnEl, list)
  const close = () => list.classList.add('hidden')
  const fill = (opts) => {
    clear(list)
    opts.forEach((o) => list.appendChild(h('button', { type: 'button', class: 'ddopt' + (o === cur ? ' on' : ''), onclick: () => { cur = o; btnEl.firstChild.textContent = o; close(); fill(opts); onChange && onChange(o) } }, o)))
  }
  fill(options)
  btnEl.addEventListener('click', (e) => { e.stopPropagation(); list.classList.toggle('hidden') })
  document.addEventListener('click', (e) => { if (!wrap.contains(e.target)) close() })
  wrap.get = () => cur
  wrap.setOptions = (opts, keep) => { if (!keep) { cur = opts[0]; btnEl.firstChild.textContent = cur } fill(opts) }
  return wrap
}

function datePick(value) {
  let cur = value ? new Date(value + 'T00:00:00') : new Date()
  let view = new Date(cur.getFullYear(), cur.getMonth(), 1)
  const btnEl = h('button', { type: 'button', class: 'input ddbtn' }, h('span', { class: 'ddv' }, fmtDate(iso(cur))), h('span', { class: 'ddc' }, '▾'))
  const pop = h('div', { class: 'dpop hidden' })
  const wrap = h('div', { class: 'dd' }, btnEl, pop)
  const draw = () => {
    clear(pop)
    const head = h('div', { class: 'dph' },
      h('button', { type: 'button', class: 'dpn', onclick: () => { view = new Date(view.getFullYear(), view.getMonth() - 1, 1); draw() } }, '‹'),
      h('span', null, MONTHS[view.getMonth()] + ' ' + view.getFullYear()),
      h('button', { type: 'button', class: 'dpn', onclick: () => { view = new Date(view.getFullYear(), view.getMonth() + 1, 1); draw() } }, '›'))
    const grid = h('div', { class: 'dpg' }, ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => h('span', { class: 'dpw' }, d)))
    const first = (view.getDay() + 6) % 7
    for (let i = 0; i < first; i++) grid.appendChild(h('span'))
    const days = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate()
    for (let d = 1; d <= days; d++) {
      const dt = new Date(view.getFullYear(), view.getMonth(), d)
      grid.appendChild(h('button', { type: 'button', class: 'dpd' + (iso(dt) === iso(cur) ? ' on' : ''), onclick: () => { cur = dt; btnEl.firstChild.textContent = fmtDate(iso(cur)); pop.classList.add('hidden') } }, String(d)))
    }
    pop.append(head, grid)
  }
  draw()
  btnEl.addEventListener('click', (e) => { e.stopPropagation(); pop.classList.toggle('hidden') })
  document.addEventListener('click', (e) => { if (!wrap.contains(e.target)) pop.classList.add('hidden') })
  wrap.get = () => iso(cur)
  return wrap
}

async function request(C, type, summary, payload) {
  const { error } = await C.sb.rpc('admin_request_approval', { p_type: type, p_summary: summary, p_payload: payload })
  if (error) { toast(error.message, true); return false }
  toast('Sent for approval. It needs all three of you to approve before it happens.')
  return true
}

function entryModal(C, done) {
  let kind = 'expense'
  const desc = h('input', { class: 'input', placeholder: 'What was it for' })
  const supplier = h('input', { class: 'input', placeholder: 'Who was paid or who paid us' })
  const amount = h('input', { class: 'input', inputmode: 'decimal', placeholder: '0.00' })
  const gst = h('input', { class: 'input', inputmode: 'decimal', placeholder: '0.00' })
  const notes = h('textarea', { class: 'textarea', style: { minHeight: '70px' }, placeholder: 'Notes for the other two approvers (optional)' })
  const date = datePick(iso(new Date()))
  const cat = dropdown(EXPENSE_CATS, EXPENSE_CATS[0])
  const kindDd = dropdown(['Expense', 'Income'], 'Expense', (v) => { kind = v.toLowerCase(); cat.setOptions(kind === 'expense' ? EXPENSE_CATS : INCOME_CATS) })
  const file = h('input', { type: 'file', accept: 'image/*,application/pdf', class: 'hidden' })
  const fileBtn = h('button', { type: 'button', class: 'btn', onclick: () => file.click() }, 'Attach receipt')
  const fileLbl = h('span', { class: 'tiny', style: { marginLeft: '10px' } }, 'JPG, PNG or PDF')
  file.addEventListener('change', () => { fileLbl.textContent = file.files[0] ? file.files[0].name : 'JPG, PNG or PDF' })
  const m = modal({
    title: 'Add a finance entry',
    body: h('div', { class: 'stack' },
      h('div', { class: 'note' }, 'Every entry goes to Kass, Kerri and Chevvy. It is added to the books once all three approve.'),
      field('Type', kindDd), field('Date', date), field('Description', desc), field('Supplier or payer', supplier), field('Category', cat),
      h('div', { class: 'grid g2' }, field('Total amount (A$, incl. GST)', amount), field('GST in that amount (A$)', gst)),
      h('div', null, fileBtn, fileLbl, file), field('Notes', notes)),
    footer: [btn('Cancel', () => m.close()), btn('Send for approval', async (e) => {
      const amt = Math.round(parseFloat(String(amount.value).replace(/[^0-9.]/g, '')) * 100)
      const g = Math.round(parseFloat(String(gst.value).replace(/[^0-9.]/g, '') || '0') * 100)
      if (!desc.value.trim() || !(amt >= 0) || isNaN(amt)) { toast('Add a description and an amount', true); return }
      const b = e.currentTarget; b.disabled = true
      let path = null
      if (file.files[0]) {
        const f = file.files[0]
        path = new Date().getFullYear() + '/' + Date.now() + '-' + f.name.replace(/[^A-Za-z0-9._-]/g, '_')
        const up = await C.sb.storage.from('finance-receipts').upload(path, f, { contentType: f.type })
        if (up.error) { toast('Receipt upload failed: ' + up.error.message, true); b.disabled = false; return }
      }
      const kindNow = kindDd.get().toLowerCase()
      const ok = await request(C, 'entry_create', `${cap(kindNow)}: ${desc.value.trim()} (${fmtMoney(amt / 100, 2)})`, { kind: kindNow, entry_date: date.get(), description: desc.value.trim(), supplier: supplier.value.trim() || null, category: cat.get(), amount_cents: amt, gst_cents: g, receipt_path: path, notes: notes.value.trim() || null })
      b.disabled = false
      if (ok) { m.close(); done && done() }
    }, 'primary')],
  })
}

async function openReceipt(C, path) {
  const { data, error } = await C.sb.storage.from('finance-receipts').createSignedUrl(path, 120)
  if (error) { toast('Could not open that receipt', true); return }
  window.open(data.signedUrl, '_blank', 'noopener')
}

function fy(dateStr) { const d = new Date(dateStr + 'T00:00:00'); return d.getMonth() >= 6 ? d.getFullYear() + 1 : d.getFullYear() }

function overview(C, entries, stripe, approvals) {
  const box = h('div', { class: 'stack' })
  const now = new Date(); const curFy = now.getMonth() >= 6 ? now.getFullYear() + 1 : now.getFullYear()
  const inFy = entries.filter((e) => fy(e.entry_date) === curFy)
  const inc = inFy.filter((e) => e.kind === 'income').reduce((a, e) => a + Number(e.amount_cents), 0)
  const exp = inFy.filter((e) => e.kind === 'expense').reduce((a, e) => a + Number(e.amount_cents), 0)
  const gstIn = inFy.filter((e) => e.kind === 'income').reduce((a, e) => a + Number(e.gst_cents), 0)
  const gstOut = inFy.filter((e) => e.kind === 'expense').reduce((a, e) => a + Number(e.gst_cents), 0)
  const pending = approvals.filter((a) => a.status === 'pending').length
  box.appendChild(h('div', { class: 'grid g4' },
    stat('Income this financial year', money(inc), `FY${curFy - 1}/${String(curFy).slice(2)} · logged entries`),
    stat('Expenses this financial year', money(exp), 'Logged entries'),
    stat('Net position', money(inc - exp), inc - exp >= 0 ? 'Ahead' : 'Behind'),
    stat('GST to account for', money(gstIn - gstOut), `${money(gstIn)} collected · ${money(gstOut)} paid`)))
  box.appendChild(h('div', { class: 'grid g4' },
    stat('Stripe MRR', stripe ? fmtMoney(stripe.mrr) : '—', 'Live from Stripe'),
    stat('Stripe balance', stripe && stripe.balance ? fmtMoney(stripe.balance.available) : '—', stripe && stripe.balance ? fmtMoney(stripe.balance.pending) + ' pending' : ''),
    stat('Trials due to start paying', stripe ? fmtMoney(stripe.mrr_trial) : '—', 'Per month once trials end'),
    stat('Waiting on approval', pending, pending ? 'Open the Approvals tab' : 'Nothing pending', pending ? { tone: 'warn' } : undefined)))
  const byMonth = new Map()
  entries.forEach((e) => { const k = e.entry_date.slice(0, 7); const r = byMonth.get(k) || { k, inc: 0, exp: 0 }; if (e.kind === 'income') r.inc += Number(e.amount_cents); else r.exp += Number(e.amount_cents); byMonth.set(k, r) })
  const rows = [...byMonth.values()].sort((a, b) => b.k.localeCompare(a.k))
  box.appendChild(card('By month', 'Income and expenses from approved entries', null, rows.length ? dataTable({ rows, idOf: (r) => r.k, pageSize: 12, columns: [
    { key: 'm', label: 'Month', render: (r) => MONTHS[Number(r.k.slice(5)) - 1] + ' ' + r.k.slice(0, 4), sort: (r) => r.k, firstDir: 'desc' },
    { key: 'i', label: 'Income', render: (r) => money(r.inc), sort: (r) => r.inc },
    { key: 'e', label: 'Expenses', render: (r) => money(r.exp), sort: (r) => r.exp },
    { key: 'n', label: 'Net', render: (r) => money(r.inc - r.exp), sort: (r) => r.inc - r.exp }] }) : empty('No entries yet', 'Add your first income or expense in the Ledger tab.'), { flush: true }))
  box.appendChild(card('Apple App Store', 'Apple pays monthly, about 30 to 45 days after its fiscal month ends, in AUD to the company bank account.', null, h('div', { class: 'tiny' }, 'When an Apple payout lands, add it as income under "Subscriptions (Apple)" with the receipt from App Store Connect so it lines up with the bank.')))
  return box
}

function ledger(C, entries, reload) {
  const box = h('div', { class: 'stack' })
  box.appendChild(h('div', null, btn('Add entry', () => entryModal(C, reload), 'primary', 'plus')))
  box.appendChild(card('Ledger', 'Every approved entry. Changes and removals need all three approvals.', null, dataTable({
    rows: entries, search: (e) => `${e.description} ${e.supplier || ''} ${e.category || ''}`, searchPlaceholder: 'Search the ledger', exportName: 'aisle-match-ledger.csv', pageSize: 25, defaultSort: { col: 'd', dir: 'desc' },
    filters: [{ label: 'Type', options: [['income', 'Income'], ['expense', 'Expense']], test: (e, v) => e.kind === v }],
    columns: [
      { key: 'd', label: 'Date', render: (e) => fmtDate(e.entry_date), sort: (e) => e.entry_date, csv: (e) => e.entry_date, firstDir: 'desc' },
      { key: 'k', label: 'Type', render: (e) => pill(cap(e.kind), e.kind === 'income' ? 'ok' : '', true), sort: (e) => e.kind, csv: (e) => e.kind },
      { key: 'x', label: 'Description', render: (e) => h('div', null, h('div', { style: { fontWeight: 600 } }, e.description), h('div', { class: 'tiny' }, [e.supplier, e.category].filter(Boolean).join(' · '))), sort: (e) => e.description, csv: (e) => e.description },
      { key: 's', label: 'Source', render: (e) => cap(e.source), sort: (e) => e.source, csv: (e) => e.source },
      { key: 'a', label: 'Amount', render: (e) => (e.kind === 'expense' ? '-' : '') + money(e.amount_cents), sort: (e) => Number(e.amount_cents), csv: (e) => cents(e.amount_cents) },
      { key: 'g', label: 'GST', render: (e) => money(e.gst_cents), sort: (e) => Number(e.gst_cents), csv: (e) => cents(e.gst_cents) },
      { key: 'r', label: 'Receipt', render: (e) => e.receipt_path ? h('button', { class: 'linkbtn', onclick: () => openReceipt(C, e.receipt_path) }, 'View') : h('span', { class: 'tiny' }, 'None') },
      { key: 'o', label: '', render: (e) => h('button', { class: 'linkbtn', onclick: async () => { if (await confirmDialog({ title: 'Request removal?', body: 'This asks Kass, Kerri and Chevvy to approve removing this entry from the books.', confirm: 'Request removal' })) { if (await request(C, 'entry_delete', `Remove: ${e.description} (${money(e.amount_cents)})`, { id: e.id })) reload() } } }, 'Remove') },
    ] }), { flush: true }))
  return box
}

function approvalsTab(C, approvals, reload) {
  const box = h('div', { class: 'stack' })
  const me = C.me.email
  const pend = approvals.filter((a) => a.status === 'pending')
  const hist = approvals.filter((a) => a.status !== 'pending')
  box.appendChild(h('div', { class: 'note' }, 'Anything that changes the books or money needs all three of Chevvy, Kass and Kerri to approve. One rejection stops it.'))
  const vote = async (a, v) => {
    const { data, error } = await C.sb.rpc('admin_vote_approval', { p_id: a.id, p_vote: v, p_note: null })
    if (error) { toast(error.message, true); return }
    toast(data === 'approved' ? 'All three approved. Done.' : data === 'rejected' ? 'Rejected.' : 'Your approval is recorded.')
    reload()
  }
  const row = (a) => {
    const votes = Object.fromEntries((a.votes || []).map((x) => [x.admin_email, x.vote]))
    const mine = votes[me]
    const chips = h('div', { class: 'row', style: { gap: '6px', flexWrap: 'wrap' } }, ADMINS.map((e) => pill(name(e) + (votes[e] === 'approve' ? ' approved' : votes[e] === 'reject' ? ' rejected' : ' waiting'), votes[e] === 'approve' ? 'ok' : votes[e] === 'reject' ? 'bad' : 'warn', true)))
    const actions = a.status === 'pending' ? h('div', { class: 'row', style: { gap: '8px' } },
      mine !== 'approve' ? btn('Approve', () => vote(a, 'approve'), 'primary') : null,
      btn('Reject', () => vote(a, 'reject')),
      a.requested_by === me || me === SUPER ? btn('Cancel request', async () => { const { error } = await C.sb.rpc('admin_cancel_approval', { p_id: a.id }); if (error) toast(error.message, true); else reload() }) : null) : pill(cap(a.status), a.status === 'approved' ? 'ok' : 'bad', true)
    return h('div', { class: 'card' }, h('div', { class: 'cb', style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
      h('div', { style: { fontWeight: 600 } }, a.summary),
      h('div', { class: 'tiny' }, `Requested by ${name(a.requested_by)} · ${ago(a.created_at)} · ${fmtDateTime(a.created_at)}`),
      chips, actions))
  }
  box.appendChild(pend.length ? h('div', { class: 'stack' }, pend.map(row)) : card('Nothing waiting', null, null, h('div', { class: 'tiny' }, 'No requests are waiting on anyone.')))
  if (hist.length) box.appendChild(card('History', 'Latest 200 requests', null, h('div', { class: 'stack' }, hist.slice(0, 30).map(row)), {}))
  return box
}

function xeroTab(C) {
  return h('div', { class: 'stack' },
    card('Xero', 'Link the company Xero file so receipts, bills and bank lines sit next to the rest of the finance section.', null, h('div', { class: 'stack' },
      h('div', { class: 'pill warn nodot' }, 'Not connected yet'),
      h('div', { class: 'tiny' }, 'Connecting needs a Xero developer app created under the company login, so the connection is authorised by you and not by anyone else. Once it is connected, receipts uploaded here are pushed to Xero as draft bills, and Xero invoices and bank lines are pulled into the ledger.'))))
}

export async function renderFinance(C, view) {
  loading(view, 6)
  let entries = [], approvals = [], stripe = null, err = null
  const load = async () => {
    const [e, a] = await Promise.all([C.sb.rpc('admin_list_finance'), C.sb.rpc('admin_list_approvals')])
    if (e.error) throw e.error
    entries = e.data || []; approvals = a.data || []
  }
  try { await load() } catch (e) { err = e }
  try { stripe = await C.store.stripe() } catch (e) { stripe = null }
  clear(view)
  if (err) { view.appendChild(h('div', { class: 'note bad' }, 'Finance could not load: ' + err.message)); return }
  let tab = 'overview'
  const body = h('div')
  const bar = h('div', { class: 'row', style: { gap: '8px', marginBottom: '16px', flexWrap: 'wrap' } })
  const paint = () => {
    clear(bar)
    const pend = approvals.filter((a) => a.status === 'pending').length
    ;[['overview', 'Overview'], ['ledger', 'Ledger'], ['approvals', 'Approvals' + (pend ? ` (${pend})` : '')], ['xero', 'Xero']].forEach(([id, l]) => bar.appendChild(h('button', { class: 'btn pillbtn' + (tab === id ? ' primary' : ''), onclick: () => { tab = id; paint() } }, l)))
    clear(body)
    const reload = async () => { try { await load() } catch (e) { toast(e.message, true) } paint() }
    body.appendChild(tab === 'overview' ? overview(C, entries, stripe, approvals) : tab === 'ledger' ? ledger(C, entries, reload) : tab === 'approvals' ? approvalsTab(C, approvals, reload) : xeroTab(C))
  }
  view.append(bar, body)
  paint()
}
