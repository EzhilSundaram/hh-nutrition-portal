import { useState } from 'react'
import { FileDown, LoaderCircle } from 'lucide-react'

/** Makes a PDF: the share sheet opens on phones, a download on computers. */
export default function PdfButton({ make, onError, label = 'Export PDF', className = 'btn-secondary' }) {
  const [busy, setBusy] = useState(false)

  async function handleClick() {
    setBusy(true)
    onError('')
    try {
      await make()
    } catch {
      onError("The PDF couldn't be made. Check your internet connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <button type="button" className={className} onClick={handleClick} disabled={busy}>
      {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <FileDown className="size-4" aria-hidden="true" />}
      {label}
    </button>
  )
}
