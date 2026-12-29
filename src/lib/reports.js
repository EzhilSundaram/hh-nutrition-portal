import { ownerName } from './activity-rules'
import { change, MEASURES, summarise } from './measures'
import { ageFrom, formatDay, today } from './new-users'
import { exportPdf } from './pdf'

const withUnit = (value, unit) => (unit ? `${value} ${unit}` : String(value))

/** Everything measured so far for one member, with their recommendation and notes. */
export function exportProgress(person) {
  const { readings } = person
  const age = ageFrom(person.date_of_birth)
  return exportPdf({
    name: `${person.full_name} progress ${today()}`,
    title: 'Progress report',
    draw(r) {
      r.text(person.full_name, { size: 32, bold: true, gap: 0 })
      r.text(
        [person.hh_id && `HH ID ${person.hh_id}`, age !== null && `Age ${age}`, `${readings.length} reading${readings.length === 1 ? '' : 's'}`, `Prepared ${formatDay(today())}`]
          .filter(Boolean)
          .join('  ·  '),
        { color: '#5e7066', gap: 20 },
      )
      r.rule()
      r.heading('Latest body parameters')
      r.tiles(
        summarise(readings).map((m) => {
          const diff = change(m.latest, m.first)
          return {
            label: m.label,
            value: withUnit(m.latest, m.unit),
            note: m.count < 2 ? '' : diff === 'No change' ? diff : `${diff} since first`,
          }
        }),
      )
      r.heading('History')
      r.table(
        [{ label: 'Date' }, ...MEASURES],
        readings.map((x) => [formatDay(x.measured_on), ...MEASURES.map((m) => x[m.key] ?? '—')]),
      )
      if (person.counsellor_recommendation) {
        r.heading('Recommendation')
        if (person.counsellor_name) r.text(`From ${person.counsellor_name}`, { size: 20, color: '#5e7066', gap: 4 })
        r.text(person.counsellor_recommendation)
      }
      const noted = readings.filter((x) => x.notes.length)
      if (noted.length) {
        r.heading('Notes')
        for (const x of noted) {
          r.text(formatDay(x.measured_on), { size: 22, bold: true, gap: 2 })
          for (const n of x.notes) r.text(n.author_name ? `${n.note} (${n.author_name})` : n.note, { size: 22 })
        }
      }
    },
  })
}

/** What was measured for one person at an activity, to share with them. */
export function exportContact(contact) {
  const day = contact.activity?.held_on
  return exportPdf({
    name: `${contact.full_name} body parameters ${day ?? today()}`,
    title: 'Your body parameters',
    draw(r) {
      r.text(contact.full_name, { size: 32, bold: true, gap: 0 })
      r.text([day && `Measured ${formatDay(day)}`, contact.activity?.kind, contact.activity?.place].filter(Boolean).join('  ·  '), { color: '#5e7066', gap: 20 })
      r.rule()
      r.heading('Results')
      r.tiles(
        MEASURES.filter((m) => contact[m.key] != null).map((m) => ({ label: m.label, value: withUnit(contact[m.key], m.unit) })),
        3,
      )
      const coach = ownerName(contact)
      if (coach) r.text(`Your coach: ${coach}`, { gap: 4 })
      r.text('Visit H&H Nutrition Center to talk about your results and track your progress.')
    },
  })
}
