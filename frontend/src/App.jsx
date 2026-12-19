import { useEffect, useRef, useState } from 'react'
import './ticket.css'

// Complaints go to this site's own Vercel function (api/submit-complaint.js), which emails them via Resend.
const SUBMIT_URL = '/api/submit-complaint'
const SUBMIT_TIMEOUT_MS = 30000
const MAX_UPLOAD_BYTES = 3 * 1024 * 1024 // after base64 this stays under Vercel's 4.5MB request limit
const WHATSAPP_URL = `https://wa.me/8801982780739?text=${encodeURIComponent('Hello, I would like to submit a complaint/feedback for Rose Villa.')}`

const WORDS = ['পানি নাই?', 'কারেন্ট নেই?', 'গ্যাস নেই?', 'ছোটখাটো সমস্যা?']

const ISSUES = [
  { id: 'Water', d: 'M12 3.5s6 6.4 6 10.6a6 6 0 0 1-12 0c0-4.2 6-10.6 6-10.6Z', hint: 'e.g. No water in the kitchen tap since morning' },
  { id: 'Electricity', d: 'M13 2.5 4.5 13.5H11l-1 8 8.5-11H12l1-8Z', hint: 'e.g. The bedroom lights went out and the breaker keeps tripping' },
  { id: 'Gas', d: 'M12 21.5c3.9 0 6.8-2.7 6.8-6.4 0-4.2-3.8-6.6-4.8-10.9-2.5 1.9-3.9 4.4-3.9 6.8-1.1-.8-1.9-1.9-2.2-3-1.6 1.6-2.7 3.7-2.7 7.1 0 3.7 2.9 6.4 6.8 6.4Z', hint: 'e.g. Very low gas pressure on the stove' },
  { id: 'Cleaning', d: 'M12 4c.7 4.6 2.4 7.3 8 8-5.6.7-7.3 3.4-8 8-.7-4.6-2.4-7.3-8-8 5.6-.7 7.3-3.4 8-8Z', hint: 'e.g. The stairs on our floor need cleaning' },
  { id: 'Other', d: 'M4.5 12a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0Z M10.5 12a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0Z M16.5 12a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0Z', hint: 'Tell us what happened, and where' }
]
const DEFAULT_HINT = 'What happened, and where?'

// Numbers shown at the bottom of the page. `tel` is what the phone dials, `show` is what people read.
const MANAGEMENT_NUMBERS = [
  { label: 'Problem solutions', numbers: [{ show: '+880 1982 780739', tel: '+8801982780739' }] },
  { label: 'Rent related queries only', numbers: [{ show: '+880 1946 261574', tel: '+8801946261574' }] },
  { label: 'Anything else', numbers: [{ show: '+880 1982 780739', tel: '+8801982780739' }] }
]
const EMERGENCY_NUMBERS = [
  { label: 'Emergency', numbers: [{ show: '999', tel: '999' }], urgent: true },
  { label: 'Fire service', numbers: [{ show: '102', tel: '102' }, { show: '01901-020962', tel: '01901020962' }] }
]

const EMPTY_FORM = { name: '', email: '', phone: '', floor: '', room: '', complaint: '', issue: '', image: null }

const readAsBase64 = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result).split(',')[1] || '')
  reader.onerror = () => reject(reader.error)
  reader.readAsDataURL(file)
})

// Shrink a photo in the browser so phone pictures upload quickly and stay under the limit.
const compressImage = (file, maxSide = 1600, quality = 0.8) => new Promise((resolve) => {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return resolve(file)
  const url = URL.createObjectURL(file)
  const img = new Image()
  img.onload = () => {
    URL.revokeObjectURL(url)
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.width * scale)
    canvas.height = Math.round(img.height * scale)
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    canvas.toBlob((blob) => {
      if (!blob || blob.size >= file.size) return resolve(file)
      const name = file.name.replace(/\.[^.]+$/, '') + '.jpg'
      resolve(new File([blob], name, { type: 'image/jpeg' }))
    }, 'image/jpeg', quality)
  }
  img.onerror = () => {
    URL.revokeObjectURL(url)
    resolve(file)
  }
  img.src = url
})

const todayLabel = () =>
  new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Dhaka' })
    .format(new Date())
    .toUpperCase()

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

