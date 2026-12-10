import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AuthShell, { authInput, authLabel, authPrimaryButton } from '../../components/layout/AuthShell'
import { useAuth } from '../../context/AuthContext'
import { supabase } from '../../lib/supabase'
import { cn } from '../../lib/utils'

const ResetPassword = () => {
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [errors, setErrors] = useState({})
  const [sessionError, setSessionError] = useState(false)

  const { updatePassword, isDemoMode } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    const checkSession = async () => {
      const hashParams = new URLSearchParams(window.location.hash.substring(1))
      const accessToken = hashParams.get('access_token')
      const refreshToken = hashParams.get('refresh_token')

      if (accessToken && refreshToken) {
        try {
          const { error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          })
          if (error) throw error
        } catch (error) {
          console.error('Session error:', error)
          setSessionError(true)
        }
      }
    }
    if (!isDemoMode) checkSession()
  }, [isDemoMode])

  const validate = () => {
    const newErrors = {}
    if (!password) newErrors.password = 'Password is required'
    else if (password.length < 8) newErrors.password = 'Password must be at least 8 characters'
    else if (!/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(password)) newErrors.password = 'Password must include uppercase, lowercase, and number'
    if (password !== confirmPassword) newErrors.confirmPassword = 'Passwords do not match'
    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!validate()) return
    setLoading(true)
    try {
      await updatePassword(password)
      setSuccess(true)
    } catch (error) {
      console.error('Password reset error:', error)
    } finally {
      setLoading(false)
    }
  }

  const inputBase = (hasError) => authInput(hasError)

  if (sessionError) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center py-16 px-5 bg-white">
        <div className="w-full max-w-[420px] text-center animate-rise-in">
          <div className="w-20 h-20 bg-error-container rounded-[26px] flex items-center justify-center mx-auto mb-6">
            <span className="material-symbols-outlined text-error text-[36px]">link_off</span>
          </div>
          <h2 className="text-[34px] leading-tight font-bold tracking-[-0.035em] text-on-surface mb-3">Link Expired</h2>
          <p className="text-[16px] leading-relaxed text-on-surface-variant mb-8">
            This password reset link has expired or is invalid. Please request a new one.
          </p>
          <button
            onClick={() => navigate('/forgot-password')}
            className={authPrimaryButton}
          >
            Request New Link
          </button>
        </div>
      </div>
    )
  }

  if (success) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center py-16 px-5 bg-white">
        <div className="w-full max-w-[420px] text-center animate-rise-in">
          <div className="w-20 h-20 bg-secondary-container rounded-[26px] flex items-center justify-center mx-auto mb-6">
            <span className="material-symbols-outlined text-secondary text-[36px]">check_circle</span>
          </div>
          <h2 className="text-[34px] leading-tight font-bold tracking-[-0.035em] text-on-surface mb-3">Password Updated</h2>
          <p className="text-[16px] leading-relaxed text-on-surface-variant mb-8">
            Your password has been reset successfully. You can now sign in with your new password.
          </p>
          <Link
            to="/login"
            className={authPrimaryButton}
          >
            Go to Login
          </Link>
        </div>
      </div>
    )
  }

  return (
    <AuthShell
      title="Set new password"
      subtitle="Enter your new password below."
      image="bg-how-it-works"
    >
          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="password" className={authLabel}>New Password</label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    if (errors.password) setErrors({ ...errors, password: null })
                  }}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  className={cn(inputBase(!!errors.password), 'pr-12')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-black/[0.04]"
                  tabIndex={-1}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  <span className="material-symbols-outlined text-[20px]">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
              <p className={cn('text-[13px]', errors.password ? 'text-error' : 'text-on-surface-variant')}>
                {errors.password || 'Min 8 characters with uppercase, lowercase & number'}
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="confirmPassword" className={authLabel}>Confirm New Password</label>
              <input
                id="confirmPassword"
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value)
                  if (errors.confirmPassword) setErrors({ ...errors, confirmPassword: null })
                }}
                placeholder="••••••••"
                autoComplete="new-password"
                className={inputBase(!!errors.confirmPassword)}
              />
              {errors.confirmPassword && <p className="text-[13px] text-error">{errors.confirmPassword}</p>}
            </div>

            <button
              type="submit"
              disabled={loading}
              className={authPrimaryButton}
            >
              {loading ? (
                <>
                  <span className="material-symbols-outlined animate-spin text-[18px]">progress_activity</span>
                  Updating…
                </>
              ) : 'Reset Password'}
            </button>
          </form>
    </AuthShell>
  )
}

export default ResetPassword
