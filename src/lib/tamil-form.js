import { parseLoginId } from './login-id.js'
import { ENTERED_MEASURES } from './measures.js'
import { englishName, fold, readNumber } from './tamil-text.js'

// Fills the New User form from what a coach said in Tamil, English or a mix.
// It looks for the name of a box ("எடை") and reads the value after it ("72.5").
// Rule: when a value is not clear, leave the box empty and say so. Never guess.
// To teach it a new word or a common mishearing, add it to the lists below.

const LABELS = {
  full_name: 'பெயர்|பேர்|பேரு|நேம்|name',
  mobile:
    'தொலைபேசி எண்|தொலைபேசி நம்பர்|தொலைபேசி|போன் நம்பர்|போன் எண்|போன்|மொபைல் நம்பர்|மொபைல் எண்|மொபைல்|கைபேசி எண்|கைபேசி|செல் நம்பர்|செல்போன்|செல்|அலைபேசி|phone number|phone|mobile number|mobile|நம்பர்',
  acquisition_method:
    'எப்படி வந்தார்|எப்படி வந்தாங்க|எப்படி வந்தார்கள்|அக்விசிஷன் மெத்தட்|அக்விசிஷன்|அக்கிரேஷன் மெத்தட்|பூஜை அக்கிரேஷன் மெத்தட்|அக்யூசிஷன் மெத்தட்|மெத்தட்|மெத்தேட்|acquisition method|acquisition|method',
  profession: 'தொழில்|வேலை|உத்தியோகம்|புரொஃபஷன்|ப்ரொஃபஷன்|ப்ரபஷன்|புரபஷன்|profession|occupation',
  date_of_birth: 'பிறந்த தேதி|பிறந்த நாள்|பிறந்தநாள்|பிறந்த தினம்|பிறந்தது|டேட் ஆஃப் பர்த்|டி ஓ பி|டிஓபி|date of birth|dob|birthday',
  walked_in_on:
    'வந்த தேதி|வந்த நாள்|வாக்கின் தேதி|வாக்கின் டேட்|வாக் இன் டேட்|வாக் இன் தேதி|டேட் வாக்ட் இன்|டேட் வாக்கின்|date walked in|walk in date|walked in on',
  measured_on: 'அளந்த தேதி|அளவெடுத்த தேதி|date measured|measured on',
  booked_program: 'புக்ட் ஃபார்|புக்கிங்|புக்|திட்டம்|ப்ரோக்ராம்|புரோகிராம்|booked for|booking|program',
  height_cm: 'உயரம்|ஹைட்|ஹெயிட்|ஹெய்ட்|height',
  weight_kg: 'எடை|வெயிட்|வெய்ட்|வெயிட்டு|weight',
  body_fat_pct: 'உடல் கொழுப்பு|பாடி ஃபேட்|பாடி ஃபைட்|பாடி ஃபேட்டு|பாடிஃபேட்|body fat|bodyfat|கொழுப்பு',
  visceral_fat:
    'உள்ளுறுப்பு கொழுப்பு|உள் உறுப்பு கொழுப்பு|விசரல் ஃபேட்|விஸ்ரல் ஃபேட்|விசெரல் ஃபேட்|விசரல்|விஸ்ரல்|விசெரல்|visceral fat|visceral',
  bmr_kcal: 'பி எம் ஆர்|பிஎம்ஆர்|பிஎம் ஆர்|பி எம்ஆர்|bmr|b m r',
  body_age: 'உடல் வயது|பாடி ஏஜ்|பாடி ஏஜ|body age',
  tsf_pct: 'டி எஸ் எஃப்|டிஎஸ்எஃப்|டிஎஸ் எஃப்|டி எஸ்எஃப்|tsf|t s f',
  muscle_pct: 'தசை|மசில்|மசுல்|மஸ்ஸில்|muscle',
  // Heard, but not a box to fill: age comes from the birth date, BMI from height and weight.
  ignore: 'வயது|வயசு|ஏஜ்|age|பி எம் ஐ|பிஎம்ஐ|பிஎம் ஐ|bmi|b m i',
}

