// Draws a report page by page and saves it as a PDF, all inside the browser.
// Pages are drawn as pictures so that Tamil names and notes come out right:
// PDF libraries can't join Tamil letters, but the browser can.

const W = 1240 // A4 at 150 dots per inch
const H = 1754
const MARGIN = 90
const FOOTER = 90
const INNER = W - MARGIN * 2
const SANS = 'Outfit, "Noto Sans Tamil", "Nirmala UI", Latha, sans-serif'
const DISPLAY = 'Fraunces, Georgia, "Noto Serif Tamil", "Nirmala UI", serif'
const PINE = '#14352a'
const INK = '#17241d'
const MUTED = '#5e7066'
const LINE = '#dfe5e0'

const letters = (word) => [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(word)].map((s) => s.segment)

function wrap(ctx, text, width) {
  const lines = []
  for (const paragraph of String(text).split('\n')) {
    let line = ''
    for (const word of paragraph.split(/\s+/)) {
      const longer = line ? `${line} ${word}` : word
      if (ctx.measureText(longer).width <= width) {
        line = longer
        continue
      }
      if (line) lines.push(line)
      line = ''
      // A single word wider than the page is cut between letters.
      for (const letter of letters(word)) {
        if (ctx.measureText(line + letter).width > width) {
          lines.push(line)
          line = ''
        }
        line += letter
      }
    }
    lines.push(line)
  }
  return lines
}

function createReport() {
  const pages = []
  let ctx
  let y
  function addPage() {
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    ctx = canvas.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, W, H)
    ctx.textBaseline = 'top'
    pages.push(canvas)
    y = MARGIN
  }
  const need = (height) => {
    if (y + height > H - FOOTER) addPage()
  }
  const put = (text, x, top, font, color, align = 'left') => {
    ctx.font = font
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.fillText(text, x, top)
  }
  const rule = (top) => {
    ctx.fillStyle = LINE
    ctx.fillRect(MARGIN, top, INNER, 2)
  }
  addPage()

  return {
    pages,
    text(text, { size = 24, bold = false, color = INK, display = false, gap = 10 } = {}) {
      const font = `${bold ? 600 : 400} ${size}px ${display ? DISPLAY : SANS}`
      ctx.font = font
      for (const line of wrap(ctx, text, INNER)) {
        need(size * 1.45)
        put(line, MARGIN, y, font, color)
        y += size * 1.45
      }
      y += gap
    },
    heading(text) {
      need(150) // keeps a heading with what follows it
      y += 24
      put(text, MARGIN, y, `500 34px ${DISPLAY}`, PINE)
      y += 58
    },
    rule() {
      rule(y)
      y += 24
    },
    /** Boxes with a label, a value and a small line under it. */
    tiles(items, columns = 4) {
      const gap = 18
      const width = (INNER - gap * (columns - 1)) / columns
      const height = items.some((item) => item.note) ? 128 : 102
      for (let i = 0; i < items.length; i += columns) {
        need(height + gap)
        items.slice(i, i + columns).forEach((item, n) => {
          const x = MARGIN + n * (width + gap)
          ctx.fillStyle = '#f6f3ec'
          ctx.beginPath()
          ctx.roundRect(x, y, width, height, 18)
          ctx.fill()
          put(item.label, x + 20, y + 16, `400 20px ${SANS}`, MUTED)
          put(item.value, x + 20, y + 44, `600 32px ${SANS}`, PINE)
          if (item.note) put(item.note, x + 20, y + 90, `400 18px ${SANS}`, MUTED)
        })
        y += height + gap
      }
    },
    /** First column on the left, numbers on the right. The heading row repeats on each page. */
    table(columns, rows) {
      const first = 170
      const width = (INNER - first) / (columns.length - 1)
      const right = (i) => MARGIN + first + width * i
      const head = () => {
        // One word per line, so long names such as "Visceral fat" don't touch.
        columns.forEach((c, i) => {
          const words = c.label.split(' ')
          words.forEach((word, n) => put(word, i ? right(i) : MARGIN, y + n * 22, `600 19px ${SANS}`, MUTED, i ? 'right' : 'left'))
          if (c.unit) put(c.unit, right(i), y + words.length * 22, `400 17px ${SANS}`, MUTED, 'right')
        })
        y += 80
        rule(y - 6)
      }
      need(80 + 44)
      head()
      for (const row of rows) {
        const page = pages.length
        need(44)
        if (pages.length > page) head()
        row.forEach((cell, i) => put(String(cell), i ? right(i) : MARGIN, y + 8, `${i ? 400 : 600} 21px ${SANS}`, INK, i ? 'right' : 'left'))
        y += 44
        rule(y - 1)
      }
      y += 14
    },
    finish(footer) {
      pages.forEach((canvas, i) => {
        ctx = canvas.getContext('2d')
        put(footer, MARGIN, H - 62, `400 18px ${SANS}`, MUTED)
        put(`Page ${i + 1} of ${pages.length}`, W - MARGIN, H - 62, `400 18px ${SANS}`, MUTED, 'right')
      })
    },
  }
}

/**
 * Builds the PDF and hands it over: the share sheet on phones (WhatsApp and so on),
 * a download on computers. `draw(report)` fills the pages.
 */
export async function exportPdf({ name, title, draw }) {
  const [{ jsPDF }] = await Promise.all([
    import('jspdf'),
    ...[`400 20px Outfit`, `600 20px Outfit`, `500 34px Fraunces`].map((font) => document.fonts.load(font).catch(() => {})),
  ])
  const report = createReport()
  report.text('H&H Nutrition Center', { size: 22, bold: true, color: MUTED, gap: 0 })
  report.text(title, { size: 50, display: true, color: PINE, gap: 8 })
  draw(report)
  report.finish('For wellness tracking only. This is not a medical report.')

  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  report.pages.forEach((canvas, i) => {
    if (i) doc.addPage()
    doc.addImage(canvas, 'JPEG', 0, 0, 210, 297, undefined, 'FAST')
  })
  doc.setProperties({ title })
  const filename = `${name.replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '')}.pdf`
  const file = new File([doc.output('blob')], filename, { type: 'application/pdf' })

  if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title })
      return
    } catch (error) {
      if (error.name === 'AbortError') return // they closed the share sheet
    }
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}
