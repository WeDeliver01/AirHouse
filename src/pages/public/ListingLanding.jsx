import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { Card, Button, Input, LoadingSpinner, ErrorState, SmartImage } from '../../components/ui'
import { toast } from 'react-hot-toast'
import { Building2, User, Mail, Phone, MapPin, CheckCircle, ExternalLink } from 'lucide-react'
import { recordPageView, recordOutboundClick } from '../../lib/siteAnalytics'
import { formatCurrency } from '../../lib/utils'
import { notifyNewLead } from '../../lib/notifications'
import { bookingPlatformLabel, safeBookingUrl } from '../../lib/bookingLink'
import { ListingVideos } from '../../components/ListingVideos'

const TYPE_LABEL = {
  getaway_stay: 'Getaway Stay',
  apartment: 'Apartment',
  house: 'House',
}

/**
 * A property's own, unique public URL: airhouse.co.za/:slug.
 *
 * This is the link meant to go on a social/search ad for one specific
 * listing. Unlike /lead/:campaignId, it needs no campaign — it resolves a
 * property directly (migration 031) so every listing gets a URL the moment
 * it's created, whether or not it's ever attached to a creator campaign.
 *
 * Short-term rentals redirect on to the external booking platform, but only
 * after this page records that the visitor passed through AirHouse first.
 * Everything else captures the enquiry inline.
 */
