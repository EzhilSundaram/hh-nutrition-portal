// Tests for filling the form from Tamil speech. Run with: npm run test:api
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fillFromSpeech } from './tamil-form.js'
import { englishName, fold, readNumber } from './tamil-text.js'

const today = '2026-12-22'
const fill = (text) => fillFromSpeech(text, today)
const number = (text) => readNumber(text.split(' ').map(fold), 0)?.value

test('real dictation from the first live try (phone was cut short, body fat misheard)', () => {
  const { fields, unclear } = fill(
    'சுப்புலக்ஷ்மி தொலைபேசி எண் ஒன்பது எட்டு ஏழு ஆறு ஐந்து நான்கு மூன்று இரண்டு பூஜை அக்கிரேஷன் மெத்தட் வாக்கின் தொழில் ஹவுஸ் ஒயிஃப் பிறந்த தேதி 24 9 1980 இன்றுதான் வாக்கியம் செய்தார் ஒன் மந்த் ய எம் எஸ் ஹைட் 160 சிஎம் வெயிட் 86 பாடி ஃபைட் 143 ஏஜ் 60',
  )
  assert.deepEqual(fields, {
    full_name: 'Subbulakshmi',
    acquisition_method: 'Walk-In',
    profession: 'Homemaker',
    date_of_birth: '1980-09-24',
    walked_in_on: today,
    booked_program: '1 Month UMS',
    height_cm: '160',
    weight_kg: '86',
  })
  assert.deepEqual(unclear.sort(), ['body_fat_pct', 'mobile'])
})

test('the example shown on the form fills every box it mentions', () => {
  assert.deepEqual(
    fill('பெயர் முருகன். போன் நம்பர் 98765 43210. தொழில் விவசாயி. பிறந்த தேதி 14 மார்ச் 1988. நண்பர் மூலமாக இன்று வந்தார். 9 நாள் ட்ரையல். உயரம் 165, எடை 72.5, உடல் கொழுப்பு 28.'),
    {
      fields: {
        full_name: 'Murugan', mobile: '9876543210', profession: 'Farmer', date_of_birth: '1988-03-14', acquisition_method: 'Referral',
        walked_in_on: today, booked_program: '9 Days Trial', height_cm: '165', weight_kg: '72.5', body_fat_pct: '28',
      },
      unclear: [],
    },
  )
})

test('the reading example fills every box', () => {
  assert.deepEqual(fill('எடை 71.8, உடல் கொழுப்பு 27.5, உள்ளுறுப்பு கொழுப்பு 9, பி.எம்.ஆர் 1450, உடல் வயது 42, டி.எஸ்.எஃப் 28.4, தசை 26.').fields, {
    weight_kg: '71.8', body_fat_pct: '27.5', visceral_fat: '9', bmr_kcal: '1450', body_age: '42', tsf_pct: '28.4', muscle_pct: '26',
  })
})

test('Tamil number words', () => {
  const cases = {
    'அறுபத்தி நாலு': 64, 'அறுபத்திநாலு': 64, 'இருபத்தைந்து': 25, 'இருபத்தெட்டு': 28, 'தொண்ணூற்றி ஒன்பது': 99, 'நூற்றி அறுபது': 160,
    'நூத்தி அறுபத்தி அஞ்சு': 165, 'ஆயிரத்தி முன்னூற்றி பத்து': 1310, 'ஆயிரத்தி தொள்ளாயிரத்தி எண்பது': 1980, 'இரண்டாயிரத்து ஐந்து': 2005,
    'அறுபத்தி நாலு புள்ளி ரெண்டு': 64.2, 'அறுபத்தி நாலரை': 64.5, 'பதினெட்டு': 18, 'sixty four': 64, '72 புள்ளி 5': 72.5, 'முருகன்': undefined,
  }
  for (const [text, value] of Object.entries(cases)) assert.equal(number(text), value, text)
})