const Icon = ({ d, size = 20, width = 1.9, className, children }) => (
  <svg aria-hidden="true" className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
    {d ? <path d={d} /> : children}
  </svg>
)

const ChatIcon = (props) => <Icon {...props} d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
const PinIcon = (props) => <Icon {...props}><path d="M12 21s-7-6.1-7-11.5a7 7 0 0 1 14 0C19 14.9 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.5" /></Icon>
const PersonIcon = (props) => <Icon {...props}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></Icon>
const ArrowUpRight = (props) => <Icon {...props}><path d="M7 17 17 7" /><path d="M8 7h9v9" /></Icon>
const PhoneIcon = (props) => <Icon {...props} d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z" />
const ArrowRight = (props) => <Icon {...props}><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></Icon>
const CameraIcon = (props) => (
  <Icon {...props}>
    <path d="M14.5 4h-5L7.5 6.5H5a2 2 0 0 0-2 2V18a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5a2 2 0 0 0-2-2h-2.5Z" />
    <circle cx="12" cy="13" r="3.5" />
  </Icon>
)

// The big Bengali line in the header: slides to the next question every couple of seconds.
// It stays still on the first line when the person has asked their device for reduced motion.
function RotatingWords() {
  const [index, setIndex] = useState(0)
  const [snapping, setSnapping] = useState(false)
  const indexRef = useRef(0)

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    let timer = null
    let snap = null

    const stop = () => {
      clearInterval(timer)
      clearTimeout(snap)
      timer = null
    }
    const tick = () => {
      const next = indexRef.current + 1
      indexRef.current = next
      setSnapping(false)
      setIndex(next)
      if (next >= WORDS.length) {
        // We slid onto the copy of the first word; jump back to the real one without animating.
        snap = setTimeout(() => {
          indexRef.current = 0
          setSnapping(true)
          setIndex(0)
        }, 650)
      }
    }
    const sync = () => {
      if (mq?.matches) {
        stop()
        indexRef.current = 0
        setSnapping(true)
        setIndex(0)
      } else if (!timer) {
        timer = setInterval(tick, 2200)
      }
    }

    sync()
    mq?.addEventListener?.('change', sync)
    return () => {
      stop()
      mq?.removeEventListener?.('change', sync)
    }
  }, [])

  return (
    <>
      <div className="rv-words" aria-hidden="true">
        <div className={`rv-words__strip${snapping ? ' is-snapping' : ''}`} style={{ transform: `translateY(${-index * 1.5}em)` }}>
          {[...WORDS, WORDS[0]].map((word, i) => <span key={i}>{word}</span>)}
        </div>
      </div>
      <span className="rv-sr">{WORDS.join(' ')}</span>
    </>
  )
}

function NumberList({ items }) {
  return (
    <ul className="rv-calls">
      {items.map((item) => (
        <li key={item.label} className="rv-call">
          <span className="rv-call__label">{item.label}</span>
          <span className="rv-call__nums">
            {item.numbers.map((number) => (
              <a
                key={number.tel}
                className={`rv-num${item.urgent ? ' rv-num--urgent' : ''}`}
                href={`tel:${number.tel}`}
                aria-label={`Call ${item.label}, ${number.show}`}
              >
                <PhoneIcon size={16} width={2} />
                {number.show}
              </a>
            ))}
          </span>
        </li>
      ))}
    </ul>
  )
}

