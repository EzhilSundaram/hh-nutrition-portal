import { useCallback, useEffect, useMemo, useState } from 'react'
import { LoaderCircle, Search } from 'lucide-react'
import AppShell from '../components/AppShell'
import ContactList from '../components/ContactList'
import { Alert } from '../components/FormControls'
import { useAuth } from '../context/useAuth'
import { listContacts } from '../lib/activities'
import { followUpState } from '../lib/activity-rules'
import { today } from '../lib/new-users'

const TABS = [
  ['due', 'Due'],
  ['upcoming', 'Upcoming'],
  ['undated', 'No date'],
  ['closed', 'Closed'],
]

/** Who to call: everyone met at an activity, sorted by when their next call is due. */
export default function FollowUps() {
  const { user } = useAuth()
  const [contacts, setContacts] = useState(null)
  const [mineOnly, setMineOnly] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [tab, setTab] = useState('due')
  const [query, setQuery] = useState('')

  const load = useCallback(
    () =>
      listContacts()
        .then((rows) => {
          setContacts(rows)
          setError('')
        })
        .catch((err) => setError(err.message)),
    [],
  )
  useEffect(() => {
    document.title = 'Follow-ups · H&H NutriPulse'
    void load()
  }, [load])

  const groups = useMemo(() => {
    const day = today()
    const result = { due: [], upcoming: [], undated: [], closed: [] }
    for (const c of contacts ?? []) if (!mineOnly || c.logged_by_id === user.id) result[followUpState(c, day)].push(c)
    const byDate = (a, b) => a.next_follow_up_date.localeCompare(b.next_follow_up_date)
    result.due.sort(byDate)
    result.upcoming.sort(byDate)
    return result
  }, [contacts, mineOnly, user.id])

  // A search looks through everyone you can see, whichever group is open.
  const q = query.trim().toLowerCase()
  const digits = q.replace(/\D/g, '')
  const visible = q
    ? (contacts ?? []).filter((c) => c.full_name.toLowerCase().includes(q) || (digits && c.mobile.replace(/\D/g, '').includes(digits)))
    : groups[tab]

  return (
    <AppShell wide>
      <section>
        <h1 className="font-display text-4xl leading-tight font-medium text-pine-950">Follow-ups</h1>
        <p className="mt-1 text-sm text-muted">Call the people you met at activities. When someone visits the club, add them as a New User.</p>
      </section>
      {notice ? <Alert tone="success">{notice}</Alert> : null}
      {error ? <Alert>{error}</Alert> : null}
      <section className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-pine-950/10">
        <div className="flex flex-col gap-3 border-b border-pine-950/10 p-4 sm:flex-row sm:items-center sm:p-5">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by next call">
            {TABS.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={!q && tab === value}
                onClick={() => {
                  setTab(value)
                  setQuery('')
                }}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition ${
                  !q && tab === value ? 'bg-pine-800 text-white ring-pine-800' : 'bg-white text-pine-900 ring-pine-950/15 hover:bg-pine-50'
                }`}
              >
                {label} <span className="opacity-70">{groups[value].length}</span>
              </button>
            ))}
          </div>
          <select className="field sm:ml-auto sm:w-40" aria-label="Whose contacts" value={mineOnly ? 'mine' : 'all'} onChange={(e) => setMineOnly(e.target.value === 'mine')}>
            <option value="mine">My contacts</option>
            <option value="all">Everyone's</option>
          </select>
          <label className="relative sm:w-64">
            <span className="sr-only">Search contacts</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <input type="search" className="field pl-9" placeholder="Search name or phone" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
        </div>
        {!contacts && !error ? (
          <p className="flex items-center justify-center gap-2 p-10 text-sm text-muted">
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Loading…
          </p>
        ) : null}
        {contacts && visible.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted">{q ? 'No one matches this search.' : tab === 'due' ? 'No calls are due today.' : 'No one here.'}</p>
        ) : null}
        <ContactList
          contacts={visible}
          showActivity
          onChanged={(message) => {
            setNotice(message)
            void load()
          }}
        />
      </section>
    </AppShell>
  )
}