const ListingLanding = () => {
  const { slug } = useParams()
  const [property, setProperty] = useState(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [redirecting, setRedirecting] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [formData, setFormData] = useState({ name: '', email: '', phone: '', message: '', consent: false })
  const [errors, setErrors] = useState({})

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      try {
        const { data, error } = await supabase
          .from('properties')
          .select(`
            id, slug, title, description, price_zar, location_city, location_suburb,
            bedrooms, bathrooms, property_type, listing_category,
            nightly_rate, guest_capacity, external_booking_url, booking_platform,
            photo_urls, video_urls, developer_id,
            developer:profiles!developer_id (full_name, company_name)
          `)
          .eq('slug', slug)
          .eq('status', 'active')
          .maybeSingle()

        if (error) throw error
        if (!data) {
          setNotFound(true)
          return
        }
        setProperty(data)
        recordPageView(`/${slug}`, data.id)
      } catch (e) {
        console.error('Error loading listing:', e)
        setNotFound(true)
      } finally {
        setLoading(false)
      }
    }
    if (slug) load()
  }, [slug])

  const isShortTermRental = property?.listing_category === 'short_term_rental'
  const canRedirect = isShortTermRental && !!safeBookingUrl(property?.external_booking_url)

  const browseUrl = property ? `/properties?type=${property.property_type}` : '/properties'
  const typeLabel = property ? (TYPE_LABEL[property.property_type] || 'Properties') : ''

  const handleContinueToBook = () => {
    if (!property) return
    setRedirecting(true)
    recordOutboundClick(property.id, `/${slug}`)
    // Give the analytics write a brief head start before navigating away;
    // it is fire-and-forget either way, this just improves delivery odds.
    setTimeout(() => {
      window.location.href = safeBookingUrl(property.external_booking_url)
    }, 150)
  }

  const updateField = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: null }))
  }

  const CONSENT_TEXT =
    'I agree that my details may be shared with this listing’s developer so they can contact me about it.'

  const validate = () => {
    const next = {}
    if (!formData.name.trim()) next.name = 'Name is required'
    if (!formData.email.trim()) next.email = 'Email is required'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) next.email = 'Please enter a valid email'
    if (!formData.phone.trim()) next.phone = 'Phone number is required'
    if (!formData.consent) next.consent = 'Please agree to be contacted about this listing'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!validate() || !property) return
    setSubmitting(true)
    try {
      // Generated here so the developer can be notified without reading the
      // row back, which anonymous visitors are not allowed to do (RLS).
      const leadId = crypto.randomUUID()
      const { error } = await supabase.from('leads').insert({
        id: leadId,
        property_id: property.id,
        lead_name: formData.name,
        lead_email: formData.email,
        lead_phone: formData.phone,
        notes: formData.message || null,
        source_url: window.location.href,
        status: 'new',
        pipeline_stage: 'new',
        consent_given: true,
        consent_text: CONSENT_TEXT,
      })
      if (error) throw error
      // Server-side email to the property owner; failure must not fail the
      // visitor's enquiry.
      notifyNewLead(leadId)
      setSubmitted(true)
    } catch (err) {
      console.error('Error submitting enquiry:', err)
      toast.error('Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <LoadingSpinner size="lg" text="Loading listing…" />
      </div>
    )
  }

  if (notFound) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-4">
        <ErrorState title="Listing not found" message="This listing link is no longer available." />
      </div>
    )
  }

  const photo = property.photo_urls?.[0]

  const facts = [
    isShortTermRental && property.guest_capacity != null && { icon: 'group', label: `${property.guest_capacity} guests` },
    property.bedrooms != null && { icon: 'bed', label: `${property.bedrooms} bedrooms` },
    property.bathrooms != null && { icon: 'bathtub', label: `${property.bathrooms} bathrooms` },
  ].filter(Boolean)

  return (
    <div className="min-h-screen bg-white pb-20">
      <div className="max-w-content mx-auto px-5 sm:px-8 pt-6 sm:pt-10">
        <Link
          to={browseUrl}
          className="inline-flex items-center gap-1 text-[14px] font-medium text-secondary hover:underline"
        >
          <span className="material-symbols-outlined text-[18px]">chevron_left</span>
          All {typeLabel.toLowerCase()} listings
        </Link>

        <div className="mt-5 flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-[34px] sm:text-[44px] leading-[1.05] font-bold tracking-[-0.035em] text-on-surface">
              {property.title}
            </h1>
            <p className="mt-2 text-[16px] text-on-surface-variant flex items-center gap-1.5">
              <MapPin className="w-4 h-4" strokeWidth={1.8} />
              {[property.location_suburb, property.location_city].filter(Boolean).join(', ') || 'Location pending'}
              {property.developer && (
                <span className="hidden sm:inline">
                  {' · '}Listed by {property.developer.company_name || property.developer.full_name}
                </span>
              )}
            </p>
          </div>
          <p className="text-[24px] font-semibold tracking-[-0.02em] text-on-surface whitespace-nowrap tabular">
            {isShortTermRental
              ? (property.nightly_rate ? <>{formatCurrency(property.nightly_rate)}<span className="text-[16px] font-normal text-on-surface-variant"> / night</span></> : 'Rate on request')
              : (property.price_zar ? formatCurrency(property.price_zar) : 'Price on request')}
          </p>
        </div>

        <div className="mt-6 sm:mt-8">
          {photo ? (
            <SmartImage
              src={photo}
              alt={property.title}
              width={1600}
              eager
              className="w-full h-[280px] sm:h-[460px] lg:h-[540px] object-cover rounded-[28px] sm:rounded-[36px] bg-surface-container"
            />
          ) : (
            <div className="w-full h-[240px] sm:h-[360px] rounded-[28px] sm:rounded-[36px] bg-surface-container-low flex items-center justify-center">
              <Building2 className="w-12 h-12 text-outline" strokeWidth={1.4} />
            </div>
          )}
        </div>

        {facts.length > 0 && (
          <div className="mt-6 flex flex-wrap gap-2">
            {facts.map((f) => (
              <span key={f.label} className="inline-flex items-center gap-2 h-10 px-4 rounded-full bg-surface-container-low text-[14px] font-medium text-on-surface">
                <span className="material-symbols-outlined text-[20px] text-on-surface-variant">{f.icon}</span>
                {f.label}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="max-w-content mx-auto px-5 sm:px-8 mt-10">
        <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          <div className="lg:col-span-7 space-y-6">
            <ListingVideos urls={property.video_urls} />
            {property.description && (
              <section>
                <h3 className="text-[24px] font-semibold tracking-[-0.025em] text-on-surface mb-3">About this listing</h3>
                <p className="text-[16px] leading-relaxed text-on-surface-variant whitespace-pre-line">{property.description}</p>
              </section>
            )}
            <Link to={browseUrl} className="block">
              <Button variant="secondary" className="w-full sm:w-auto">
                Browse other {typeLabel.toLowerCase()} listings
              </Button>
            </Link>
          </div>

          <Card className="lg:col-span-5 lg:sticky lg:top-24 p-6 sm:p-8 shadow-lg">
            {canRedirect ? (
              submitted ? null : (
                <>
                  <h2 className="text-[22px] font-semibold tracking-[-0.02em] mb-1">Ready to book?</h2>
                  <p className="text-sm text-on-surface-variant mb-6">
                    You'll continue on {bookingPlatformLabel(property.booking_platform, property.external_booking_url)} to complete your booking.
                  </p>
                  <Button
                    variant="primary"
                    className="w-full"
                    isLoading={redirecting}
                    onClick={handleContinueToBook}
                  >
                    Continue to book on {bookingPlatformLabel(property.booking_platform, property.external_booking_url)}
                    <ExternalLink className="w-4 h-4 ml-2" />
                  </Button>
                </>
              )
            ) : submitted ? (
              <div className="text-center py-6">
                <div className="w-16 h-16 bg-success-soft rounded-[20px] flex items-center justify-center mx-auto mb-4">
                  <CheckCircle className="w-8 h-8 text-success" strokeWidth={1.8} />
                </div>
                <h2 className="text-xl font-bold text-on-surface mb-2">Thank You!</h2>
                <p className="text-on-surface-variant mb-6">
                  Your enquiry has been received. The developer will contact you shortly.
                </p>
                <Link to={browseUrl}>
                  <Button variant="secondary" className="w-full">
                    Browse other {typeLabel.toLowerCase()} listings
                  </Button>
                </Link>
              </div>
            ) : (
              <>
                <h2 className="text-[22px] font-semibold tracking-[-0.02em] mb-1">Request Information</h2>
                <p className="text-sm text-on-surface-variant mb-6">
                  Fill in your details and we'll get back to you about this listing.
                </p>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="relative">
                    <User className="absolute left-3.5 top-[38px] w-[18px] h-[18px] text-on-surface-variant" strokeWidth={1.8} />
                    <Input
                      label="Full Name"
                      value={formData.name}
                      onChange={(e) => updateField('name', e.target.value)}
                      error={errors.name}
                      className="pl-11"
                      required
                    />
                  </div>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-[38px] w-[18px] h-[18px] text-on-surface-variant" strokeWidth={1.8} />
                    <Input
                      label="Email Address"
                      type="email"
                      value={formData.email}
                      onChange={(e) => updateField('email', e.target.value)}
                      error={errors.email}
                      className="pl-11"
                      required
                    />
                  </div>
                  <div className="relative">
                    <Phone className="absolute left-3.5 top-[38px] w-[18px] h-[18px] text-on-surface-variant" strokeWidth={1.8} />
                    <Input
                      label="Phone Number"
                      type="tel"
                      value={formData.phone}
                      onChange={(e) => updateField('phone', e.target.value)}
                      error={errors.phone}
                      className="pl-11"
                      required
                    />
                  </div>
                  <div>
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.consent}
                        onChange={(e) => updateField('consent', e.target.checked)}
                        className="mt-1 w-4 h-4 rounded shrink-0"
                      />
                      <span className="text-sm text-on-surface-variant">
                        {CONSENT_TEXT}{' '}
                        <a href="/legal/privacy" target="_blank" rel="noreferrer" className="text-secondary hover:underline">
                          Privacy Policy
                        </a>
                      </span>
                    </label>
                    {errors.consent && <p className="text-sm text-error mt-1">{errors.consent}</p>}
                  </div>
                  <Button type="submit" variant="primary" className="w-full" isLoading={submitting}>
                    Submit Enquiry
                  </Button>
                </form>
              </>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}

export default ListingLanding
