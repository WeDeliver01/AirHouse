import { useState, useEffect } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import AuthShell, { authInput, authLabel, authPrimaryButton, authSecondaryButton } from '../../components/layout/AuthShell'
import { cn } from '../../lib/utils'

const Login = () => {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState({})

  const { signIn, isAuthenticated, profile, isDemoMode } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    if (isAuthenticated && profile) {
      const redirectPath = getRedirectPath(profile.role, location.state?.from?.pathname)
      navigate(redirectPath, { replace: true })
    }
  }, [isAuthenticated, profile, navigate, location])

  const getRedirectPath = (role, intendedPath) => {
    if (intendedPath) {
      if (intendedPath.startsWith('/admin') && role === 'admin') return intendedPath
      if (intendedPath.startsWith('/developer') && role === 'developer') return intendedPath
      if (intendedPath.startsWith('/creator') && role === 'creator') return intendedPath
    }
    const dashboards = { admin: '/admin', developer: '/developer', creator: '/creator' }
    return dashboards[role] || '/'
  }

  const validate = () => {
    const newErrors = {}
    if (!email) newErrors.email = 'Email is required'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) newErrors.email = 'Please enter a valid email'
    if (!password) newErrors.password = 'Password is required'
    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!validate()) return
    setLoading(true)
    setErrors({})
    try {
      await signIn({ email, password })
    } catch (error) {
      console.error('Login error:', error)
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to manage your listings, campaigns and leads."
    >
      {isDemoMode && (
        <div className="mb-6 p-4 bg-secondary-container rounded-2xl">
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-secondary text-[20px]">info</span>
            <div className="flex-1">
              <p className="text-[14px] font-semibold text-on-secondary-container">Demo Mode Active</p>
              <p className="text-[13px] text-on-secondary-container/80 mt-1">
                Supabase not configured. Use any email to test different roles:
              </p>
              <ul className="text-[13px] text-on-secondary-container/80 mt-1 space-y-0.5">
                <li>• <strong>admin@…</strong> → Admin Dashboard</li>
                <li>• <strong>developer@…</strong> → Developer Dashboard</li>
                <li>• <strong>Any other email</strong> → Creator Dashboard</li>
              </ul>
            </div>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="email" className={authLabel}>
            Email Address
          </label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            className={authInput(errors.email)}
          />
          {errors.email && (
            <p className="text-[13px] text-error">{errors.email}</p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="password" className={authLabel}>
              Password
            </label>
            <Link to="/forgot-password" className="text-[13px] font-medium text-secondary hover:underline">
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              className={cn(authInput(errors.password), 'pr-12')}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-black/[0.04] transition-colors"
              tabIndex={-1}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              <span className="material-symbols-outlined text-[20px]">
                {showPassword ? 'visibility_off' : 'visibility'}
              </span>
            </button>
          </div>
          {errors.password && (
            <p className="text-[13px] text-error">{errors.password}</p>
          )}
        </div>

        <button type="submit" disabled={loading} className={cn(authPrimaryButton, 'mt-2')}>
          {loading ? (
            <>
              <span className="material-symbols-outlined animate-spin text-[18px]">progress_activity</span>
              Signing in…
            </>
          ) : 'Sign In'}
        </button>
      </form>

      <div className="relative my-7">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-outline-variant" />
        </div>
        <div className="relative flex justify-center text-[13px]">
          <span className="px-3 bg-white text-on-surface-variant">New to AirHouse?</span>
        </div>
      </div>

      <Link to="/register" className={authSecondaryButton}>
        Create an Account
      </Link>
    </AuthShell>
  )
}

export default Login