const METHODS = {
  Referral: 'ரெஃபரல்|ரெபரல்|ரெஃபரன்ஸ்|நண்பர்|நண்பர்கள்|ஃப்ரெண்ட்|பிரண்ட்|பிரெண்ட்|தோழி|தெரிந்தவர்|உறவினர்|சொந்தக்காரர்|மூலமாக|மூலமா|மூலம்|referral|reference|friend',
  'Walk-In': 'வாக்கின்|வாக்இன்|வாக் இன்|வாக்கிங்|நேராக|நேரா|தானாக|தானா|walk in|walkin',
  'Afresh Party': 'அஃப்ரெஷ் பார்ட்டி|அஃப்ரெஷ்|ஆஃப்ரெஷ்|அப்ரஷ்|ஏ ஃப்ரெஷ்|பார்ட்டி|afresh party|afresh|party',
  'Wellness Camp': 'வெல்னஸ் கேம்ப்|கேம்ப்|முகாம்|வெல்னஸ்|wellness camp|camp',
  Invitation: 'அழைப்பு|அழைத்தேன்|அழைப்பிதழ்|இன்விடேஷன்|இன்விடேசன்|இன்வைட்|invitation|invite|invited',
  'Social Media / Other':
    'ஃபேஸ்புக்|பேஸ்புக்|வாட்ஸ்அப்|வாட்ஸப்|வாட்சப்|இன்ஸ்டாகிராம்|இன்ஸ்டா|சோஷியல் மீடியா|சோசியல் மீடியா|யூடியூப்|facebook|whatsapp|instagram|youtube|social media',
}

const PROFESSIONS = {
  Homemaker: 'ஹவுஸ் ஒயிஃப்|ஹவுஸ் வைஃப்|ஹவுஸ்ஒயிஃப்|ஹவுஸ்வைஃப்|ஹவுஸ் வொய்ஃப்|ஹோம் மேக்கர்|இல்லத்தரசி|குடும்பத் தலைவி|குடும்பத்தலைவி|housewife|house wife|homemaker',
  Farmer: 'விவசாயி|விவசாயம்|farmer',
  Teacher: 'ஆசிரியர்|ஆசிரியை|டீச்சர்|வாத்தியார்|teacher',
  Student: 'மாணவர்|மாணவன்|மாணவி|ஸ்டூடன்ட்|ஸ்டுடென்ட்|படிக்கிறார்|படிக்கிறாங்க|student',
  Tailor: 'டெய்லர்|தையல்|tailor',
  Driver: 'டிரைவர்|ட்ரைவர்|ஓட்டுநர்|driver',
  'IT Professional': 'ஐடி|ஐ டி|சாஃப்ட்வேர்|it professional|software',
  Engineer: 'இன்ஜினியர்|எஞ்சினியர்|பொறியாளர்|engineer',
  Doctor: 'டாக்டர்|மருத்துவர்|doctor',
  Nurse: 'நர்ஸ்|செவிலியர்|nurse',
  'Business Owner': 'பிசினஸ்|பிஸினஸ்|சொந்த தொழில்|வியாபாரம்|வியாபாரி|தொழிலதிபர்|business',
  'Shop Owner': 'கடை|கடைக்காரர்|மளிகை கடை|ஷாப்|shop',
  Retired: 'ரிட்டயர்டு|ரிட்டையர்டு|ரிட்டயர்|ஓய்வு பெற்றவர்|retired',
  'Government Employee': 'அரசு ஊழியர்|அரசு வேலை|கவர்மெண்ட்|கவர்ன்மென்ட்|government',
  'Police Officer': 'போலீஸ்|காவலர்|police',
  Lawyer: 'வக்கீல்|வழக்கறிஞர்|lawyer|advocate',
  Accountant: 'அக்கவுண்டன்ட்|அக்கவுன்டன்ட்|கணக்காளர்|accountant',
  'Bank Employee': 'பேங்க்|வங்கி|bank',
  'Daily Wage Worker': 'கூலி|கூலி வேலை',
  Electrician: 'எலக்ட்ரீஷியன்|எலக்ட்ரிஷியன்|electrician',
  Plumber: 'பிளம்பர்|ப்ளம்பர்|plumber',
  Carpenter: 'கார்பென்டர்|தச்சர்|ஆசாரி|carpenter',
  Cook: 'சமையல்|சமையல்காரர்|cook',
  Beautician: 'பியூட்டிஷியன்|பியூட்டி பார்லர்|beautician',
  Weaver: 'நெசவு|நெசவாளர்|weaver',
}

