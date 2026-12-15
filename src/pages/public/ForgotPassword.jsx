import { useState } from 'react'
import { Link } from 'react-router-dom'
import AuthShell, { authInput, authLabel, authPrimaryButton } from '../../components/layout/AuthShell'
import { useAuth } from '../../context/AuthContext'

const ForgotPassword = () => {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')

  const { resetPassword, isDemoMode } = useAuth()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (!email) return setError('Email is required')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError('Please enter a valid email')
    setLoading(true)
    try {
      await resetPassword(email)
      setSent(true)
    } catch {
      setError('Failed to send reset email. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  if (sent) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center py-16 px-5 bg-white">
        <div className="w-full max-w-[420px] text-center animate-rise-in">
          <div className="w-20 h-20 bg-secondary-container rounded-[26px] flex items-center justify-center mx-auto mb-6">
            <span className="material-symbols-outlined text-secondary text-[36px]">check_circle</span>
          </div>
          <h2 className="text-[34px] leading-tight font-bold tracking-[-0.035em] text-on-surface mb-3">Check your email</h2>
          <p className="text-[16px] leading-relaxed text-on-surface-variant mb-8">
            {isDemoMode
              ? 'Demo mode: No email sent, but the flow is simulated.'
              : `We've sent password reset instructions to ${email}`}
          </p>
          <Link
            to="/login"
            className={authPrimaryButton}
          >
            Back to Login
          </Link>
        </div>
      </div>
    )
  }

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your email and we'll send you instructions to reset your password."
      image="bg-how-it-works"
    >
          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="email" className={authLabel}>
                Email Address
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setError('') }}
                placeholder="you@example.com"
                autoComplete="email"
                className={authInput(!!error)}
              />
              {error && <p className="text-[13px] text-error">{error}</p>}
            </div>

            <button
              type="submit"
              disabled={loading}
              className={authPrimaryButton}
            >
              {loading ? (
                <>
                  <span className="material-symbols-outlined animate-spin text-[18px]">progress_activity</span>
                  Sending…
                </>
              ) : 'Send Reset Link'}
            </button>
          </form>
          <Link
            to="/login"
            className="mt-6 inline-flex items-center gap-1 text-[14px] font-medium text-secondary hover:underline"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
            Back to login
          </Link>
    </AuthShell>
  )
}

export default ForgotPassword
