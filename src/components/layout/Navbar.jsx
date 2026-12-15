import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { cn } from '../../lib/utils'
import Avatar from '../ui/Avatar'
import Logo from '../brand/Logo'
import { useState, useRef, useEffect } from 'react'
import { getDashboardPath as resolveDashboardPath } from '../../lib/navItems'

const Navbar = () => {
  const { user, profile, signOut, isAuthenticated, isSuperAdmin } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const userMenuRef = useRef(null)

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    setMobileMenuOpen(false)
  }, [location.pathname])

  const handleSignOut = async () => {
    await signOut()
    navigate('/')
  }

  const getDashboardPath = () => {
    const resolved = resolveDashboardPath(profile?.role, location.pathname)
    return resolved === '/' ? '/creator' : resolved
  }

  const links = [
    { to: '/', label: 'Home' },
    { to: '/properties', label: 'Properties' },
    ...(isSuperAdmin
      ? [
          { to: '/marketplace', label: 'Marketplace' },
          { to: '/campaigns', label: 'Campaigns' },
        ]
      : []),
  ]

  const navLinkClass = (path) => cn(
    'text-[14px] font-medium tracking-[-0.01em] transition-colors px-3.5 h-8 inline-flex items-center rounded-full',
    location.pathname === path
      ? 'text-on-surface bg-black/[0.05]'
      : 'text-on-surface-variant hover:text-on-surface'
  )

  return (
    <header
      className={cn(
        'sticky top-0 z-40 w-full transition-[background-color,border-color,box-shadow] duration-300',
        scrolled || mobileMenuOpen
          ? 'glass border-b border-black/[0.06]'
          : 'bg-white/0 border-b border-transparent'
      )}
    >
      <div className="max-w-content mx-auto px-5 sm:px-8">
        <div className="flex items-center justify-between h-16">
          <div className="flex items-center gap-8">
            <Link to="/" aria-label="AirHouse home" className="rounded-lg">
              <Logo size={30} />
            </Link>

            <nav className="hidden md:flex items-center gap-1">
              {links.map((l) => (
                <Link key={l.to} to={l.to} className={navLinkClass(l.to)}>{l.label}</Link>
              ))}
            </nav>
          </div>

          <div className="hidden md:flex items-center gap-2">
            {isAuthenticated ? (
              <>
                <Link
                  to={getDashboardPath()}
                  className="inline-flex items-center h-9 px-4 rounded-full bg-primary text-on-primary text-[14px] font-medium tracking-[-0.01em] hover:bg-black transition-colors"
                >
                  Dashboard
                </Link>

                <div className="relative" ref={userMenuRef}>
                  <button
                    onClick={() => setUserMenuOpen(!userMenuOpen)}
                    className="flex items-center gap-1 p-0.5 pr-2 rounded-full hover:bg-black/[0.04] transition-colors"
                    aria-label="Account menu"
                    aria-expanded={userMenuOpen}
                  >
                    <Avatar
                      src={profile?.avatar_url}
                      name={profile?.full_name || 'User'}
                      size="sm"
                    />
                    <span className="material-symbols-outlined text-on-surface-variant text-[18px]">expand_more</span>
                  </button>

                  {userMenuOpen && (
                    <div className="absolute right-0 mt-2 w-72 bg-white/95 backdrop-blur-xl border border-black/[0.06] rounded-2xl shadow-xl p-1.5 animate-scale-in origin-top-right">
                      <div className="px-3 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar
                            src={profile?.avatar_url}
                            name={profile?.full_name || 'User'}
                            size="default"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-[14px] font-semibold text-on-surface truncate">
                              {profile?.full_name || 'User'}
                            </p>
                            <p className="text-[12px] text-on-surface-variant truncate">
                              {user?.email || profile?.email}
                            </p>
                          </div>
                        </div>
                      </div>
                      <div className="h-px bg-outline-variant mx-2 my-1" />
                      <Link
                        to={getDashboardPath()}
                        className="flex items-center gap-3 px-3 h-9 rounded-lg text-[14px] text-on-surface hover:bg-surface-container-low transition-colors"
                        onClick={() => setUserMenuOpen(false)}
                      >
                        <span className="material-symbols-outlined text-[18px] text-on-surface-variant">space_dashboard</span>
                        Go to Dashboard
                      </Link>
                      <Link
                        to={`${getDashboardPath()}/profile`}
                        className="flex items-center gap-3 px-3 h-9 rounded-lg text-[14px] text-on-surface hover:bg-surface-container-low transition-colors"
                        onClick={() => setUserMenuOpen(false)}
                      >
                        <span className="material-symbols-outlined text-[18px] text-on-surface-variant">person</span>
                        Edit Profile
                      </Link>
                      <div className="h-px bg-outline-variant mx-2 my-1" />
                      <button
                        onClick={handleSignOut}
                        className="flex items-center gap-3 w-full px-3 h-9 rounded-lg text-[14px] text-error hover:bg-error-container transition-colors"
                      >
                        <span className="material-symbols-outlined text-[18px]">logout</span>
                        Sign Out
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <button
                  onClick={() => navigate('/login')}
                  className="text-[14px] font-medium tracking-[-0.01em] text-on-surface-variant hover:text-on-surface px-3.5 h-9 rounded-full transition-colors"
                >
                  Log In
                </button>
                <button
                  onClick={() => navigate('/register')}
                  className="inline-flex items-center gap-1 h-9 pl-4 pr-3 rounded-full bg-primary text-on-primary text-[14px] font-medium tracking-[-0.01em] hover:bg-black transition-colors"
                >
                  Get Started
                  <span className="material-symbols-outlined text-[18px]">chevron_right</span>
                </button>
              </>
            )}
          </div>

          <button
            className="md:hidden w-10 h-10 -mr-2 inline-flex items-center justify-center rounded-full hover:bg-black/[0.04] transition-colors"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Menu"
            aria-expanded={mobileMenuOpen}
          >
            <span className="material-symbols-outlined text-on-surface text-[24px]">
              {mobileMenuOpen ? 'close' : 'menu'}
            </span>
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden pb-6 pt-2 animate-fade-in">
            {isAuthenticated && (
              <div className="flex items-center gap-3 p-3 mb-3 bg-surface-container-low rounded-2xl">
                <Avatar
                  src={profile?.avatar_url}
                  name={profile?.full_name || 'User'}
                  size="default"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-[15px] font-semibold text-on-surface truncate">
                    {profile?.full_name || 'User'}
                  </p>
                  <p className="text-[13px] text-on-surface-variant capitalize truncate">
                    {profile?.role || 'User'}
                  </p>
                </div>
              </div>
            )}
            <div className="flex flex-col">
              {links.map((l) => (
                <Link
                  key={l.to}
                  to={l.to}
                  className={cn(
                    'py-3 text-[22px] font-semibold tracking-[-0.025em] border-b border-outline-variant/70',
                    location.pathname === l.to ? 'text-on-surface' : 'text-on-surface-variant'
                  )}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {l.label}
                </Link>
              ))}

              {isAuthenticated ? (
                <div className="flex flex-col gap-2 mt-5">
                  <Link
                    to={getDashboardPath()}
                    className="h-12 inline-flex items-center justify-center rounded-full bg-primary text-on-primary text-[15px] font-medium"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Dashboard
                  </Link>
                  <Link
                    to={`${getDashboardPath()}/profile`}
                    className="h-12 inline-flex items-center justify-center rounded-full bg-surface-container-low text-on-surface text-[15px] font-medium"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Edit Profile
                  </Link>
                  <button
                    onClick={() => {
                      handleSignOut()
                      setMobileMenuOpen(false)
                    }}
                    className="h-12 text-error text-[15px] font-medium"
                  >
                    Sign Out
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-2 mt-5">
                  <Link
                    to="/register"
                    className="h-12 inline-flex items-center justify-center rounded-full bg-primary text-on-primary text-[15px] font-medium"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Get Started
                  </Link>
                  <Link
                    to="/login"
                    className="h-12 inline-flex items-center justify-center rounded-full bg-surface-container-low text-on-surface text-[15px] font-medium"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Log In
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  )
}

export default Navbar
