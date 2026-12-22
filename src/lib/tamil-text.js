// Tamil building blocks for filling forms by voice: loose spelling, numbers, names.
// Everything runs in the browser; nothing is sent anywhere.

/** Irons out spelling differences between speech tools: ந/ண/ன, ர/ற, ல/ள/ழ, long and short vowels. */
export function fold(text) {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\u200b-\u200dஃ]/g, '')
    .replace(/[ணந]/g, 'ன')
    .replace(/ற/g, 'ர')
    .replace(/[ளழ]/g, 'ல')
    .replace(/[ஷஸ]/g, 'ச')
    .replace(/ே/g, 'ெ')
    .replace(/ோ/g, 'ொ')
    .replace(/ூ/g, 'ு')
    .replace(/ீ/g, 'ி')
    .replace(/ஏ/g, 'எ')
    .replace(/ஓ/g, 'ஒ')
    .replace(/ஊ/g, 'உ')
    .replace(/ஈ/g, 'இ')
}

// ---------------------------------------------------------------- numbers
const UNITS = {
  0: 'பூஜ்ஜியம் பூஜ்யம் பூஜ்ஜியம ஜீரோ சைபர் zero',
  1: 'ஒன்று ஒன்னு ஒண்ணு ஒன் வன் one',
  2: 'இரண்டு ரெண்டு டூ two',
  3: 'மூன்று மூணு த்ரீ three',
  4: 'நான்கு நாலு ஃபோர் four',
  5: 'ஐந்து அஞ்சு ஃபைவ் five',
  6: 'ஆறு சிக்ஸ் six',
  7: 'ஏழு செவன் seven',
  8: 'எட்டு எய்ட் eight',
  9: 'ஒன்பது ஒம்பது நைன் nine',
}
const HALVES = {
  1.5: 'ஒன்றரை ஒன்னரை',
  2.5: 'இரண்டரை ரெண்டரை',
  3.5: 'மூன்றரை மூணரை',
  4.5: 'நான்கரை நாலரை',
  5.5: 'ஐந்தரை அஞ்சரை',
  6.5: 'ஆறரை',
  7.5: 'ஏழரை',
  8.5: 'எட்டரை',
  9.5: 'ஒன்பதரை ஒம்பதரை',
}
const FIXED = {
  10: 'பத்து டென் ten',
  11: 'பதினொன்று பதினொன்னு பதினொண்ணு eleven',
  12: 'பன்னிரண்டு பன்னெண்டு பனிரெண்டு twelve',
  13: 'பதிமூன்று பதிமூணு thirteen',
  14: 'பதினான்கு பதினாலு fourteen',
  15: 'பதினைந்து பதினஞ்சு fifteen',
  16: 'பதினாறு sixteen',
  17: 'பதினேழு seventeen',
  18: 'பதினெட்டு eighteen',
  19: 'பத்தொன்பது பத்தொம்பது nineteen',
  20: 'இருபது',
  30: 'முப்பது',
  40: 'நாற்பது நாப்பது',
  50: 'ஐம்பது அம்பது',
  60: 'அறுபது',
  70: 'எழுபது',
  80: 'எண்பது எம்பது',
  90: 'தொண்ணூறு தொன்னூறு',
  100: 'நூறு',
  200: 'இருநூறு',
  300: 'முந்நூறு முன்னூறு',
  400: 'நானூறு நாநூறு',
  500: 'ஐநூறு ஐந்நூறு',
  600: 'அறுநூறு',
  700: 'எழுநூறு',
  800: 'எண்ணூறு எட்டுநூறு',
  900: 'தொள்ளாயிரம்',
  1000: 'ஆயிரம்',
  2000: 'இரண்டாயிரம் ரெண்டாயிரம்',
}
// "Joining" forms that expect more to follow: அறுபத்தி (sixty-…), நூற்றி (hundred and …).
const JOINING = {
  20: 'இருபத்த',
  30: 'முப்பத்த',
  40: 'நாற்பத்த நாப்பத்த',
  50: 'ஐம்பத்த அம்பத்த',
  60: 'அறுபத்த',
  70: 'எழுபத்த',
  80: 'எண்பத்த எம்பத்த',
  90: 'தொண்ணூற்ற தொண்ணூத்த தொன்னூற்ற தொன்னூத்த',
  100: 'நூற்ற நூத்த',
  200: 'இருநூற்ற இருநூத்த',
  300: 'முந்நூற்ற முன்னூற்ற முன்னூத்த',
  400: 'நானூற்ற நானூத்த',
  500: 'ஐநூற்ற ஐநூத்த ஐந்நூற்ற',
  600: 'அறுநூற்ற அறுநூத்த',
  700: 'எழுநூற்ற எழுநூத்த',
  800: 'எண்ணூற்ற எண்ணூத்த',
  900: 'தொள்ளாயிரத்த',
  1000: 'ஆயிரத்த',
  2000: 'இரண்டாயிரத்த ரெண்டாயிரத்த',
}
const ENGLISH_TENS = {
  20: 'twenty ட்வென்டி ட்வென்ட்டி',
  30: 'thirty தர்ட்டி',
  40: 'forty ஃபார்ட்டி',
  50: 'fifty ஃபிஃப்டி',
  60: 'sixty சிக்ஸ்டி',
  70: 'seventy செவன்டி',
  80: 'eighty எய்ட்டி',
  90: 'ninety நைன்டி',
}
const VOWEL_SIGN = { அ: '', ஆ: 'ா', இ: 'ி', ஏ: 'ே', எ: 'ெ', ஐ: 'ை', ஒ: 'ொ' }

