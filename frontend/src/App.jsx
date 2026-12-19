import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button.jsx'
import { Input } from '@/components/ui/input.jsx'
import { Label } from '@/components/ui/label.jsx'
import { Textarea } from '@/components/ui/textarea.jsx'
import { Card, CardContent } from '@/components/ui/card.jsx'
import { MessageSquare, Mail, Building, Upload, Send, MessageCircle } from 'lucide-react'
import './App.css'

// Complaints are emailed through FormSubmit (formsubmit.co): free, no account or API key.
// The random string is FormSubmit's alias for the admin inbox, so the address stays out of the page.
// A normal form post is used (not AJAX) because FormSubmit only attaches photos on normal posts.
const FORM_ACTION = 'https://formsubmit.co/7afc24a9eb24d83d6095f89129fa3135'
const MAX_UPLOAD_BYTES = 9.5 * 1024 * 1024 // FormSubmit accepts up to 10MB of files per submission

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

function App() {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    floor: '',
    room: '',
    complaint: '',
    image: null
  })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitStatus, setSubmitStatus] = useState(null)

  const handleInputChange = (e) => {
    const { name, value } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: value
    }))
  }

  const handleImageChange = async (e) => {
    const input = e.target
    const picked = input.files[0]
    const file = picked ? await compressImage(picked) : null
    if (file && file.size > MAX_UPLOAD_BYTES) {
      alert('This file is too large to send here. Please send it on WhatsApp instead.')
      input.value = '' // Clear the input
      setFormData(prev => ({ ...prev, image: null }))
      return
    }
    setFormData(prev => ({
      ...prev,
      image: file
    }))
  }

  // FormSubmit sends the visitor back here with ?submitted=1 once the complaint is emailed.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('submitted') === '1') {
      setSubmitStatus('success')
      window.history.replaceState(null, '', window.location.pathname)
      setTimeout(() => document.getElementById('submit-status')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100)
    }
    // If the visitor taps Back from FormSubmit, the page comes back from cache: re-enable the button.
    const onPageShow = (event) => { if (event.persisted) setIsSubmitting(false) }
    window.addEventListener('pageshow', onPageShow)
    return () => window.removeEventListener('pageshow', onPageShow)
  }, [])

  const handleSubmit = (e) => {
    e.preventDefault()
    setIsSubmitting(true)
    setSubmitStatus(null)

    try {
      const { name, email, phone, floor, room, complaint, image } = formData
      const post = document.createElement('form')
      post.method = 'POST'
      post.action = FORM_ACTION
      post.enctype = 'multipart/form-data'
      post.style.display = 'none'
      const add = (key, value) => {
        const input = document.createElement('input')
        input.type = 'hidden'
        input.name = key
        input.value = value
        post.appendChild(input)
      }
      add('_subject', `New Complaint from Kop Villa - Floor ${floor}, Room ${room}`)
      add('_template', 'table')
      add('_captcha', 'false')
      add('_next', `${window.location.origin}${window.location.pathname}?submitted=1`)
      add('_honey', e.target.elements._honey.value) // spam trap: real people leave it empty
      add('Name', name)
      add('email', email) // FormSubmit uses this as the Reply-To address
      if (phone) add('Phone', phone)
      add('Floor', floor)
      add('Room', room)
      add('Complaint', complaint)
      if (image) {
        try {
          const fileInput = document.createElement('input')
          fileInput.type = 'file'
          fileInput.name = 'attachment'
          const files = new DataTransfer()
          files.items.add(image)
          fileInput.files = files.files
          post.appendChild(fileInput)
        } catch (error) {
          console.error('This browser cannot attach the photo; sending the complaint without it.', error)
        }
      }
      document.body.appendChild(post)
      post.submit() // the browser goes to FormSubmit, then comes back with ?submitted=1
    } catch (error) {
      console.error('Error submitting complaint:', error)
      setSubmitStatus('error')
      setIsSubmitting(false)
    }
  }

  const handleWhatsApp = () => {
    const message = encodeURIComponent(`Hello, I would like to submit a complaint/feedback for Kop Villa.`)
    window.open(`https://wa.me/8801982780739?text=${message}`, '_blank')
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-pink-100 via-pink-50 to-pink-100">
      {/* Header Section */}
      <div className="text-center pt-12 pb-8">
        <div className="w-32 h-32 mx-auto mb-6 bg-white rounded-full shadow-lg flex items-center justify-center">
          <img src="/rose_villa_logo.png" alt="Kop Villa Logo" className="w-20 h-20 object-contain" />
        </div>
        <h1 className="text-4xl font-bold text-pink-600 mb-2">Kop Villa</h1>
        <p className="text-xl text-pink-700">Complaint & Feedback System</p>
      </div>

      {/* Main Form Card */}
      <div className="max-w-md mx-auto px-4 pb-8">
        <Card className="bg-white rounded-3xl shadow-xl border-0 overflow-hidden">
          <CardContent className="p-6">
            {/* Submit Your Complaint Header */}
            <div className="flex items-center gap-3 mb-6">
              <div className="w-12 h-12 bg-pink-500 rounded-full flex items-center justify-center">
                <MessageSquare className="w-6 h-6 text-white" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-pink-800">Submit Your Complaint</h2>
                <p className="text-pink-600 text-sm">We value your feedback and will address your concerns promptly</p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Hidden spam trap: bots fill it, people never see it */}
              <input type="text" name="_honey" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ display: 'none' }} />
              {/* Personal Information Section */}
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 bg-pink-500 rounded-full flex items-center justify-center">
                    <Mail className="w-5 h-5 text-white" />
                  </div>
                  <h3 className="text-xl font-bold text-pink-800">Personal Information</h3>
                </div>
                
                <div className="space-y-4">
                  <div>
                    <Label className="text-pink-800 font-semibold text-base mb-2 block">
                      Full Name <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      name="name"
                      type="text"
                      value={formData.name}
                      onChange={handleInputChange}
                      required
                      className="bg-pink-50 border-pink-200 rounded-xl h-12 text-base focus:border-pink-400 focus:ring-pink-400"
                      placeholder="Enter your full name"
                    />
                  </div>
                  
                  <div>
                    <Label className="text-pink-800 font-semibold text-base mb-2 block">
                      Email Address <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      name="email"
                      type="email"
                      value={formData.email}
                      onChange={handleInputChange}
                      required
                      className="bg-pink-50 border-pink-200 rounded-xl h-12 text-base focus:border-pink-400 focus:ring-pink-400"
                      placeholder="Enter your email"
                    />
                  </div>
                  
                  <div>
                    <Label className="text-pink-800 font-semibold text-base mb-2 block">
                      Phone Number <span className="text-pink-500 text-sm ml-2">Optional</span>
                    </Label>
                    <Input
                      name="phone"
                      type="tel"
                      value={formData.phone}
                      onChange={handleInputChange}
                      className="bg-pink-50 border-pink-200 rounded-xl h-12 text-base focus:border-pink-400 focus:ring-pink-400"
                      placeholder="Enter your phone number"
                    />
                  </div>
                </div>
              </div>

              {/* Location Details Section */}
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 bg-pink-500 rounded-full flex items-center justify-center">
                    <Building className="w-5 h-5 text-white" />
                  </div>
                  <h3 className="text-xl font-bold text-pink-800">Location Details</h3>
                </div>
                
                <div className="space-y-4">
                  <div>
                    <Label className="text-pink-800 font-semibold text-base mb-2 block">
                      Floor Number <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      name="floor"
                      type="text"
                      value={formData.floor}
                      onChange={handleInputChange}
                      required
                      className="bg-pink-50 border-pink-200 rounded-xl h-12 text-base focus:border-pink-400 focus:ring-pink-400"
                      placeholder="e.g., 3rd Floor, Ground Floor"
                    />
                  </div>
                  
                  <div>
                    <Label className="text-pink-800 font-semibold text-base mb-2 block">
                      Room Number <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      name="room"
                      type="text"
                      value={formData.room}
                      onChange={handleInputChange}
                      required
                      className="bg-pink-50 border-pink-200 rounded-xl h-12 text-base focus:border-pink-400 focus:ring-pink-400"
                      placeholder="e.g., 301, A-12"
                    />
                  </div>
                </div>
              </div>

              {/* Complaint Details Section */}
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 bg-pink-500 rounded-full flex items-center justify-center">
                    <MessageSquare className="w-5 h-5 text-white" />
                  </div>
                  <h3 className="text-xl font-bold text-pink-800">Complaint Details</h3>
                </div>
                
                <div>
                  <Label className="text-pink-800 font-semibold text-base mb-2 block">
                    Describe your complaint in detail <span className="text-red-500">*</span>
                  </Label>
                  <Textarea
                    name="complaint"
                    value={formData.complaint}
                    onChange={handleInputChange}
                    required
                    rows={4}
                    className="bg-pink-50 border-pink-200 rounded-xl text-base focus:border-pink-400 focus:ring-pink-400 resize-none"
                    placeholder="Please provide detailed information about your complaint or feedback..."
                  />
                </div>
              </div>

              {/* Supporting Evidence Section */}
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 bg-pink-500 rounded-full flex items-center justify-center">
                    <Upload className="w-5 h-5 text-white" />
                  </div>
                  <h3 className="text-xl font-bold text-pink-800">Supporting Evidence</h3>
                </div>
                
                <div>
                  <Label className="text-pink-800 font-semibold text-base mb-2 block">
                    Upload Image <span className="text-pink-500 text-sm ml-2">Optional</span>
                  </Label>
                  <div className="border-2 border-dashed border-pink-300 rounded-xl p-8 text-center bg-pink-25">
                    <Upload className="w-12 h-12 text-pink-400 mx-auto mb-4" />
                    <Input
                      id="image-upload"
                      name="image"
                      type="file"
                      accept="image/*"
                      onChange={handleImageChange}
                      className="hidden"
                    />
                    <Label
                      htmlFor="image-upload"
                      className="cursor-pointer text-pink-600 font-medium text-base block mb-2"
                    >
                      Click to upload an image or drag and drop
                    </Label>
                    <p className="text-pink-500 text-sm">
                      Photos are resized automatically before sending. For videos, please use WhatsApp.
                    </p>
                    {formData.image && (
                      <p className="text-green-600 text-sm mt-2 font-medium">
                        Selected: {formData.image.name}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Submit Button */}
              <Button
                type="submit"
                disabled={isSubmitting}
                className="w-full bg-gradient-to-r from-pink-500 to-pink-600 hover:from-pink-600 hover:to-pink-700 text-white font-bold py-4 text-lg rounded-xl h-14"
              >
                {isSubmitting ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <Send className="w-5 h-5 mr-2" />
                    Submit Complaint
                  </>
                )}
              </Button>

              {/* Status Messages */}
              {submitStatus === 'success' && (
                <div id="submit-status" className="p-4 bg-green-50 border border-green-200 rounded-xl">
                  <p className="text-green-800 font-medium text-center">
                    ✅ Your complaint has been submitted successfully! We will get back to you soon.
                  </p>
                </div>
              )}
              
              {submitStatus === 'error' && (
                <div className="p-4 bg-red-50 border border-red-200 rounded-xl">
                  <p className="text-red-800 font-medium text-center">
                    ❌ There was an error submitting your complaint. Please try again or contact us directly.
                  </p>
                </div>
              )}
            </form>
          </CardContent>
        </Card>

        {/* WhatsApp Contact Card */}
        <Card className="bg-white rounded-3xl shadow-xl border-0 mt-6">
          <CardContent className="p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-green-500 rounded-full flex items-center justify-center">
                <MessageCircle className="w-5 h-5 text-white" />
              </div>
              <h3 className="text-xl font-bold text-pink-800">Quick Contact</h3>
            </div>
            
            <Button
              onClick={handleWhatsApp}
              className="w-full bg-green-500 hover:bg-green-600 text-white font-bold py-4 text-lg rounded-xl h-14 mb-3"
            >
              <MessageCircle className="w-5 h-5 mr-2" />
              WhatsApp
            </Button>
            
            <p className="text-pink-600 text-center text-sm">
              পানি নাই? নাকি ছোটখাটো সমস্যা? Just WhatsApp us
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export default App

