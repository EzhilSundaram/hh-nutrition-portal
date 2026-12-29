import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Pencil, Phone, PhoneCall, Trash2, UserPlus } from 'lucide-react'
import { CallDialog, ContactDialog, DeleteContactDialog } from './ActivityDialogs'
import { Alert } from './FormControls'
import { NewUserDialog } from './NewUserDialogs'
import PdfButton from './PdfButton'
import { useAuth } from '../context/useAuth'
import { followUpState, hasMeasures, isOpen } from '../lib/activity-rules'
import { formatDay, MEASURES, today } from '../lib/new-users'
import { exportContact } from '../lib/reports'

const STATUS_STYLES = {
  Converted: 'bg-pine-100 text-pine-900',
  'Not Interested': 'bg-sand-100 text-muted',
}
const small = 'btn-secondary px-2.5 py-1.5 text-xs'

function nextCall(contact) {
  const state = followUpState(contact, today())
  if (state === 'closed') return null
  if (state === 'undated') return 'No call planned'
  const day = formatDay(contact.next_follow_up_date)
  if (state === 'upcoming') return `Call on ${day}`
  return contact.next_follow_up_date === today() ? 'Call today' : `Call was due ${day}`
}

const callDay = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

/** People met at activities, with everything a coach does next: call, note, PDF, join the club. */
export default function ContactList({ contacts, showActivity = false, onChanged }) {
  const { user, profile } = useAuth()
  const [dialog, setDialog] = useState(null)
  const [pdfError, setPdfError] = useState('')
  const close = () => setDialog(null)
  const done = (message) => {
    close()
    onChanged(message)
  }

  return (
    <>
      {pdfError ? (
        <div className="p-4">
          <Alert>{pdfError}</Alert>
        </div>
      ) : null}
      <ul className="divide-y divide-pine-950/5">
        {contacts.map((c) => {
          const mine = c.logged_by_id === user.id
          const canEdit = (mine || profile?.role === 'super_admin') && c.status !== 'Converted' && c.activity
          const due = followUpState(c, today()) === 'due'
          const measured = MEASURES.filter((m) => c[m.key] != null)
          return (
            <li key={c.id} className="space-y-3 p-4 sm:px-5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold text-pine-950">{c.full_name}</p>
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_STYLES[c.status] ?? 'bg-pine-50 text-pine-900 ring-1 ring-pine-700/15'}`}>
                  {c.status === 'Converted' ? 'Joined the club' : c.status}
                </span>
                {nextCall(c) ? (
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${due ? 'bg-gold-100 text-gold-700 ring-1 ring-gold-700/15' : 'text-muted'}`}>{nextCall(c)}</span>
                ) : null}
              </div>
              <p className="text-xs text-muted">
                {[
                  c.mobile,
                  showActivity && c.activity && `${c.activity.kind}, ${formatDay(c.activity.held_on)}`,
                  showActivity && c.activity?.place,
                  !mine && c.logger?.full_name && `Met by ${c.logger.full_name}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {measured.length ? (
                <p className="text-sm text-ink">{measured.map((m) => `${m.label} ${c[m.key]}${m.unit ? ` ${m.unit}` : ''}`).join(' · ')}</p>
              ) : null}
              {c.calls.length ? (
                <details className="text-sm">
                  <summary className="cursor-pointer text-xs font-semibold text-pine-700">
                    {c.calls.length} call{c.calls.length === 1 ? '' : 's'}, last on {callDay(c.calls[0].created_at)}
                  </summary>
                  <ul className="mt-2 space-y-2">
                    {c.calls.map((n) => (
                      <li key={n.id} className="rounded-xl bg-sand-50 px-3 py-2">
                        <p className="break-words whitespace-pre-line text-ink">{n.note}</p>
                        <p className="text-xs text-muted">{[callDay(n.created_at), n.status_after, n.author?.full_name].filter(Boolean).join(' · ')}</p>
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
              <div className="flex flex-wrap gap-2">
                {isOpen(c) ? (
                  <a className={small} href={`tel:${c.mobile.replace(/[^\d+]/g, '')}`} aria-label={`Call ${c.full_name}`}>
                    <Phone className="size-3.5" aria-hidden="true" /> Call
                  </a>
                ) : null}
                {c.status !== 'Converted' ? (
                  <button type="button" className={small} onClick={() => setDialog({ type: 'call', contact: c })}>
                    <PhoneCall className="size-3.5" aria-hidden="true" /> Log call
                  </button>
                ) : null}
                {mine && isOpen(c) ? (
                  <button type="button" className={small} onClick={() => setDialog({ type: 'join', contact: c })}>
                    <UserPlus className="size-3.5" aria-hidden="true" /> Add as New User
                  </button>
                ) : null}
                {c.member?.[0] ? (
                  <Link className={small} to={`/readings/${c.member[0].id}`}>
                    Open their page
                  </Link>
                ) : null}
                {hasMeasures(c) ? <PdfButton className={small} label="PDF" make={() => exportContact(c)} onError={setPdfError} /> : null}
                {canEdit ? (
                  <>
                    <button type="button" className={small} onClick={() => setDialog({ type: 'edit', contact: c })}>
                      <Pencil className="size-3.5" aria-hidden="true" /> Edit
                    </button>
                    <button type="button" className={`${small} text-red-700 hover:bg-red-50`} onClick={() => setDialog({ type: 'delete', contact: c })}>
                      <Trash2 className="size-3.5" aria-hidden="true" /> Delete
                    </button>
                  </>
                ) : null}
              </div>
            </li>
          )
        })}
      </ul>
      {dialog?.type === 'call' ? <CallDialog contact={dialog.contact} onClose={close} onSaved={done} /> : null}
      {dialog?.type === 'join' ? <NewUserDialog contact={dialog.contact} onClose={close} onSaved={done} /> : null}
      {dialog?.type === 'edit' ? <ContactDialog activity={dialog.contact.activity} contact={dialog.contact} onClose={close} onSaved={done} /> : null}
      {dialog?.type === 'delete' ? <DeleteContactDialog contact={dialog.contact} onClose={close} onDeleted={done} /> : null}
    </>
  )
}