/** word → { value, room }: room is the largest number that may still be added to it. */
function buildNumbers() {
  const map = new Map()
  const add = (word, value, room = 0) => {
    const key = fold(word)
    const known = map.get(key)
    if (known && known.value !== value) throw new Error(`Number word clash: ${word}`)
    if (!known) map.set(key, { value, room })
  }
  const each = (table, fn) => {
    for (const [value, words] of Object.entries(table)) for (const word of words.split(' ')) fn(word, Number(value))
  }
  each(UNITS, (w, v) => add(w, v))
  each(HALVES, (w, v) => add(w, v))
  each(FIXED, (w, v) => add(w, v))
  each(ENGLISH_TENS, (w, v) => add(w, v, 9))
  // Written as one word: அறுபத்திநாலு, இருபத்தைந்து, நூற்றிஅறுபது.
  const glue = (stem, value, words) => {
    for (const [word, extra] of words) {
      add(`${stem}ி${word}`, value + extra)
      add(`${stem}ு${word}`, value + extra)
      if (word[0] in VOWEL_SIGN) add(`${stem}${VOWEL_SIGN[word[0]]}${word.slice(1)}`, value + extra)
    }
  }
  const small = []
  each(UNITS, (w, v) => v > 0 && small.push([w, v]))
  each(HALVES, (w, v) => small.push([w, v]))
  each(JOINING, (stem, v) => {
    const room = v < 100 ? 9 : v < 1000 ? 99 : 999
    add(`${stem}ி`, v, room)
    add(`${stem}ு`, v, room)
    if (v <= 100) glue(stem, v, small)
  })
  const tens = []
  each(FIXED, (w, v) => v < 100 && tens.push([w, v]))
  for (const stem of JOINING[100].split(' ')) glue(stem, 100, tens)
  return map
}
const NUMBERS = buildNumbers()
const POINT = new Set(['புள்ளி', 'பாயிண்ட்', 'பாயின்ட்', 'பாய்ண்ட்', 'பாயிண்ட', 'point'].map(fold))
const HALF = fold('அரை')

function single(token) {
  if (token === undefined) return null
  if (/^\d+(\.\d+)?$/.test(token)) return { value: Number(token), room: 0, digits: token }
  return NUMBERS.get(token) ?? null
}

