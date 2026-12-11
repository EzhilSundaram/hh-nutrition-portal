import { LoaderCircle } from 'lucide-react'
import Brand from './Brand'

export default function FullScreenLoader({ label = 'Checking your session…' }) {
  return (
    <div className="grid min-h-svh place-items-center bg-sand-50 px-6">
      <div className="flex flex-col items-center gap-5 text-center">
        <Brand />
        <p className="inline-flex items-center gap-2 text-sm text-muted">
          <LoaderCircle className="size-4 animate-spin text-pine-700" aria-hidden="true" />
          {label}
        </p>
      </div>
    </div>
  )
}
