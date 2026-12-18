import { Link } from 'react-router-dom'
import { cn } from '../../lib/utils'
import { LogoMark } from '../../components/brand/Logo'
import useFeeSettings from '../../hooks/useFeeSettings'

/*
 * Marketing home page.
 *
 * Listings, figures and names shown inside the device and card mock-ups are
 * illustrative UI only: they demonstrate what a host's page looks like and
 * are not presented as platform statistics.
 */

const SAMPLE_LISTINGS = [
  { title: 'Clifton Beach House', place: 'Cape Town', price: 'R4,800', unit: 'night', img: 'bg-hero-property', rating: '4.9' },
  { title: 'Sandton Sky Loft', place: 'Johannesburg', price: 'R2,150', unit: 'night', img: 'bg-how-it-works', rating: '4.8' },
  { title: 'Umhlanga Villas', place: 'Durban', price: 'R3,900', unit: 'night', img: 'bg-campaigns-hero', rating: '4.9' },
  { title: 'Waterfront Suite', place: 'Cape Town', price: 'R1,950', unit: 'night', img: 'bg-interior', rating: '4.7' },
]

const CATEGORIES = [
  { label: 'Getaway stays', icon: 'beach_access', to: '/properties?type=getaway_stay' },
  { label: 'Apartments', icon: 'apartment', to: '/properties?type=apartment' },
  { label: 'Houses', icon: 'cottage', to: '/properties?type=house' },
  { label: 'All listings', icon: 'travel_explore', to: '/properties' },
]

const Icon = ({ name, className, fill = false }) => (
  <span className={cn('material-symbols-outlined', fill && 'icon-fill', className)} aria-hidden="true">
    {name}
  </span>
)