const MONTHS = [
  'ஜனவரி|january|jan|தை',
  'பிப்ரவரி|பெப்ரவரி|february|feb',
  'மார்ச்|march|mar',
  'ஏப்ரல்|april|apr',
  'மே|may',
  'ஜூன்|june|jun',
  'ஜூலை|july|jul',
  'ஆகஸ்ட்|ஆகஸ்டு|august|aug',
  'செப்டம்பர்|september|sep|sept',
  'அக்டோபர்|october|oct',
  'நவம்பர்|november|nov',
  'டிசம்பர்|december|dec',
].map((words) => new Set(words.split('|').map(fold)))
MONTHS[0].delete(fold('தை')) // the Tamil month does not match January

const DAY_WORDS = {
  today: 'இன்று|இன்றுதான்|இன்றுதா|இன்றைக்கு|இன்னைக்கு|இன்னைக்குதான்|இன்னிக்கு|டுடே|today',
  yesterday: 'நேற்று|நேற்றுதான்|நேற்றைக்கு|நேத்து|நேத்திக்கு|yesterday',
}

// Words that carry no value. They also mark where a name ends.
const FILLER = new Set(
  'வந்து வந்தார் வந்தாங்க வந்தாள் வந்தான் வந்திருக்கார் வந்திருக்காங்க அவர் அவரு அவரது அவருடைய அவங்க அவங்களோட இவர் இவரு இவரது இவருடைய இவங்க இவங்களோட என்ன செய்தார் செய்றார் செய்கிறார் செய்யறாங்க பண்றார் பண்றாங்க ஆகும் ஆகுது இருக்கு இருக்கார் இருக்காங்க உள்ளது என்று என்பது என்பவர் தேதி டேட் ஆம் ஆவது கிலோ கிலோகிராம் கேஜி கிராம் சிஎம் செமீ சென்டிமீட்டர் சென்டி மீட்டர் சதவீதம் சதவிகிதம் பெர்சன்ட் பர்சன்ட் கிலோகலோரி கலோரி ட்ரையல் டிரையல் ட்ரயல் திரு திருமதி மிஸ்டர் மிஸஸ் மற்றும் அப்புறம் அடுத்து வாக்கியம் kg cm kgs kcal percent trial is and mr mrs'
    .split(' ')
    .map(fold),
)
const FEET = new Set('அடி ஃபீட் ஃபுட் feet foot ft'.split(' ').map(fold))
const INCHES = new Set('அங்குலம் இன்ச் இஞ்ச் inch inches'.split(' ').map(fold))
const DOUBLE = new Set('டபுள் double'.split(' ').map(fold))
const UMS = ['யு எம் எஸ்', 'யூ எம் எஸ்', 'ய எம் எஸ்', 'யுஎம்எஸ்', 'யூஎம்எஸ்', 'யு எம்எஸ்', 'ums', 'u m s']

const phrase = (text, type, value) => ({ words: text.split(' ').map(fold), type, value })
const expand = (table, type) =>
  Object.entries(table).flatMap(([value, texts]) => texts.split('|').map((text) => phrase(text, type, value)))
const PHRASES = [
  ...expand(LABELS, 'label'),
  ...expand(METHODS, 'method'),
  ...expand(PROFESSIONS, 'profession'),
  ...expand(DAY_WORDS, 'day'),
  ...UMS.map((text) => phrase(text, 'program', '1 Month UMS')),
].sort((a, b) => b.words.length - a.words.length || b.words.join('').length - a.words.join('').length)

/** Same word, or the same word with a short Tamil ending (எடை / எடையை, கேம்ப் / கேம்பில்). */
function sameWord(heard, known) {
  if (heard === known) return true
  const stem = known.replace(/்$/, '')
  return /[\u0b80-\u0bff]/.test(known) && stem.length >= 4 && heard.startsWith(stem) && heard.length - stem.length <= 3
}

function matchPhrase(tokens, i) {
  // An exact match beats one with an ending.
  for (const same of [(a, b) => a === b, sameWord]) {
    const hit = PHRASES.find((p) => p.words.every((word, k) => tokens[i + k] !== undefined && same(tokens[i + k], word)))
    if (hit) return hit
  }
  return null
}

const startsWithAny = (token, starts) => token !== undefined && starts.some((s) => token.startsWith(fold(s)))

