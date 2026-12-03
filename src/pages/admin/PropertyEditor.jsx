import { useState, useEffect, useRef } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import {
  supabase,
  deletePropertyPhoto,
} from '../../lib/supabase'
import {
  announceInvalidFields, describeFailedUploads, storedPhotoUrls, uploadPendingPhotos,
} from '../../lib/propertySave'
import { Button, Input, Textarea, Select, LoadingSpinner } from '../../components/ui'
import { VideoEmbed } from '../../components/VideoEmbed'
import { isTikTokShortLink, isValidVideoUrl, resolveVideoUrl } from '../../lib/video'
import { toast } from 'react-hot-toast'
import {
  ArrowLeft, Upload, ChevronUp, ChevronDown, Trash2, Save, Plus, Video,
} from 'lucide-react'
import { cn } from '../../lib/utils'

const MAX_PHOTO_SIZE = 25 * 1024 * 1024 // 25MB
const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

const STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'active', label: 'Active' },
  { value: 'sold', label: 'Sold' },
  { value: 'archived', label: 'Archived' },
]

const PROPERTY_TYPE_OPTIONS = [
  { value: 'getaway_stay', label: 'Getaway Stay (Airbnb-style)' },
  { value: 'apartment', label: 'Apartment' },
  { value: 'house', label: 'House' },
]

const LISTING_CATEGORY_OPTIONS = [
  { value: 'sale', label: 'For Sale' },
  { value: 'short_term_rental', label: 'Short-Term Rental (Airbnb, etc.)' },
]

const BOOKING_PLATFORM_OPTIONS = [
  { value: '', label: 'Select platform' },
  { value: 'airbnb', label: 'Airbnb' },
  { value: 'booking_com', label: 'Booking.com' },
  { value: 'direct', label: 'Direct booking' },
]

const slugify = (text) => {
  return (text || '')
    .toString()
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80)
}

