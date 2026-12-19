// Vercel serverless function: receives a complaint from the site and emails it to the admin via Resend.
// RESEND_API_KEY is set in the Vercel project's Environment Variables, never in code.
// Without a verified domain, Resend only delivers to the email address that owns the Resend account,
// so ADMIN_EMAIL must stay that address unless a domain is verified (then set FROM_EMAIL too).

const RESEND_URL = 'https://api.resend.com/emails'
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'iftekharm802@gmail.com'
const FROM_EMAIL = process.env.FROM_EMAIL || 'Rose Villa Complaints <onboarding@resend.dev>'
const MAX_IMAGE_BASE64 = 4 * 1024 * 1024 // Vercel accepts request bodies up to 4.5MB

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

const row = (label, value) => `
  <tr>
    <td style="padding:8px 12px;border:1px solid #f3c4d6;background:#fdf2f8;font-weight:bold;white-space:nowrap;vertical-align:top">${label}</td>
    <td style="padding:8px 12px;border:1px solid #f3c4d6;white-space:pre-wrap">${escapeHtml(value)}</td>
  </tr>`

module.exports = async (req, res) => {
  const apiKey = process.env.RESEND_API_KEY

  if (req.method === 'GET') {
    return res.status(200).json({ service: 'Rose Villa complaints', emailConfigured: Boolean(apiKey) })
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST')
    return res.status(405).json({ success: false, message: 'Method not allowed' })
  }
  if (!apiKey) {
    console.error('RESEND_API_KEY is not set')
    return res.status(500).json({ success: false, message: 'Email is not configured on the server.' })
  }

  let body = req.body
  if (typeof body === 'string') {
    try { body = JSON.parse(body) } catch { body = null }
  }
  if (!body || typeof body !== 'object') {
    return res.status(400).json({ success: false, message: 'Invalid request.' })
  }

  // Spam trap: the hidden field is empty for real people. Pretend success so bots learn nothing.
  if (body._honey) return res.status(200).json({ success: true })

  const field = (key, max) => String(body[key] ?? '').trim().slice(0, max)
  const oneLine = (value) => value.replace(/[\r\n]+/g, ' ')
  const name = oneLine(field('name', 200))
  const email = oneLine(field('email', 200))
  const phone = oneLine(field('phone', 50))
  const floor = oneLine(field('floor', 50))
  const room = oneLine(field('room', 50))
  const issue = oneLine(field('issue', 50))
  const complaint = field('complaint', 10000)

  if (!name || !email || !floor || !room || !complaint) {
    return res.status(400).json({ success: false, message: 'Please fill in all required fields.' })
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ success: false, message: 'Please enter a valid email address.' })
  }

  const attachments = []
  const image = body.image
  if (image && typeof image === 'object' && typeof image.data === 'string' && image.data) {
    if (!/^image\/[a-z0-9.+-]+$/i.test(String(image.contentType || ''))) {
      return res.status(400).json({ success: false, message: 'Only image files can be attached.' })
    }
    if (image.data.length > MAX_IMAGE_BASE64) {
      return res.status(413).json({ success: false, message: 'The photo is too large. Please send it on WhatsApp.' })
    }
    const safeName = String(image.filename || 'photo').replace(/[^\w.-]+/g, '_').slice(0, 80) || 'photo'
    attachments.push({ filename: safeName, content: image.data })
  }

  const html = `
  <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#333">
    <div style="background:#c9264e;color:#fff;padding:16px 20px;border-radius:8px 8px 0 0">
      <h2 style="margin:0">Rose Villa - New Complaint</h2>
    </div>
    <table style="border-collapse:collapse;width:100%;margin-top:0">
      ${row('Issue', issue || 'Not chosen')}
      ${row('Name', name)}
      ${row('Email', email)}
      ${phone ? row('Phone', phone) : ''}
      ${row('Floor', floor)}
      ${row('Room', room)}
      ${row('Complaint', complaint)}
      ${row('Photo', attachments.length ? 'Attached' : 'None')}
    </table>
    <p style="color:#6b7280;font-size:13px">Reply to this email to answer ${escapeHtml(name)} directly.</p>
  </div>`

  const payload = {
    from: FROM_EMAIL,
    to: [ADMIN_EMAIL],
    reply_to: email,
    subject: `New Complaint from Rose Villa - ${issue ? `${issue} - ` : ''}Floor ${floor}, Room ${room}`,
    html,
    ...(attachments.length ? { attachments } : {})
  }

  try {
    const response = await fetch(RESEND_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    if (!response.ok) {
      console.error('Resend error', response.status, await response.text())
      return res.status(502).json({ success: false, message: 'Could not send the complaint email.' })
    }
    return res.status(200).json({ success: true })
  } catch (error) {
    console.error('Resend request failed', error)
    return res.status(502).json({ success: false, message: 'Could not send the complaint email.' })
  }
}