/** "9 நாள்", "3 days", "ஒரு மாதம்" → programme, unless it means "3 days ago". */
function matchProgram(tokens, i) {
  const number = tokens[i] === fold('ஒரு') ? { value: 1, next: i + 1 } : readNumber(tokens, i)
  if (!number) return null
  const word = tokens[number.next]
  let value = null
  if ([3, 9].includes(number.value) && startsWithAny(word, ['நாள்', 'நாட்க', 'நாளு', 'டேஸ்', 'டே', 'day', 'ட்ரைய', 'டிரைய', 'trial'])) {
    value = `${number.value} Days Trial`
  }
  if (number.value === 1 && startsWithAny(word, ['மாத', 'மாச', 'மந்த்', 'மன்த்', 'month'])) value = '1 Month UMS'
  if (!value || startsWithAny(tokens[number.next + 1], ['முன்', 'ago'])) return null
  return { type: 'program', value, length: number.next + 1 - i }
}

function split(text) {
  return text
    .normalize('NFC')
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(/(?<!\d)\.|\.(?!\d)/g, ' ')
    .replace(/(\d)[/-](?=\d)/g, '$1 ')
    .replace(/[^\p{L}\p{M}\p{N}.\s\u200b-\u200d]/gu, ' ')
    .replace(/(\d)(?=[^\d.\s])/g, '$1 ')
    .replace(/([^\d.\s])(?=\d)/g, '$1 ')
    .split(/\s+/)
    .filter(Boolean)
}

const pad = (n) => String(n).padStart(2, '0')
function makeDate(day, month, year, today) {
  let y = year
  if (y < 100) y += y > Number(today.slice(2, 4)) ? 1900 : 2000
  const iso = `${y}-${pad(month)}-${pad(day)}`
  const d = new Date(`${iso}T00:00:00Z`)
  const real = !Number.isNaN(d.getTime()) && d.toISOString().startsWith(iso)
  return real && iso >= '1900-01-01' && iso <= today ? iso : null
}

/** "24 9 1980", "14 மார்ச் 1988" or "மார்ச் 14 1988" → YYYY-MM-DD. */
function readDate(tokens, today) {
  const numbers = []
  let month = null
  for (let i = 0; i < tokens.length; ) {
    const number = readNumber(tokens, i)
    if (number) {
      numbers.push(number.value)
      i = number.next
    } else {
      const m = MONTHS.findIndex((names) => names.has(tokens[i]))
      if (m >= 0) month = m + 1
      i += 1
    }
  }
  if (!numbers.every(Number.isInteger)) return null
  if (month && numbers.length === 2) return makeDate(numbers[0], month, numbers[1], today)
  if (!month && numbers.length === 3) return makeDate(numbers[0], numbers[1], numbers[2], today)
  return null
}

function readMobile(tokens) {
  let digits = ''
  for (let i = 0; i < tokens.length; ) {
    const twice = DOUBLE.has(tokens[i])
    const number = readNumber(tokens, twice ? i + 1 : i)
    if (number?.digits && /^\d+$/.test(number.digits)) {
      digits += twice ? number.digits.repeat(2) : number.digits
      i = number.next
    } else i += 1
  }
  const id = parseLoginId(digits)
  return id?.type === 'mobile' ? id.value : null
}

function readMeasure(tokens, measure) {
  const numbers = []
  let feet = null
  let inches = null
  for (let i = 0; i < tokens.length; ) {
    const number = readNumber(tokens, i)
    if (!number) {
      i += 1
      continue
    }
    const unit = tokens[number.next]
    if (measure.key === 'height_cm' && FEET.has(unit)) feet = number.value
    else if (measure.key === 'height_cm' && INCHES.has(unit)) inches = number.value
    else numbers.push(number.value)
    i = number.next
  }
  let value = null
  if (feet !== null) {
    // "5 அடி 4" without the word for inches is accepted too.
    const rest = inches ?? (numbers.length === 1 ? numbers[0] : numbers.length ? NaN : 0)
    value = rest < 12 ? Math.round((feet * 12 + rest) * 25.4) / 10 : null
  } else if (numbers.length === 1) {
    // Two loose numbers ("64 2") could mean 64.2 or a slip, so only one is trusted.
    value = numbers[0]
  }
  if (value === null || !(value >= measure.min && value <= measure.max)) return null
  if (measure.step === 1 && !Number.isInteger(value)) return null
  return String(Math.round(value * 10) / 10)
}

