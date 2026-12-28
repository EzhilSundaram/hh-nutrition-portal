import { routineSteps, stepName, WATER } from '../lib/food-rules'

/** The parts of a step a coach filled in: guide, products, recommendation, water goal. */
export function StepDetails({ step }) {
  return (
    <>
      {step.guide ? <p className="text-xs text-muted">{step.guide}</p> : null}
      {step.key === WATER && step.litres ? <p className="text-xs text-muted">Goal: {step.litres} litres</p> : null}
      {step.products.map((p) => (
        <p key={p.id} className="text-xs break-words text-pine-800">
          {p.name}
        </p>
      ))}
      {step.note ? <p className="mt-0.5 text-sm break-words whitespace-pre-line text-ink">{step.note}</p> : null}
    </>
  )
}

/** A plan's daily routine, for reading. */
export default function RoutineList({ routine }) {
  return (
    <ol className="divide-y divide-pine-950/5">
      {routineSteps(routine)
        .filter((s) => s.on)
        .map((s, i) => (
          <li key={s.key} className="flex gap-3 py-2">
            <span className="w-5 shrink-0 text-right text-sm text-muted tabular-nums">{i + 1}.</span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-pine-950">{stepName(s)}</p>
              <StepDetails step={s} />
            </div>
          </li>
        ))}
    </ol>
  )
}