const numericOrNull = (v) => {
  if (v === '' || v === null || v === undefined) return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

// Admin equivalent of developer/PropertyEditor.jsx: a super admin can create
// or edit a property listing on behalf of any developer. The only real
// difference from the developer's own editor is the developer picker below —
// developer_id isn't forced to auth.uid() the way the developer-facing RLS
// policy requires, because "Super admins full access on properties" (migration
// 011) only checks is_super_admin(auth.uid()), not who the row belongs to.
const AdminPropertyEditor = () => {
  const { propertyId } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const isEditing = !!propertyId
  // Set once a new listing's row exists, so pressing Save again after a
  // failed photo upload updates that row instead of inserting a duplicate
  // (which the unique slug would refuse).
  const [createdId, setCreatedId] = useState(null)

  const fileInputRef = useRef(null)

  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState({})
  const [developers, setDevelopers] = useState([])

  const [form, setForm] = useState({
    developer_id: '',
    title: '',
    slug: '',
    description: '',
    price_zar: '',
    location_city: '',
    location_suburb: '',
    latitude: '',
    longitude: '',
    bedrooms: '',
    bathrooms: '',
    parking: '',
    floor_area_sqm: '',
    status: 'draft',
    property_type: 'house',
    listing_category: 'sale',
    booking_platform: '',
    external_booking_url: '',
    guest_capacity: '',
    nightly_rate: '',
    amenities: '',
  })
  const [slugTouched, setSlugTouched] = useState(false)

  // Photos: array of { url, path?, isNew?, file? }
  const [photos, setPhotos] = useState([])
  // Track removed uploaded paths for deletion on save
  const [removedPaths, setRemovedPaths] = useState([])

  // Videos: array of external YouTube/TikTok/Instagram URLs
  const [videos, setVideos] = useState([])
  const [videoUrlInput, setVideoUrlInput] = useState('')
  const [videoUrlError, setVideoUrlError] = useState(null)

  useEffect(() => {
    const loadDevelopers = async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, company_name')
        .eq('role', 'developer')
        .order('company_name', { ascending: true })
      if (error) { console.error(error); return }
      setDevelopers(data || [])
    }
    loadDevelopers()
  }, [])

  useEffect(() => {
    if (!isEditing) return
    const load = async () => {
      setLoading(true)
      try {
        const { data, error } = await supabase
          .from('properties')
          .select('*')
          .eq('id', propertyId)
          .single()
        if (error) throw error
        if (!data) throw new Error('Property not found')

        setForm({
          developer_id: data.developer_id || '',
          title: data.title || '',
          slug: data.slug || '',
          description: data.description || '',
          price_zar: data.price_zar ?? '',
          location_city: data.location_city || '',
          location_suburb: data.location_suburb || '',
          latitude: data.latitude ?? '',
          longitude: data.longitude ?? '',
          bedrooms: data.bedrooms ?? '',
          bathrooms: data.bathrooms ?? '',
          parking: data.parking ?? '',
          floor_area_sqm: data.floor_area_sqm ?? '',
          status: data.status || 'draft',
          property_type: data.property_type || 'house',
          listing_category: data.listing_category || 'sale',
          booking_platform: data.booking_platform || '',
          external_booking_url: data.external_booking_url || '',
          guest_capacity: data.guest_capacity ?? '',
          nightly_rate: data.nightly_rate ?? '',
          amenities: (data.amenities || []).join(', '),
        })
        setSlugTouched(true)
        setPhotos((data.photo_urls || []).map(url => ({ url })))
        setVideos(data.video_urls || [])
      } catch (e) {
        console.error(e)
        toast.error('Failed to load property')
        navigate('/admin/properties')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [propertyId, isEditing, navigate])

  const updateField = (field, value) => {
    setForm(prev => {
      const next = { ...prev, [field]: value }
      // Auto-fill slug from title until user manually edits the slug
      if (field === 'title' && !slugTouched) {
        next.slug = slugify(value)
      }
      return next
    })
    if (errors[field]) setErrors(prev => ({ ...prev, [field]: null }))
  }

  // Photo handlers
  const onSelectFiles = (e) => {
    const files = Array.from(e.target.files || [])
    const valid = []
    for (const f of files) {
      if (!ACCEPTED_IMAGE_TYPES.includes(f.type)) {
        toast.error(`${f.name} must be JPG, PNG or WebP`)
        continue
      }
      if (f.size > MAX_PHOTO_SIZE) {
        toast.error(`${f.name} exceeds 25MB`)
        continue
      }
      valid.push({
        url: URL.createObjectURL(f),
        isNew: true,
        file: f,
      })
    }
    setPhotos(prev => [...prev, ...valid])
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const removePhoto = (index) => {
    setPhotos(prev => {
      const item = prev[index]
      if (item?.isNew) {
        try { URL.revokeObjectURL(item.url) } catch (_) {}
      } else if (item?.url) {
        setRemovedPaths(rp => [...rp, item.url])
      }
      return prev.filter((_, i) => i !== index)
    })
  }

  const movePhoto = (from, to) => {
    if (to < 0 || to >= photos.length) return
    setPhotos(prev => {
      const next = [...prev]
      const [item] = next.splice(from, 1)
      next.splice(to, 0, item)
      return next
    })
  }

  // Video handlers
  const addVideoUrl = async () => {
    const typed = videoUrlInput.trim()
    if (!typed) return
    if (!isValidVideoUrl(typed)) {
      setVideoUrlError('Must be a YouTube, TikTok or Instagram link')
      return
    }
    // A TikTok share link (vt.tiktok.com/...) is stored as the full video
    // link, which the player needs. If it cannot be followed right now, keep
    // the share link: the player tries again when the video is shown.
    const url = isTikTokShortLink(typed) ? (await resolveVideoUrl(typed)) || typed : typed
    if (videos.includes(url) || videos.includes(typed)) {
      setVideoUrlError('That video is already added')
      return
    }
    setVideos(prev => [...prev, url])
    setVideoUrlInput('')
    setVideoUrlError(null)
  }

  const removeVideo = (index) => {
    setVideos(prev => prev.filter((_, i) => i !== index))
  }

  const validate = () => {
    const e = {}
    if (!form.developer_id) e.developer_id = 'Choose which developer this listing belongs to'
    if (!form.title.trim()) e.title = 'Title is required'
    if (!form.slug.trim()) e.slug = 'Slug is required'
    else if (!/^[a-z0-9-]+$/.test(form.slug)) e.slug = 'Use lowercase letters, numbers and hyphens only'
    if (form.price_zar !== '' && Number(form.price_zar) < 0) e.price_zar = 'Must be positive'
    if (form.listing_category === 'short_term_rental' && !form.external_booking_url.trim()) {
      e.external_booking_url = 'Required for short-term rentals'
    }
    setErrors(e)
    announceInvalidFields(e)
    return Object.keys(e).length === 0
  }

  const handleSave = async () => {
    if (!user?.id) { toast.error('Please log in'); return }
    if (!validate()) return

    setSaving(true)
    try {
      const payload = {
        developer_id: form.developer_id,
        title: form.title.trim(),
        slug: form.slug.trim(),
        description: form.description || null,
        price_zar: numericOrNull(form.price_zar),
        location_city: form.location_city || null,
        location_suburb: form.location_suburb || null,
        latitude: numericOrNull(form.latitude),
        longitude: numericOrNull(form.longitude),
        bedrooms: numericOrNull(form.bedrooms),
        bathrooms: numericOrNull(form.bathrooms),
        parking: numericOrNull(form.parking),
        floor_area_sqm: numericOrNull(form.floor_area_sqm),
        status: form.status,
        property_type: form.property_type,
        listing_category: form.listing_category,
        booking_platform: form.listing_category === 'short_term_rental' ? (form.booking_platform || null) : null,
        external_booking_url: form.listing_category === 'short_term_rental' ? (form.external_booking_url.trim() || null) : null,
        guest_capacity: form.listing_category === 'short_term_rental' ? numericOrNull(form.guest_capacity) : null,
        nightly_rate: form.listing_category === 'short_term_rental' ? numericOrNull(form.nightly_rate) : null,
        amenities: form.listing_category === 'short_term_rental'
          ? form.amenities.split(',').map(a => a.trim()).filter(Boolean)
          : [],
        video_urls: videos,
      }

      // Step 1: insert/update the row to get an id
      let savedId = propertyId || createdId
      if (savedId) {
        const { error } = await supabase
          .from('properties')
          .update(payload)
          .eq('id', savedId)
        if (error) throw error
      } else {
        // Start with empty photo_urls; we'll set them after upload
        const { data, error } = await supabase
          .from('properties')
          .insert([{ ...payload, photo_urls: [] }])
          .select()
          .single()
        if (error) throw error
        savedId = data.id
        setCreatedId(data.id)
      }

      // Step 2: upload any new photos. Each photo succeeds or fails on its
      // own; uploaded ones stop being pending so a retry skips them.
      // Uploaded under the ADMIN's own id, not the developer's: the storage
      // policy only lets a user write into a folder named after their own
      // auth.uid().
      const { photos: nextPhotos, failed } = await uploadPendingPhotos({
        ownerId: user.id, propertyId: savedId, photos,
      })
      setPhotos(nextPhotos)

      // Step 3-4: persist the uploaded photo URLs in the user's order
      const { error: photoErr } = await supabase
        .from('properties')
        .update({ photo_urls: storedPhotoUrls(nextPhotos) })
        .eq('id', savedId)
      if (photoErr) throw photoErr

      // Step 5: best-effort delete removed photos from storage
      if (removedPaths.length > 0) {
        await Promise.all(removedPaths.map(async (url) => {
          try { await deletePropertyPhoto(url) } catch (e) { console.warn('Delete photo failed', e) }
        }))
        setRemovedPaths([])
      }

      if (failed.length > 0) {
        // Stay on the page with the failed photos still pending.
        toast.error(describeFailedUploads(failed), { duration: 8000 })
        return
      }

      toast.success(isEditing ? 'Property updated' : 'Property created')
      navigate('/admin/properties')
    } catch (e) {
      console.error(e)
      const msg = e?.message || 'Failed to save property'
      if (msg.toLowerCase().includes('duplicate') && msg.toLowerCase().includes('slug')) {
        setErrors(prev => ({ ...prev, slug: 'Slug already in use — try another' }))
        toast.error('Slug already in use')
      } else {
        toast.error(msg)
      }
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!isEditing) return
    if (!window.confirm('Delete this property? Linked campaigns will be unlinked.')) return
    setSaving(true)
    try {
      // Best-effort delete photos from storage
      await Promise.all((photos || []).map(async (p) => {
        if (p.isNew) return
        try { await deletePropertyPhoto(p.url) } catch (e) { console.warn(e) }
      }))
      const { error } = await supabase.from('properties').delete().eq('id', propertyId)
      if (error) throw error
      toast.success('Property deleted')
      navigate('/admin/properties')
    } catch (e) {
      console.error(e)
      toast.error('Failed to delete property')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="flex items-center justify-center min-h-[400px]"><LoadingSpinner size="lg" text="Loading property..." /></div>

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Link to="/admin/properties" className="p-2 rounded-lg hover:bg-gray-100 text-gray-500 flex-shrink-0">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900 truncate">
              {isEditing ? 'Edit Property' : 'New Property'}
            </h1>
            <p className="text-gray-500 text-sm truncate">
              {isEditing ? 'Update the listing details and photos.' : 'Create a listing on behalf of a developer.'}
            </p>
          </div>
        </div>
      </div>

      {/* Form card */}
      <div className="bg-white border border-gray-100 rounded-2xl p-5 sm:p-6 space-y-6">
        {/* Owner */}
        <section className="space-y-4">
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Owner</h2>
          <Select
            label="Developer *"
            value={form.developer_id}
            onChange={(e) => updateField('developer_id', e.target.value)}
            error={errors.developer_id}
          >
            <option value="">Select a developer...</option>
            {developers.map(d => (
              <option key={d.id} value={d.id}>{d.company_name || d.full_name || d.id}</option>
            ))}
          </Select>
        </section>

        {/* Basic */}
        <section className="space-y-4">
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Basic Info</h2>
          <Input label="Title *" value={form.title} onChange={(e) => updateField('title', e.target.value)}
            placeholder="e.g., The Gardens Estate" error={errors.title} />
          <div className="grid md:grid-cols-2 gap-4">
            <Input
              label="Slug *"
              value={form.slug}
              onChange={(e) => { setSlugTouched(true); updateField('slug', e.target.value) }}
              placeholder="the-gardens-estate"
              helperText="Used in URLs. Lowercase letters, numbers and hyphens only."
              error={errors.slug}
            />
            <Select label="Status" value={form.status} onChange={(e) => updateField('status', e.target.value)}>
              {STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </Select>
          </div>
          <Select label="Listing type" value={form.property_type} onChange={(e) => updateField('property_type', e.target.value)}>
            {PROPERTY_TYPE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
          <Select label="Category *" value={form.listing_category} onChange={(e) => updateField('listing_category', e.target.value)}>
            {LISTING_CATEGORY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
          <Textarea label="Description" value={form.description} onChange={(e) => updateField('description', e.target.value)}
            placeholder="Describe the property, finishes, lifestyle, amenities..." rows={5} />
        </section>

        {/* Pricing */}
        <section className="space-y-4">
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Pricing</h2>
          {form.listing_category === 'short_term_rental' ? (
            <Input label="Nightly rate (ZAR)" type="number" min="0" value={form.nightly_rate}
              onChange={(e) => updateField('nightly_rate', e.target.value)} placeholder="e.g., 1800" />
          ) : (
            <Input label="Asking price (ZAR)" type="number" min="0" value={form.price_zar}
              onChange={(e) => updateField('price_zar', e.target.value)} placeholder="e.g., 4500000"
              error={errors.price_zar} />
          )}
        </section>

        {/* Accommodation details */}
        {form.listing_category === 'short_term_rental' && (
          <section className="space-y-4">
            <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Booking Details</h2>
            <div className="grid md:grid-cols-2 gap-4">
              <Select label="Booking platform" value={form.booking_platform}
                onChange={(e) => updateField('booking_platform', e.target.value)}>
                {BOOKING_PLATFORM_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
              <Input label="Guest capacity" type="number" min="0" value={form.guest_capacity}
                onChange={(e) => updateField('guest_capacity', e.target.value)} placeholder="e.g., 6" />
            </div>
            <Input
              label="Listing URL (Airbnb, Booking.com, etc.) *"
              value={form.external_booking_url}
              onChange={(e) => updateField('external_booking_url', e.target.value)}
              placeholder="https://www.airbnb.com/rooms/..."
              helperText="Visitors who click through a creator's tracking link land here."
              error={errors.external_booking_url}
            />
            <Input
              label="Amenities"
              value={form.amenities}
              onChange={(e) => updateField('amenities', e.target.value)}
              placeholder="Pool, Wifi, Braai area, Air conditioning"
              helperText="Comma-separated list."
            />
          </section>
        )}

        {/* Location */}
        <section className="space-y-4">
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Location</h2>
          <div className="grid md:grid-cols-2 gap-4">
            <Input label="City" value={form.location_city} onChange={(e) => updateField('location_city', e.target.value)} placeholder="e.g., Cape Town" />
            <Input label="Suburb" value={form.location_suburb} onChange={(e) => updateField('location_suburb', e.target.value)} placeholder="e.g., Sea Point" />
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            <Input label="Latitude" type="number" step="0.0000001" value={form.latitude}
              onChange={(e) => updateField('latitude', e.target.value)} placeholder="-33.9249" />
            <Input label="Longitude" type="number" step="0.0000001" value={form.longitude}
              onChange={(e) => updateField('longitude', e.target.value)} placeholder="18.4241" />
          </div>
        </section>

        {/* Specs */}
        <section className="space-y-4">
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Specifications</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Input label="Bedrooms" type="number" min="0" value={form.bedrooms}
              onChange={(e) => updateField('bedrooms', e.target.value)} placeholder="3" />
            <Input label="Bathrooms" type="number" min="0" value={form.bathrooms}
              onChange={(e) => updateField('bathrooms', e.target.value)} placeholder="2" />
            <Input label="Parking" type="number" min="0" value={form.parking}
              onChange={(e) => updateField('parking', e.target.value)} placeholder="2" />
            <Input label="Floor area (m²)" type="number" min="0" step="0.01" value={form.floor_area_sqm}
              onChange={(e) => updateField('floor_area_sqm', e.target.value)} placeholder="120" />
          </div>
        </section>

        {/* Photos */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Photos</h2>
            <span className="text-xs text-gray-500">First photo becomes the cover. Reorder with the arrows.</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {photos.map((p, i) => (
              <div key={`${p.url}-${i}`} className={cn(
                'relative aspect-square rounded-xl overflow-hidden border group',
                p.isNew ? 'border-primary border-dashed' : 'border-gray-200'
              )}>
                <img src={p.url} alt="" className="w-full h-full object-cover" />
                {i === 0 && (
                  <span className="absolute top-2 left-2 px-2 py-0.5 text-[10px] font-semibold bg-primary text-white rounded">
                    COVER
                  </span>
                )}
                {p.isNew && (
                  <span className="absolute bottom-2 left-2 px-2 py-0.5 text-[10px] font-semibold bg-amber-500 text-white rounded">
                    PENDING
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => removePhoto(i)}
                  className="absolute top-2 right-2 p-1.5 bg-red-500 text-white rounded-lg opacity-0 group-hover:opacity-100 transition-opacity"
                  title="Remove"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <div className="absolute bottom-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button type="button" onClick={() => movePhoto(i, i - 1)} disabled={i === 0}
                    className="p-1.5 bg-white border border-gray-200 rounded-lg disabled:opacity-40 hover:bg-gray-50" title="Move left">
                    <ChevronUp className="w-3.5 h-3.5 -rotate-90" />
                  </button>
                  <button type="button" onClick={() => movePhoto(i, i + 1)} disabled={i === photos.length - 1}
                    className="p-1.5 bg-white border border-gray-200 rounded-lg disabled:opacity-40 hover:bg-gray-50" title="Move right">
                    <ChevronDown className="w-3.5 h-3.5 -rotate-90" />
                  </button>
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="aspect-square rounded-xl border-2 border-dashed border-gray-300 hover:border-primary hover:bg-primary/5 transition-colors flex flex-col items-center justify-center gap-2 text-gray-500"
            >
              <Upload className="w-8 h-8" />
              <span className="text-sm">Add Photos</span>
              <span className="text-[11px] text-gray-400">JPG, PNG, WebP · 25MB</span>
            </button>
          </div>
          <input ref={fileInputRef} type="file" accept="image/*" multiple className="hidden" onChange={onSelectFiles} />
        </section>

        {/* Videos */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Videos (optional)</h2>
            <span className="text-xs text-gray-500">YouTube, TikTok or Instagram links</span>
          </div>
          <div className="flex gap-2 items-start">
            <div className="flex-1">
              <Input
                value={videoUrlInput}
                onChange={(e) => { setVideoUrlInput(e.target.value); if (videoUrlError) setVideoUrlError(null) }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addVideoUrl() } }}
                placeholder="https://www.youtube.com/watch?v=..."
                error={videoUrlError}
              />
            </div>
            <Button type="button" variant="secondary" onClick={addVideoUrl}>
              <Plus className="w-4 h-4 mr-1" />Add
            </Button>
          </div>
          {videos.length > 0 && (
            <div className="grid sm:grid-cols-2 gap-4">
              {videos.map((url, i) => (
                <div key={`${url}-${i}`} className="relative group">
                  <VideoEmbed url={url} />
                  <button
                    type="button"
                    onClick={() => removeVideo(i)}
                    className="absolute top-2 right-2 p-1.5 bg-red-500 text-white rounded-lg opacity-0 group-hover:opacity-100 transition-opacity"
                    title="Remove"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
          {videos.length === 0 && (
            <div className="flex items-center gap-2 text-sm text-gray-400 py-3">
              <Video className="w-4 h-4" />
              No videos added yet.
            </div>
          )}
        </section>
      </div>

      {/* Footer actions */}
      <div className="flex items-center justify-between gap-3">
        <div>
          {isEditing && (
            <Button variant="danger" onClick={handleDelete} disabled={saving}>
              <Trash2 className="w-4 h-4 mr-2" />Delete
            </Button>
          )}
        </div>
        <div className="flex items-center gap-3">
          <Link to="/admin/properties">
            <Button variant="secondary" disabled={saving}>Cancel</Button>
          </Link>
          <Button variant="primary" onClick={handleSave} isLoading={saving}>
            <Save className="w-4 h-4 mr-2" />{isEditing ? 'Save Changes' : 'Create Property'}
          </Button>
        </div>
      </div>
    </div>
  )
}

export default AdminPropertyEditor