function App() {
  const [formData, setFormData] = useState(EMPTY_FORM)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [sent, setSent] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [photoNote, setPhotoNote] = useState('')
  const fileInputRef = useRef(null)
  const ticketRef = useRef(null)
  const today = todayLabel()
  const locked = isSubmitting || sent
  const activeIssue = ISSUES.find((issue) => issue.id === formData.issue)

  const handleInputChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
  }

  const pickIssue = (id) => {
    setFormData((prev) => ({ ...prev, issue: prev.issue === id ? '' : id }))
  }

  const clearPhoto = () => {
    if (fileInputRef.current) fileInputRef.current.value = ''
    setFormData((prev) => ({ ...prev, image: null }))
  }

  const handleImageChange = async (e) => {
    const picked = e.target.files[0]
    setPhotoNote('')
    if (!picked) {
      setFormData((prev) => ({ ...prev, image: null }))
      return
    }
    const file = await compressImage(picked)
    if (file.size > MAX_UPLOAD_BYTES) {
      clearPhoto()
      setPhotoNote('This photo is too large to send here. Please send it on WhatsApp instead.')
      return
    }
    setFormData((prev) => ({ ...prev, image: file }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (locked) return
    setIsSubmitting(true)
    setErrorMessage('')

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), SUBMIT_TIMEOUT_MS)
    try {
      const { name, email, phone, floor, room, complaint, issue, image } = formData
      const payload = {
        name,
        email,
        phone,
        floor,
        room,
        complaint,
        issue,
        _honey: e.target.elements._honey.value // spam trap: real people leave it empty
      }
      if (image) {
        payload.image = {
          filename: image.name,
          contentType: image.type || 'image/jpeg',
          data: await readAsBase64(image)
        }
      }

      const response = await fetch(SUBMIT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal
      })
      const result = await response.json().catch(() => ({}))

      if (response.ok && result.success) {
        setSent(true)
      } else {
        console.error('Complaint was not accepted:', result.message || response.status)
        setErrorMessage(response.status === 400 && result.message ? result.message : 'Your complaint could not be sent.')
      }
    } catch (error) {
      console.error('Error submitting complaint:', error)
      setErrorMessage('Your complaint could not be sent.')
    } finally {
      clearTimeout(timer)
      setIsSubmitting(false)
    }
  }

  const startNewTicket = () => {
    setFormData(EMPTY_FORM)
    if (fileInputRef.current) fileInputRef.current.value = ''
    setPhotoNote('')
    setErrorMessage('')
    setSent(false)
    ticketRef.current?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' })
  }

  return (
    <div className="rv-page">
      <section className="rv-hero">
        <span className="rv-ring rv-ring--lg" aria-hidden="true" />
        <span className="rv-ring rv-ring--sm" aria-hidden="true" />
        <div className="rv-hero__inner">
          <header className="rv-brand">
            <div className="rv-brand__logo">
              <img src="/rose_villa_logo.png" alt="Rose Villa logo" width="30" height="26" />
            </div>
            <div>
              <h1>Rose Villa</h1>
              <p>Complaint &amp; Feedback</p>
            </div>
          </header>

          <ul className="rv-meta">
            <li>
              <PinIcon size={16} width={2} />
              <span>Madarkhola Road, Santosh, Tangail Sadar, Tangail</span>
            </li>
            <li>
              <PersonIcon size={16} width={2} />
              <span>Owner: Professor ASM Musa Sayeedi</span>
            </li>
          </ul>

          <p className="rv-kicker">SOMETHING WRONG AT ROSE VILLA?</p>
          <RotatingWords />
          <p className="rv-tagline">Tell us. We&apos;ll sort it out.</p>

          <a className="rv-wa" href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">
            <span className="rv-wa__icon"><ChatIcon size={24} /></span>
            <span className="rv-wa__text">
              <span className="rv-wa__title">WhatsApp us</span>
              <span className="rv-wa__sub">Quickest way to reach us</span>
            </span>
            <ArrowUpRight size={20} width={2} />
          </a>
        </div>
      </section>

      <div className="rv-ticket-wrap" ref={ticketRef}>
        <form className="rv-ticket" aria-labelledby="ticket-title" onSubmit={handleSubmit}>
          {/* Hidden spam trap: bots fill it, people never see it */}
          <input type="text" name="_honey" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ display: 'none' }} />

          <div className="rv-ticket__head">
            <div>
              <p id="ticket-title" className="rv-ticket__kicker">COMPLAINT TICKET</p>
              <h2 className="rv-ticket__title">What&apos;s wrong?</h2>
            </div>
            <p className="rv-date">DATE<strong>{today}</strong></p>
          </div>

          <div className="rv-section">
            <div className="rv-group" role="group" aria-labelledby="issue-label">
              <p id="issue-label" className="rv-mono">ISSUE</p>
              <div className="rv-chips">
                {ISSUES.map((issue) => (
                  <button
                    key={issue.id}
                    type="button"
                    className="rv-chip"
                    aria-pressed={formData.issue === issue.id}
                    onClick={() => pickIssue(issue.id)}
                    disabled={locked}
                  >
                    <Icon d={issue.d} size={16} width={2} />
                    {issue.id}
                  </button>
                ))}
              </div>
            </div>

            <div className="rv-boxes">
              <label className="rv-box">
                <span className="rv-mono">FLOOR</span>
                <input name="floor" type="text" value={formData.floor} onChange={handleInputChange} required placeholder="3" autoComplete="off" disabled={locked} />
              </label>
              <label className="rv-box">
                <span className="rv-mono">ROOM</span>
                <input name="room" type="text" value={formData.room} onChange={handleInputChange} required placeholder="3B" autoComplete="off" disabled={locked} />
              </label>
            </div>

            <label className="rv-field">
              <span className="rv-mono">DETAILS</span>
              <textarea
                name="complaint"
                rows={3}
                value={formData.complaint}
                onChange={handleInputChange}
                required
                placeholder={activeIssue ? activeIssue.hint : DEFAULT_HINT}
                disabled={locked}
              />
            </label>

            <div className="rv-photo-wrap">
              <label className="rv-photo">
                <CameraIcon size={22} width={1.8} className="rv-photo__icon" />
                <span className="rv-photo__label">{formData.image ? formData.image.name : 'Attach a photo'}</span>
                <span className="rv-photo__hint">{formData.image ? 'Change' : 'Optional'}</span>
                <input ref={fileInputRef} id="image-upload" name="image" type="file" accept="image/*" onChange={handleImageChange} disabled={locked} />
              </label>
              {formData.image && !locked && (
                <button type="button" className="rv-text-btn" onClick={clearPhoto}>Remove photo</button>
              )}
              {photoNote && <p className="rv-note" role="alert">{photoNote}</p>}
              {!photoNote && !formData.image && <p className="rv-note">Videos? Send them on WhatsApp.</p>}
            </div>
          </div>

          <div className="rv-perf" aria-hidden="true"><span /></div>

          <div className="rv-stub">
            {sent && (
              <div className="rv-stamp" aria-hidden="true">
                <span className="rv-stamp__word">RECEIVED</span>
                <span className="rv-stamp__date">{today}</span>
              </div>
            )}
            <p className="rv-mono">YOUR DETAILS</p>
            <label className="rv-line">
              Name
              <input name="name" type="text" value={formData.name} onChange={handleInputChange} required placeholder="Your full name" autoComplete="name" disabled={locked} />
            </label>
            <label className="rv-line">
              Email
              <input name="email" type="email" value={formData.email} onChange={handleInputChange} required placeholder="you@email.com" autoComplete="email" disabled={locked} />
            </label>
            <label className="rv-line">
              Phone · optional
              <input name="phone" type="tel" value={formData.phone} onChange={handleInputChange} placeholder="01XXXXXXXXX" autoComplete="tel" disabled={locked} />
            </label>

            {sent ? (
              <div id="submit-status" className="rv-done" role="status">
                <p className="rv-done__title">Ticket received.</p>
                <p className="rv-done__text">It is with Rose Villa management now. If it is urgent, WhatsApp us too.</p>
                <button type="button" className="rv-outline-btn" onClick={startNewTicket}>New ticket</button>
              </div>
            ) : (
              <button type="submit" className="rv-send" disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <span className="rv-spinner" aria-hidden="true" />
                    Sending…
                  </>
                ) : (
                  <>
                    Stamp &amp; send
                    <ArrowRight size={20} width={2} />
                  </>
                )}
              </button>
            )}

            {errorMessage && !sent && (
              <p className="rv-error" role="alert">
                {errorMessage} Please try again, or <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">send it on WhatsApp</a>.
              </p>
            )}
          </div>
        </form>
      </div>

      <footer className="rv-contacts" aria-labelledby="numbers-title">
        <div className="rv-contacts__head">
          <h2 id="numbers-title">Useful numbers</h2>
          <p>Tap a number to call.</p>
        </div>

        <div className="rv-card">
          <p className="rv-mono">MANAGEMENT</p>
          <NumberList items={MANAGEMENT_NUMBERS} />
        </div>

        <div className="rv-card rv-card--sos">
          <p className="rv-mono">EMERGENCY</p>
          <NumberList items={EMERGENCY_NUMBERS} />
        </div>

        <p className="rv-footer">Rose Villa · Complaint &amp; Feedback</p>
      </footer>
    </div>
  )
}

export default App