/** Reads one number starting at tokens[i] (tokens already folded). → { value, digits, next } or null. */
export function readNumber(tokens, i) {
  const first = single(tokens[i])
  if (!first) return null
  let { value, room } = first
  let digits = first.digits
  let next = i + 1
  while (room > 0) {
    const more = single(tokens[next])
    if (!more || more.value <= 0 || more.value > room) break
    value += more.value
    room = more.room
    digits = undefined
    next += 1
  }
  if (POINT.has(tokens[next])) {
    let decimals = ''
    let j = next + 1
    for (let part = single(tokens[j]); part && Number.isInteger(part.value); part = single(tokens[j])) {
      decimals += part.digits ?? part.value
      j += 1
    }
    if (decimals) return { value: Number(`${value}.${decimals}`), next: j }
  }
  if (tokens[next] === HALF && Number.isInteger(value)) return { value: value + 0.5, next: next + 1 }
  return { value, digits: digits ?? String(value), next }
}

// ---------------------------------------------------------------- names
// Common names whose English spelling can't be worked out from the Tamil letters.
const NAMES = Object.fromEntries(
  `கணேஷ் Ganesh|கணேசன் Ganesan|கணபதி Ganapathi|கீதா Geetha|கோபால் Gopal|கோபி Gopi|கோவிந்தன் Govindan|கோமதி Gomathi|கோகிலா Kokila|கௌரி Gowri|கௌதம் Gowtham|காயத்ரி Gayathri|குணசேகரன் Gunasekaran|குரு Guru|குமார் Kumar
பாலா Bala|பாலு Balu|பாலன் Balan|பாஸ்கர் Baskar|பாபு Babu|பவானி Bhavani|பானு Banu|பாரதி Bharathi|பரத் Bharath|பாக்கியம் Bakkiyam|பாக்யா Bhagya|பிரபு Prabhu|பிரபா Prabha|பூபதி Boopathi|பத்மா Padma|பாத்திமா Fathima
தேவி Devi|தேவா Deva|தனம் Dhanam|தனலட்சுமி Dhanalakshmi|தீபா Deepa|தீபக் Deepak|தினேஷ் Dinesh|தினகரன் Dinakaran|திவ்யா Divya|தர்மன் Dharman|தனுஷ் Dhanush|துர்கா Durga|டேவிட் David|டேனியல் Daniel
சுப்புலட்சுமி Subbulakshmi|சுப்பிரமணியன் Subramanian|சுப்ரமணியன் Subramanian|சுப்பிரமணி Subramani|சுப்பையா Subbiah|சந்திரா Chandra|சந்திரன் Chandran|சந்திரசேகர் Chandrasekar|சித்ரா Chitra|சின்னசாமி Chinnasamy|சாந்தி Shanthi|சங்கர் Shankar|சங்கீதா Sangeetha|சண்முகம் Shanmugam|சண்முகசுந்தரம் Shanmugasundaram|சர்மிளா Sharmila|சீனிவாசன் Srinivasan|ஸ்ரீனிவாசன் Srinivasan|ஸ்ரீ Sri
ஆனந்த் Anand|ஆனந்தி Anandhi|ஆனந்தன் Anandan|ரவி Ravi|ராமன் Raman|ராஜேந்திரன் Rajendran|ராஜேஸ்வரி Rajeswari|மகேஸ்வரி Maheswari|மகேஷ் Mahesh|மகாலட்சுமி Mahalakshmi|மகாலிங்கம் Mahalingam|மோகன் Mohan|மோகனா Mohana|மேரி Mary|ஜான் John|ஜோசப் Joseph|ஜேம்ஸ் James|பீட்டர் Peter|அகமது Ahmed|முகமது Mohamed|பழனிசாமி Palanisamy|பழனி Palani|சாமி Samy|கந்தசாமி Kandasamy|ராமசாமி Ramasamy|முத்து Muthu|மீனாட்சி Meenakshi|காமாட்சி Kamatchi|விசாலாட்சி Visalakshi|இந்திரா Indira|பாண்டியன் Pandian|கிருஷ்ணன் Krishnan|கிருஷ்ணா Krishna|கிருஷ்ணவேணி Krishnaveni|சகுந்தலா Sakunthala|புஷ்பா Pushpa|ஐஸ்வர்யா Aishwarya|வெங்கடேஷ் Venkatesh|வெங்கடேசன் Venkatesan|மணிகண்டன் Manikandan|நந்தினி Nandhini`
    .split(/[|\n]/)
    .map((pair) => pair.split(' '))
    .map(([ta, en]) => [fold(ta), en]),
)
const LETTERS = Object.fromEntries(
  'ஏ A|பி P|சி C|டி D|ஈ E|எஃப் F|ஜி G|ஹெச் H|எச் H|ஐ I|ஜே J|கே K|எல் L|எம் M|என் N|ஓ O|ஆர் R|எஸ் S|யு U|யூ U|வி V'
    .split('|')
    .map((pair) => pair.split(' '))
    .map(([ta, en]) => [fold(ta), en]),
)
const VOWELS = { அ: 'a', ஆ: 'a', இ: 'i', ஈ: 'ee', உ: 'u', ஊ: 'oo', எ: 'e', ஏ: 'e', ஐ: 'ai', ஒ: 'o', ஓ: 'o', ஔ: 'ow' }
const SIGNS = { 'ா': 'a', 'ி': 'i', 'ீ': 'ee', 'ு': 'u', 'ூ': 'oo', 'ெ': 'e', 'ே': 'e', 'ை': 'ai', 'ொ': 'o', 'ோ': 'o', 'ௌ': 'ow' }
const PLAIN = { ங: 'n', ஞ: 'n', ண: 'n', ந: 'n', ன: 'n', ம: 'm', ய: 'y', ர: 'r', ல: 'l', வ: 'v', ழ: 'zh', ள: 'l', ஜ: 'j', ஷ: 'sh', ஸ: 's', ஹ: 'h' }
const PULLI = '்'