test('dates said in words, and other orders', () => {
  const dob = (t) => fill(`பிறந்த தேதி ${t}`).fields.date_of_birth
  assert.equal(dob('இருபத்தி நாலு ஒன்பது ஆயிரத்தி தொள்ளாயிரத்தி எண்பது'), '1980-09-24')
  assert.equal(dob('24/9/1980'), '1980-09-24')
  assert.equal(dob('மார்ச் 14 1988'), '1988-03-14')
  assert.equal(dob('5 ஜூன் 85'), '1985-06-05')
  for (const bad of ['31 2 1988', '24 1980', '1 1 2030', '']) assert.equal(dob(bad), undefined, bad)
  assert.equal(fill('நேற்று வந்தார்').fields.walked_in_on, '2026-12-21')
  assert.equal(fill('வந்த தேதி 20 12 2026').fields.walked_in_on, '2026-12-20')
  assert.equal(fill('அளந்த தேதி நேற்று எடை 70').fields.measured_on, '2026-12-21')
})

test('phone numbers said in different ways', () => {
  const phone = (t) => fill(`போன் ${t}`).fields.mobile
  assert.equal(phone('ஒன்பது எட்டு ஏழு ஆறு ஐந்து நான்கு மூன்று இரண்டு ஒன்று பூஜ்ஜியம்'), '9876543210')
  assert.equal(phone('+91 98765-43210'), '9876543210')
  assert.equal(phone('தொண்ணூற்றி எட்டு 765 டபுள் நாலு 321'), '9876544321')
  assert.equal(phone('98765'), undefined)
})

test('unsure values are left out and reported, never guessed', () => {
  for (const said of ['எடை 64 2', 'எடை இருபது நாலு', 'எடை 900', 'எடை', 'எடை ஆறு ஏழு', 'எடை 70 எடை ம்ம்']) {
    assert.deepEqual(fill(said), { fields: {}, unclear: ['weight_kg'] }, said)
  }
  assert.deepEqual(fill('வயது 45').fields, {})
  assert.deepEqual(fill('3 நாள் முன்னாடி வந்தார்').fields, {})
  assert.deepEqual(fill('வணக்கம்'), { fields: {}, unclear: [] })
  assert.deepEqual(fill('தொழில் ஜோசியம்').unclear, ['profession'])
})

test('later corrections win; feet and inches; word endings', () => {
  assert.equal(fill('எடை 70 இல்ல எடை 72').fields.weight_kg, '72')
  assert.equal(fill('உயரம் 5 அடி 4 அங்குலம்').fields.height_cm, '162.6')
  assert.equal(fill('முகாமில் வந்தார்').fields.acquisition_method, 'Wellness Camp')
  assert.equal(fill('பெயர் லதா அஃப்ரெஷ் பார்ட்டி').fields.full_name, 'Latha')
  assert.equal(fill('name Ravi phone 9876543210 weight 64.5 walk in').fields.acquisition_method, 'Walk-In')
})

test("someone else's name or work is not mixed in", () => {
  assert.equal(fill('பெயர் முருகன் நண்பர் பெயர் ராஜா மூலமாக வந்தார்').fields.full_name, 'Murugan')
  assert.equal(fill('பெயர் எம் முருகன் போன் 9876543210').fields.full_name, 'M Murugan')
  assert.equal(fill('வீட்டு வேலை செய்றாங்க').fields.profession, undefined)
})

test('names in English letters', () => {
  const cases = {
    'முருகன்': 'Murugan', 'சுப்புலட்சுமி': 'Subbulakshmi', 'எழிலரசி': 'Ezhilarasi', 'செல்வி': 'Selvi', 'மீனா': 'Meena', 'கண்ணன்': 'Kannan', 'வெற்றிவேல்': 'Vetrivel',
    'தமிழ்செல்வன்': 'Thamizhselvan', 'ஆறுமுகம்': 'Arumugam', 'எஸ் குமார்': 'S Kumar', 'அம்பிகா': 'Ambiga', 'லக்ஷ்மி': 'Lakshmi', 'மகாலட்சுமி': 'Mahalakshmi', 'சுப்பிரமணியன்': 'Subramanian', 'அஞ்சலி': 'Anjali', 'பூங்கொடி': 'Poongodi',
  }
  for (const [ta, en] of Object.entries(cases)) assert.equal(englishName(ta.split(' ')), en)
})