/**
 * Text → { fields, unclear }.
 * fields: box → value, ready for the form. unclear: boxes that were named but not understood.
 */
export function fillFromSpeech(text, today) {
  const words = split(text)
  const tokens = words.map(fold)
  const fields = {}
  const unclear = new Set()
  // A later value replaces an earlier one; if the later one is unclear, trust neither.
  const set = (key, value) => {
    delete fields[key]
    unclear.delete(key)
    if (value) fields[key] = value
    else unclear.add(key)
  }

  // 1. Mark every phrase we know.
  const marks = []
  for (let i = 0; i < tokens.length; ) {
    const program = matchProgram(tokens, i)
    const known = program ?? matchPhrase(tokens, i)
    if (known) {
      const length = known.length ?? known.words.length
      marks.push({ type: known.type, value: known.value, at: i, end: i + length })
      i += length
    } else i += 1
  }

  const isPlain = (i) => !FILLER.has(tokens[i]) && !readNumber(tokens, i)
  const nameFrom = (from, to) => {
    let i = from
    while (i < to && FILLER.has(tokens[i])) i += 1
    const start = i
    while (i < to && isPlain(i)) i += 1
    // More than four words in a row is a sentence, not a name.
    return i > start && i - start <= 4 ? englishName(words.slice(start, i)) : null
  }

  // 2. Names are often said first, without "பெயர்".
  const firstMark = marks[0]?.at ?? tokens.length
  if (firstMark > 0 && marks[0]?.type === 'label' && marks[0].value !== 'full_name') {
    const name = nameFrom(0, firstMark)
    if (name) fields.full_name = name
  }

  // 3. Read each box's value: from its name up to the next thing we know.
  let methodSaid = false
  marks.forEach((mark, m) => {
    const next = marks[m + 1]
    const end = next?.at ?? tokens.length
    const value = tokens.slice(mark.end, end)
    const adjacent = (type) => {
      for (const later of marks.slice(m + 1)) {
        if (later.type === type) return later.value
        if (later.type === 'label') return null
      }
      return null
    }

    if (mark.type === 'program') set('booked_program', mark.value)
    else if (mark.type === 'day') {
      const date = new Date(`${today}T00:00:00Z`)
      if (mark.value === 'yesterday') date.setUTCDate(date.getUTCDate() - 1)
      const iso = date.toISOString().slice(0, 10)
      const owner = marks[m - 1]?.type === 'label' ? marks[m - 1].value : null
      if (owner === 'measured_on') set('measured_on', iso)
      else set('walked_in_on', iso)
    } else if (mark.type === 'method') {
      // "இன்று வாக்கின் செய்தார்" says when they came, not how they heard of the club.
      const justArrived = mark.value === 'Walk-In' && startsWithAny(tokens[mark.end], ['செய்'])
      if (!methodSaid && !justArrived) {
        // "நண்பர் … கேம்ப்": the first one named wins.
        set('acquisition_method', mark.value)
        methodSaid = true
      }
    } else if (mark.type === 'profession') set('profession', mark.value)
    else if (mark.type === 'label') {
      const key = mark.value
      const measure = ENTERED_MEASURES.find((x) => x.key === key)
      if (measure) set(key, readMeasure(value, measure))
      else if (key === 'full_name') {
        // "நண்பர் பெயர் ராஜா" is the friend's name, not this person's.
        if (marks[m - 1]?.type !== 'method' || !fields.full_name) set(key, nameFrom(mark.end, end))
      }
      else if (key === 'mobile') set(key, readMobile(value))
      else if (key === 'date_of_birth') set(key, readDate(value, today))
      else if (key === 'walked_in_on' || key === 'measured_on') {
        if (next?.type !== 'day') set(key, readDate(value, today))
      } else if (key === 'acquisition_method') {
        methodSaid = false
        if (!adjacent('method')) set(key, null)
      } else if (key === 'profession') {
        const english = words.slice(mark.end, end).join(' ')
        if (!adjacent('profession')) set(key, /^[a-z ]+$/i.test(english) ? english[0].toUpperCase() + english.slice(1) : null)
      } else if (key === 'booked_program' && !adjacent('program')) set(key, null)
    }
  })

  return { fields, unclear: [...unclear] }
}