const Home = () => {
  const { allowCreatorSignups } = useFeeSettings()
  return (
    <div className="bg-white">
      {/* ─── HERO ─────────────────────────────────────────────── */}
      <section className="relative pt-12 sm:pt-20 overflow-hidden">
        <div className="section text-center">
          <Link
            to="/properties"
            className="animate-rise-in inline-flex items-center gap-2 h-8 pl-1.5 pr-3 rounded-full bg-surface-container-low hover:bg-surface-container text-[13px] font-medium text-on-surface transition-colors"
          >
            <span className="inline-flex items-center h-5 px-2 rounded-full bg-primary text-white text-[11px] font-semibold">New</span>
            Browse stays and homes<span className="hidden sm:inline">&nbsp;listed on AirHouse</span>
            <Icon name="chevron_right" className="text-[16px] text-on-surface-variant" />
          </Link>

          <h1 className="animate-rise-in delay-100 mt-7 mx-auto max-w-4xl text-[44px] leading-[1.02] tracking-[-0.045em] sm:text-display-lg lg:text-display-xl font-bold text-on-surface">
            Turn attention into
            <br className="hidden sm:block" />
            <span className="text-on-surface-variant"> real property leads.</span>
          </h1>

          <p className="animate-rise-in delay-200 mt-6 mx-auto max-w-2xl text-[17px] sm:text-[20px] leading-relaxed tracking-[-0.015em] text-on-surface-variant">
            List getaway stays, apartments, houses and developments. Every
            listing gets a beautiful page to share, then grows its reach
            through social media or a creator-led campaign.
          </p>

          <div className="animate-rise-in delay-300 mt-9 flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-5">
            <Link
              to="/register?role=developer"
              className="inline-flex items-center justify-center gap-1.5 h-12 px-7 rounded-full bg-primary text-white text-[16px] font-medium tracking-[-0.01em] hover:bg-black active:scale-[0.98] transition-all w-full sm:w-auto"
            >
              List your property
            </Link>
            <Link
              to="/properties"
              className="inline-flex items-center gap-1 h-12 px-2 text-[16px] font-medium text-secondary hover:underline"
            >
              Explore listings
              <Icon name="chevron_right" className="text-[20px]" />
            </Link>
          </div>
        </div>

        {/* Showcase: photo stage with floating product UI */}
        <div className="section mt-14 sm:mt-20">
          <div className="relative animate-rise-in delay-300">
            <div className="relative h-[440px] sm:h-[560px] lg:h-[620px] rounded-[28px] sm:rounded-[40px] overflow-hidden bg-surface-container">
              <div className="absolute inset-0 bg-cover bg-center bg-hero-property scale-[1.02]" aria-hidden />

              {/* Listing card, glass */}
              <div className="absolute left-4 bottom-4 sm:left-8 sm:bottom-8 w-[min(340px,calc(100%-2rem))] glass rounded-3xl p-4 shadow-xl border border-white/50 text-left">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 h-6 px-2 rounded-full bg-white text-[12px] font-semibold text-on-surface">
                    <Icon name="star" fill className="text-[14px] text-[#f5a524]" /> 4.9
                  </span>
                  <span className="inline-flex items-center gap-1 h-6 px-2 rounded-full bg-secondary text-white text-[11px] font-semibold">
                    <Icon name="verified" fill className="text-[14px]" /> Verified
                  </span>
                </div>
                <p className="mt-3 text-[19px] font-semibold tracking-[-0.02em] text-on-surface">Clifton Beach House</p>
                <p className="mt-0.5 flex items-center gap-1 text-[13px] text-on-surface-variant">
                  <Icon name="location_on" className="text-[15px]" /> Cape Town, Western Cape
                </p>
                <div className="mt-4 flex items-center justify-between">
                  <p className="text-[15px] text-on-surface">
                    <span className="font-semibold">R4,800</span>
                    <span className="text-on-surface-variant"> / night</span>
                  </p>
                  <span className="inline-flex items-center h-9 px-4 rounded-full bg-primary text-white text-[13px] font-medium">
                    Enquire
                  </span>
                </div>
              </div>

              {/* Lead notification */}
              <div className="hidden sm:flex absolute top-8 left-8 items-center gap-3 glass rounded-2xl pl-3 pr-4 py-3 shadow-lg border border-white/50">
                <span className="w-9 h-9 rounded-full bg-[#34c759] text-white inline-flex items-center justify-center">
                  <Icon name="person_add" fill className="text-[18px]" />
                </span>
                <div className="text-left leading-tight">
                  <p className="text-[13px] font-semibold text-on-surface">New enquiry</p>
                  <p className="text-[12px] text-on-surface-variant">From your Instagram link · just now</p>
                </div>
              </div>
            </div>

            {/* Phone, overlapping the stage on large screens */}
            <div className="hidden lg:block absolute right-10 -bottom-16 xl:right-16">
              <PhoneMock />
            </div>
          </div>
        </div>

        {/* Category chips */}
        <div className="section mt-10 lg:mt-24">
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {CATEGORIES.map((c) => (
              <Link
                key={c.label}
                to={c.to}
                className="inline-flex items-center gap-2 h-11 px-5 rounded-full bg-surface-container-low hover:bg-surface-container text-[14px] font-medium text-on-surface transition-colors"
              >
                <Icon name={c.icon} className="text-[20px] text-on-surface-variant" />
                {c.label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ─── BENTO: WHAT YOU GET ─────────────────────────────── */}
      <section className="mt-24 sm:mt-32 bg-surface-container-low py-20 sm:py-28">
        <div className="section">
          <div className="max-w-3xl">
            <p className="eyebrow">Built for hosts and developers</p>
            <h2 className="mt-3 text-display-sm sm:text-display-md text-on-surface">
              Everything a listing needs to get booked.
              <span className="text-on-surface-variant"> Nothing it doesn&apos;t.</span>
            </h2>
          </div>

          <div className="mt-12 sm:mt-16 grid grid-cols-1 md:grid-cols-6 gap-4 sm:gap-5">
            {/* Shareable page */}
            <BentoTile className="md:col-span-4 md:row-span-2 min-h-[420px]">
              <TileHeading
                icon="link"
                title="A page worth sharing"
                body="Every listing goes live with its own fast, mobile-first page. Drop the link in a bio, a story or a WhatsApp group and let it do the selling."
              />
              <div className="relative mt-8 flex-1 min-h-[220px]">
                <div className="absolute inset-x-0 bottom-0 sm:left-6 sm:right-6 top-0 rounded-t-[22px] bg-white shadow-lg border border-black/[0.05] overflow-hidden">
                  <div className="flex items-center gap-2 px-4 h-10 border-b border-outline-variant bg-surface-container-low/60">
                    <span className="flex gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#ff5f57]" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[#febc2e]" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[#28c840]" />
                    </span>
                    <span className="mx-auto flex items-center gap-1 h-6 px-3 rounded-md bg-white text-[11px] text-on-surface-variant border border-black/[0.04]">
                      <Icon name="lock" className="text-[12px]" /> airhouse.co.za/clifton-beach-house
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-4 p-4">
                    <div className="col-span-3 h-44 rounded-2xl bg-cover bg-center bg-hero-property" />
                    <div className="col-span-2 flex flex-col">
                      <p className="text-[15px] font-semibold tracking-[-0.015em] text-on-surface">Clifton Beach House</p>
                      <p className="text-[12px] text-on-surface-variant">4 guests · 2 bedrooms · 2 baths</p>
                      <div className="mt-3 space-y-1.5">
                        <div className="h-2 rounded-full bg-surface-container w-full" />
                        <div className="h-2 rounded-full bg-surface-container w-5/6" />
                        <div className="h-2 rounded-full bg-surface-container w-2/3" />
                      </div>
                      <span className="mt-auto inline-flex items-center justify-center h-9 rounded-full bg-primary text-white text-[12px] font-medium">
                        Book this stay
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </BentoTile>

            {/* Real leads (ink) */}
            <div className="md:col-span-2 rounded-[28px] bg-primary text-white p-7 sm:p-8 flex flex-col justify-between min-h-[200px]">
              <Icon name="trending_up" className="text-[28px] text-white/70" />
              <div>
                <p className="text-[34px] leading-[1.05] font-bold tracking-[-0.035em]">Real leads.<br /><span className="text-white/50">Not likes.</span></p>
                <p className="mt-3 text-[14px] leading-relaxed text-white/65">
                  Track genuine enquiries and cost per lead, not follower counts.
                </p>
              </div>
            </div>

            {/* Tracked links */}
            <BentoTile className="md:col-span-2 min-h-[200px]">
              <TileHeading icon="ads_click" title="Tracked links" body="Know which post, story or creator sent every enquiry." compact />
              <div className="mt-5 space-y-2">
                {[
                  { src: 'Instagram story', w: 'w-[86%]' },
                  { src: 'TikTok video', w: 'w-[64%]' },
                  { src: 'WhatsApp share', w: 'w-[38%]' },
                ].map((r) => (
                  <div key={r.src}>
                    <div className="flex justify-between text-[12px] text-on-surface-variant mb-1">
                      <span>{r.src}</span>
                    </div>
                    <div className="h-2 rounded-full bg-surface-container">
                      <div className={cn('h-2 rounded-full bg-secondary', r.w)} />
                    </div>
                  </div>
                ))}
              </div>
            </BentoTile>

            {/* Cost per lead */}
            <BentoTile className="md:col-span-3 min-h-[260px]">
              <TileHeading icon="payments" title="Cost per lead, in plain sight" body="See what each enquiry costs you across campaigns, and put budget where it works." compact />
              <div className="mt-6 flex items-end gap-2 h-24">
                {[38, 52, 44, 70, 58, 82, 66, 94].map((h, i) => (
                  <div
                    key={i}
                    className={cn('flex-1 rounded-t-lg', i === 7 ? 'bg-primary' : 'bg-surface-container-high')}
                    style={{ height: `${h}%` }}
                  />
                ))}
              </div>
            </BentoTile>

            {/* Creators */}
            <BentoTile className="md:col-span-3 min-h-[260px] overflow-hidden" padded={false}>
              <div className="p-7 sm:p-8">
                <TileHeading icon="video_camera_front" title="Campaigns with local creators" body="When you want extra reach, brief vetted creators who make content that moves people to enquire." compact />
              </div>
              <div className="mt-auto grid grid-cols-3 gap-2 px-7 sm:px-8 pb-7 sm:pb-8">
                {['bg-interior', 'bg-how-it-works', 'bg-cta-property'].map((img) => (
                  <div key={img} className={cn('relative aspect-[3/4] rounded-2xl bg-cover bg-center', img)}>
                    <span className="absolute left-2 bottom-2 w-7 h-7 rounded-full bg-white/90 inline-flex items-center justify-center">
                      <Icon name="play_arrow" fill className="text-[18px] text-on-surface" />
                    </span>
                  </div>
                ))}
              </div>
            </BentoTile>
          </div>
        </div>
      </section>

      {/* ─── HOW IT WORKS ────────────────────────────────────── */}
      <section className="py-20 sm:py-28">
        <div className="section">
          <div className="text-center max-w-2xl mx-auto">
            <p className="eyebrow">How it works</p>
            <h2 className="mt-3 text-display-sm sm:text-display-md text-on-surface">
              From listing to enquiry in three steps.
            </h2>
          </div>

          <div className="mt-14 grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            {[
              { n: '1', icon: 'add_home', title: 'Add your listing', body: 'Getaway, apartment, house or development. Photos, details and pricing in a few minutes.' },
              { n: '2', icon: 'rocket_launch', title: 'Go live instantly', body: 'Your shareable page is ready immediately. Promote it yourself or launch a campaign.' },
              { n: '3', icon: 'forum', title: 'Collect real leads', body: 'Enquiries arrive with their source attached, so you always know what is working.' },
            ].map((s) => (
              <div key={s.n} className="relative rounded-[28px] border border-outline-variant p-7 sm:p-8 bg-white">
                <div className="flex items-center justify-between">
                  <span className="w-12 h-12 rounded-2xl bg-surface-container-low inline-flex items-center justify-center">
                    <Icon name={s.icon} className="text-[24px] text-on-surface" />
                  </span>
                  <span className="text-[56px] leading-none font-bold tracking-[-0.05em] text-surface-container-high select-none">{s.n}</span>
                </div>
                <h3 className="mt-8 text-[21px] font-semibold tracking-[-0.02em] text-on-surface">{s.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-on-surface-variant">{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── FEATURED STRIP ──────────────────────────────────── */}
      <section className="pb-20 sm:pb-28">
        <div className="section">
          <div className="flex items-end justify-between gap-6 mb-8">
            <div>
              <p className="eyebrow">The look</p>
              <h2 className="mt-3 text-[30px] sm:text-[40px] leading-[1.08] font-bold tracking-[-0.035em] text-on-surface">
                Listings that look as good as the stay.
              </h2>
            </div>
            <Link to="/properties" className="hidden sm:inline-flex items-center gap-0.5 text-[15px] font-medium text-secondary hover:underline whitespace-nowrap">
              Browse properties <Icon name="chevron_right" className="text-[20px]" />
            </Link>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
            {SAMPLE_LISTINGS.map((l) => (
              <SampleCard key={l.title} listing={l} />
            ))}
          </div>
          <p className="mt-4 text-[12px] text-on-surface-variant">Example listings for illustration.</p>
        </div>
      </section>

      {/* ─── FOR CREATORS ───────────────────────────────────── */}
      {allowCreatorSignups && (
        <section className="pb-20 sm:pb-28">
          <div className="section">
            <div className="rounded-[28px] sm:rounded-[40px] bg-surface-container-low p-8 sm:p-14 grid md:grid-cols-2 gap-10 items-center">
              <div>
                <p className="text-[13px] font-semibold uppercase tracking-wider text-secondary">For content creators</p>
                <h2 className="mt-3 text-[32px] sm:text-[44px] leading-[1.05] tracking-[-0.035em] font-bold text-on-surface">
                  Get booked to showcase real properties.
                </h2>
                <p className="mt-4 text-[17px] leading-relaxed text-on-surface-variant">
                  Set your own rates, connect your Instagram, TikTok or YouTube so hosts see your verified
                  audience, and get paid straight to your AirHouse wallet.
                </p>
                <Link
                  to="/register?role=creator"
                  className="mt-7 inline-flex items-center justify-center gap-1.5 h-12 px-7 rounded-full bg-primary text-white text-[16px] font-medium tracking-[-0.01em] hover:bg-black active:scale-[0.98] transition-all"
                >
                  Join as a creator
                </Link>
              </div>
              <ul className="space-y-4">
                {[
                  { icon: 'verified', title: 'Verified stats', body: 'Link your accounts once. Your followers and engagement update automatically.' },
                  { icon: 'sell', title: 'Your rates', body: 'Publish a rate card per platform and deliverable. Hosts book from it.' },
                  { icon: 'account_balance_wallet', title: 'Paid on confirmation', body: 'Your earnings land in your wallet as soon as the booking is paid.' },
                ].map((item) => (
                  <li key={item.title} className="flex items-start gap-4 p-5 rounded-2xl bg-white">
                    <Icon name={item.icon} className="text-secondary text-[24px]" />
                    <div>
                      <p className="text-[16px] font-semibold text-on-surface">{item.title}</p>
                      <p className="text-[14px] text-on-surface-variant mt-0.5">{item.body}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* ─── CTA ─────────────────────────────────────────────── */}
      <section className="pb-24 sm:pb-32">
        <div className="section">
          <div className="relative overflow-hidden rounded-[32px] sm:rounded-[40px] bg-primary text-white">
            <div className="absolute inset-0 bg-cover bg-center bg-cta-property opacity-40" aria-hidden />
            <div className="absolute inset-0 bg-[#1d1d1f]/55" aria-hidden />
            <div className="relative px-6 py-16 sm:px-16 sm:py-24 text-center">
              <LogoMark size={56} tone="glass" className="mx-auto" />
              <h2 className="mt-8 text-[36px] sm:text-display-md text-white max-w-2xl mx-auto">
                Your next booking starts with a link.
              </h2>
              <p className="mt-4 text-[17px] text-white/70 max-w-xl mx-auto">
                Create a free account, add your first listing and share it today.
              </p>
              <div className="mt-9 flex flex-col sm:flex-row gap-3 justify-center">
                <Link
                  to="/register?role=developer"
                  className="inline-flex items-center justify-center h-12 px-7 rounded-full bg-white text-on-surface text-[16px] font-medium hover:bg-white/90 active:scale-[0.98] transition-all"
                >
                  Create account
                </Link>
                <Link
                  to="/properties"
                  className="inline-flex items-center justify-center h-12 px-7 rounded-full bg-white/10 text-white text-[16px] font-medium ring-1 ring-inset ring-white/25 hover:bg-white/15 transition-colors"
                >
                  Browse properties
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

/* ─── Pieces ─────────────────────────────────────────────── */

function BentoTile({ className, children, padded = true }) {
  return (
    <div className={cn('rounded-[28px] bg-white flex flex-col', padded && 'p-7 sm:p-8', className)}>
      {children}
    </div>
  )
}

function TileHeading({ icon, title, body, compact = false }) {
  return (
    <div>
      <Icon name={icon} className="text-[26px] text-on-surface" />
      <h3 className={cn('mt-4 font-semibold tracking-[-0.025em] text-on-surface', compact ? 'text-[21px]' : 'text-[26px] sm:text-[28px] leading-tight')}>
        {title}
      </h3>
      <p className={cn('mt-2 leading-relaxed text-on-surface-variant', compact ? 'text-[14px]' : 'text-[16px] max-w-md')}>
        {body}
      </p>
    </div>
  )
}

function SampleCard({ listing: l }) {
  return (
    <div className="group relative aspect-[4/5] rounded-[24px] overflow-hidden bg-surface-container">
      <div className={cn('absolute inset-0 bg-cover bg-center transition-transform duration-700 ease-spring group-hover:scale-[1.04]', l.img)} />
      <div className="absolute inset-0 bg-black/10" />
      <span className="absolute top-3 left-3 w-7 h-7 rounded-full bg-secondary text-white inline-flex items-center justify-center shadow">
        <Icon name="verified" fill className="text-[16px]" />
      </span>
      <span className="absolute top-3 right-3 inline-flex items-center h-7 px-2.5 rounded-full glass-dark text-white text-[12px] font-medium">
        {l.price}<span className="text-white/70">/{l.unit}</span>
      </span>
      <div className="absolute inset-x-2 bottom-2 sm:inset-x-2.5 sm:bottom-2.5 p-3 sm:p-3.5 rounded-[18px] glass-dark text-white">
        <span className="inline-flex items-center gap-1 h-5 px-1.5 rounded-md bg-white/90 text-on-surface text-[11px] font-semibold">
          <Icon name="star" fill className="text-[12px] text-[#f5a524]" />{l.rating}
        </span>
        <p className="mt-2 text-[15px] sm:text-[17px] font-semibold tracking-[-0.015em]">{l.title}</p>
        <p className="mt-0.5 flex items-center gap-1 text-[12px] text-white/75">
          <Icon name="location_on" className="text-[14px]" /> {l.place}
        </p>
      </div>
    </div>
  )
}

function PhoneMock() {
  return (
    <div className="w-[290px] h-[590px] rounded-[52px] bg-[#1d1d1f] p-[10px] shadow-2xl ring-1 ring-black/10">
      <div className="relative w-full h-full rounded-[43px] bg-white overflow-hidden">
        {/* Status bar */}
        <div className="flex items-center justify-between px-7 pt-3.5 text-[12px] font-semibold text-on-surface">
          <span>9:41</span>
          <span className="absolute left-1/2 -translate-x-1/2 top-2.5 w-[92px] h-[26px] rounded-full bg-black" />
          <span className="flex items-center gap-1">
            <Icon name="signal_cellular_alt" fill className="text-[14px]" />
            <Icon name="wifi" fill className="text-[14px]" />
            <Icon name="battery_full" fill className="text-[14px] rotate-90" />
          </span>
        </div>

        <div className="px-4 pt-5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1 h-6 pl-1.5 pr-2.5 rounded-full bg-primary text-white text-[10px] font-medium">
              <Icon name="location_on" className="text-[13px]" /> Cape Town
            </span>
            <span className="w-8 h-8 rounded-full bg-surface-container-low inline-flex items-center justify-center">
              <Icon name="notifications" className="text-[17px] text-on-surface" />
            </span>
          </div>
          <p className="mt-3 text-[22px] leading-[1.1] font-bold tracking-[-0.035em] text-on-surface">
            Discover your<br />next stay
          </p>
          <div className="mt-3 flex items-center gap-2 h-9 px-3 rounded-full bg-surface-container-low text-[11px] text-on-surface-variant">
            <Icon name="search" className="text-[16px]" />
            Search places…
            <Icon name="tune" className="text-[16px] ml-auto text-on-surface" />
          </div>
          <div className="mt-3 flex gap-1.5">
            {['Getaways', 'Apartments', 'Houses'].map((t, i) => (
              <span
                key={t}
                className={cn(
                  'h-6 px-2.5 inline-flex items-center rounded-full text-[10px] font-medium',
                  i === 0 ? 'bg-primary text-white' : 'bg-surface-container-low text-on-surface-variant'
                )}
              >
                {t}
              </span>
            ))}
          </div>
          <p className="mt-3.5 text-[12px] font-semibold text-on-surface">Nearby stays</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {SAMPLE_LISTINGS.map((l) => (
              <div key={l.title} className={cn('relative h-[118px] rounded-2xl bg-cover bg-center overflow-hidden', l.img)}>
                <div className="absolute inset-0 bg-black/30" />
                <span className="absolute top-1.5 left-1.5 w-4 h-4 rounded-full bg-secondary inline-flex items-center justify-center">
                  <Icon name="verified" fill className="text-[11px] text-white" />
                </span>
                <span className="absolute top-1.5 right-1.5 h-4 px-1.5 rounded-full bg-black/40 text-white text-[8px] font-medium inline-flex items-center">
                  {l.price}
                </span>
                <div className="absolute bottom-1.5 left-2 right-2 text-white">
                  <p className="text-[10px] font-semibold leading-tight truncate">{l.title}</p>
                  <p className="text-[8px] text-white/75 truncate">{l.place}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Floating tab bar */}
        <div className="absolute left-3 right-3 bottom-3 h-14 rounded-[22px] glass border border-black/[0.06] shadow-lg flex items-center justify-around">
          {[
            { i: 'home', l: 'Home', a: true },
            { i: 'location_on', l: 'Places' },
            { i: 'chat_bubble', l: 'Chat' },
            { i: 'person', l: 'Profile' },
          ].map((t) => (
            <span key={t.l} className={cn('flex flex-col items-center gap-0.5 text-[8px] font-medium', t.a ? 'text-secondary' : 'text-on-surface-variant')}>
              <Icon name={t.i} fill={t.a} className="text-[20px]" />
              {t.l}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

export default Home