/** Tamil word → English letters, the way names are usually spelt in Tamil Nadu. */
function spell(word) {
  const w = word
    .normalize('NFC')
    .replace(/[\u200b-\u200d]/g, '')
    .replace(/ஸ்ரீ/g, '{sri}')
    .replace(/(லட்சுமி|லக்ஷ்மி|லக்ஷ்மீ|லக்‌ஷ்மி|லஷ்மி|லட்சுமீ|லெட்சுமி|லக்சுமி)/g, '{lakshmi}')
  let out = ''
  for (let i = 0; i < w.length; i += 1) {
    const c = w[i]
    if (c === '{') {
      const end = w.indexOf('}', i)
      out += w.slice(i + 1, end)
      i = end
      continue
    }
    if (c in VOWELS) {
      out += VOWELS[c]
      continue
    }
    if (c in SIGNS || c === PULLI) continue
    const silent = w[i + 1] === PULLI
    const before = w[i - 1] === PULLI ? w[i - 2] : null
    const start = i === 0
    const twin = silent && w[i + 2] === c
    let sound = PLAIN[c]
    if (c === 'ஃ') {
      if (w[i + 1] === 'ப') {
        sound = 'f'
        i += 1
      } else continue
    } else if (c === 'க') sound = before === 'ங' || (!start && !before && !silent) ? 'g' : 'k'
    else if (c === 'ச') sound = twin ? '' : before === 'ச' ? 'ch' : before === 'ஞ' ? 'j' : 's'
    else if (c === 'ட') sound = before === 'ண' || (!start && !before && !silent) ? 'd' : 't'
    else if (c === 'த') sound = twin ? '' : 'th'
    else if (c === 'ப') sound = before === 'ம' || (!start && !before && !silent) ? 'b' : 'p'
    else if (c === 'ற') sound = twin ? 't' : before === 'ன' ? 'dr' : 'r'
    if (sound === undefined) return null
    out += sound
    const mark = w[i + 1]
    if (mark in SIGNS) out += SIGNS[mark]
    else if (mark !== PULLI) out += 'a'
  }
  return out
}

/** One spoken name → English. Null if it holds letters we can't read. */
export function englishName(words) {
  const parts = words.map((word) => {
    if (/^[a-z.]+$/i.test(word)) return word[0].toUpperCase() + word.slice(1)
    const key = fold(word)
    if (LETTERS[key]) return LETTERS[key]
    if (NAMES[key]) return NAMES[key]
    const plain = NAMES[fold(word.replace(/(லக்ஷ்மி|லக்‌ஷ்மி|லஷ்மி|லெட்சுமி)/g, 'லட்சுமி'))]
    if (plain) return plain
    const text = spell(word)
    return text ? text[0].toUpperCase() + text.slice(1) : null
  })
  return parts.includes(null) ? null : parts.join(' ')
}
