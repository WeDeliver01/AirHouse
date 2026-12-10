import { useState, useEffect, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { EmptyState, ErrorState, SmartImage } from '../../components/ui'
import { cn, formatCurrency } from '../../lib/utils'
import { Home as HomeIcon } from 'lucide-react'

const CATEGORIES = [
  { value: 'all', label: 'All stays & homes' },
  { value: 'getaway_stay', label: 'Getaway Stays' },
  { value: 'apartment', label: 'Apartments' },
  { value: 'house', label: 'Houses' },
]

const Properties = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [properties, setProperties] = useState([])
  const initialCategory = CATEGORIES.some((c) => c.value === searchParams.get('type'))
    ? searchParams.get('type')
    : 'all'
  const [category, setCategory] = useState(initialCategory)
  const [search, setSearch] = useState('')
  const [city, setCity] = useState('')

  // Arriving from a specific listing's "browse other X" button carries the
  // filter in the URL (?type=getaway_stay) so a shared/bookmarked link keeps
  // working even if this component hasn't mounted its own state yet.
  const selectCategory = (value) => {
    setCategory(value)
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      if (value === 'all') next.delete('type')
      else next.set('type', value)
      return next
    })
  }

  useEffect(() => { load() }, [])

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const { data, error } = await supabase
        .from('properties')
        .select('id, slug, title, price_zar, location_city, location_suburb, bedrooms, bathrooms, property_type, listing_category, nightly_rate, guest_capacity, photo_urls, created_at')
        .eq('status', 'active')
        .order('created_at', { ascending: false })
      if (error) throw error
      setProperties(data || [])
    } catch (e) {
      console.error(e)
      setError('Failed to load properties')
    } finally {
      setLoading(false)
    }
  }

  const cities = useMemo(
    () => [...new Set(properties.map((p) => p.location_city).filter(Boolean))].sort(),
    [properties],
  )

  const filtered = properties.filter((p) => {
    if (category !== 'all' && p.property_type !== category) return false
    if (city && p.location_city !== city) return false
    if (search && !p.title?.toLowerCase().includes(search.toLowerCase())) return false
    return true
  })

  const countsByCategory = useMemo(() => {
    const counts = { all: properties.length }
    for (const c of CATEGORIES) {
      if (c.value === 'all') continue
      counts[c.value] = properties.filter((p) => p.property_type === c.value).length
    }
    return counts
  }, [properties])

  return (
    <div className="bg-white min-h-[calc(100vh-4rem)]">
      {/* Header + search */}
      <section className="section pt-10 sm:pt-16 pb-6">
        <p className="eyebrow">Properties</p>
        <h1 className="mt-3 text-[40px] sm:text-display-md text-on-surface max-w-3xl">
          Discover your next stay.
          <span className="text-on-surface-variant"> Or your next home.</span>
        </h1>
        <p className="mt-4 text-[17px] leading-relaxed text-on-surface-variant max-w-2xl">
          Getaway stays, apartments and houses listed by hosts and developers on AirHouse.
        </p>

        <div className="mt-8 flex flex-col sm:flex-row gap-3">
          <label className="relative flex-1">
            <span className="sr-only">Search by title</span>
            <span className="material-symbols-outlined absolute left-5 top-1/2 -translate-y-1/2 text-on-surface-variant text-[22px] pointer-events-none">
              search
            </span>
            <input
              type="text"
              placeholder="Search places…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-14 pl-14 pr-5 bg-surface-container-low border border-transparent rounded-full text-on-surface placeholder:text-on-surface-variant focus:bg-white focus:border-secondary outline-none transition-all"
            />
          </label>
          {cities.length > 0 && (
            <label className="relative sm:w-60">
              <span className="sr-only">City</span>
              <span className="material-symbols-outlined absolute left-5 top-1/2 -translate-y-1/2 text-on-surface-variant text-[20px] pointer-events-none">
                location_on
              </span>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full h-14 pl-12 pr-5 bg-surface-container-low border border-transparent rounded-full text-on-surface focus:bg-white focus:border-secondary outline-none cursor-pointer transition-all"
              >
                <option value="">All cities</option>
                {cities.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
          )}
        </div>

        {/* Category chips */}
        <div className="mt-5 -mx-5 px-5 sm:mx-0 sm:px-0 flex gap-2 overflow-x-auto scrollbar-hide">
          {CATEGORIES.map((c) => {
            const active = category === c.value
            return (
              <button
                key={c.value}
                type="button"
                onClick={() => selectCategory(c.value)}
                aria-pressed={active}
                className={cn(
                  'flex-shrink-0 inline-flex items-center gap-1.5 h-10 px-4 rounded-full text-[14px] font-medium transition-colors',
                  active
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-container-low text-on-surface hover:bg-surface-container'
                )}
              >
                {c.label}
                {countsByCategory[c.value] != null && (
                  <span className={cn('tabular', active ? 'text-white/60' : 'text-on-surface-variant')}>
                    {countsByCategory[c.value]}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </section>

      {/* Results */}
      <section className="section pb-24">
        {error ? (
          <ErrorState title="Couldn't load properties" message={error} onRetry={load} />
        ) : loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-8 pt-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i}>
                <div className="aspect-[4/3] rounded-[24px] bg-surface-container animate-pulse-soft" />
                <div className="mt-4 h-4 w-2/3 rounded-full bg-surface-container animate-pulse-soft" />
                <div className="mt-2 h-3 w-1/3 rounded-full bg-surface-container animate-pulse-soft" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={HomeIcon}
            title={properties.length === 0 ? 'No properties listed yet' : 'No properties match those filters'}
            description={properties.length === 0
              ? "Developers haven't listed any active properties yet. Check back soon."
              : 'Try a different category, city, or search term.'}
          />
        ) : (
          <>
            <p className="pt-4 pb-5 text-[13px] text-on-surface-variant">
              {filtered.length} {filtered.length === 1 ? 'listing' : 'listings'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-9">
              {filtered.map((p) => <PropertyCard key={p.id} property={p} />)}
            </div>
          </>
        )}
      </section>
    </div>
  )
}

const CATEGORY_LABEL = {
  getaway_stay: 'Getaway Stay',
  apartment: 'Apartment',
  house: 'House',
}

const PropertyCard = ({ property: p }) => {
  const isStay = p.listing_category === 'short_term_rental'
  const price = isStay
    ? (p.nightly_rate ? <>{formatCurrency(p.nightly_rate)}<span className="text-white/70 font-normal">/night</span></> : null)
    : (p.price_zar ? formatCurrency(p.price_zar) : null)
  const facts = [
    isStay && p.guest_capacity != null && `${p.guest_capacity} guests`,
    p.bedrooms != null && `${p.bedrooms} bed`,
    p.bathrooms != null && `${p.bathrooms} bath`,
  ].filter(Boolean)

  return (
    <Link to={p.slug ? `/${p.slug}` : '#'} className="group block rounded-[24px]">
      <div className="relative aspect-[4/3] rounded-[24px] overflow-hidden bg-surface-container">
        {p.photo_urls?.[0] ? (
          <SmartImage
            src={p.photo_urls[0]}
            alt={p.title}
            width={600}
            className="w-full h-full object-cover transition-transform duration-700 ease-spring group-hover:scale-[1.04]"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-outline">
            <span className="material-symbols-outlined text-[44px]">home_work</span>
          </div>
        )}
        <span className="absolute top-3 left-3 inline-flex items-center h-7 px-2.5 rounded-full bg-white/90 backdrop-blur text-on-surface text-[12px] font-medium shadow-sm">
          {CATEGORY_LABEL[p.property_type] || 'House'}
        </span>
        {price && (
          <span className="absolute top-3 right-3 inline-flex items-center h-7 px-2.5 rounded-full glass-dark text-white text-[12px] font-semibold tabular">
            {price}
          </span>
        )}
        {isStay && (
          <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 h-6 px-2 rounded-full bg-secondary text-white text-[11px] font-semibold">
            <span className="material-symbols-outlined icon-fill text-[13px]">bed</span>
            Bookable stay
          </span>
        )}
      </div>
      <div className="pt-4 px-1">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-[17px] font-semibold tracking-[-0.02em] text-on-surface truncate">{p.title}</h3>
          {!price && <span className="text-[13px] text-on-surface-variant whitespace-nowrap pt-0.5">Rate on request</span>}
        </div>
        <p className="mt-0.5 text-[14px] text-on-surface-variant flex items-center gap-1 truncate">
          <span className="material-symbols-outlined text-[16px]">location_on</span>
          {[p.location_suburb, p.location_city].filter(Boolean).join(', ') || 'Location pending'}
        </p>
        {facts.length > 0 && (
          <p className="mt-1.5 text-[13px] text-on-surface-variant">{facts.join(' · ')}</p>
        )}
      </div>
    </Link>
  )
}

export default Properties
