import { useState, useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import AuthShell, { authInput, authLabel, authPrimaryButton, authSecondaryButton } from '../../components/layout/AuthShell'
import { cn } from '../../lib/utils'
import { isStrongPassword } from '../../lib/passwordPolicy'
import { supabase } from '../../lib/supabase'
import { COMPANY } from '../../data/companyInfo'
import { stashPendingTermsAcceptance } from '../../components/PendingTermsAcceptanceFlush'
import useFeeSettings from '../../hooks/useFeeSettings'

const ROLE_OPTIONS = [
  { role: 'developer', icon: 'home_work', title: 'Host or Property Owner', desc: 'List getaway stays, apartments, homes, or developments and generate real leads', perks: ['Get a shareable link for every listing','Promote listings on social media or with a campaign','Track leads & ROI'] },
  { role: 'creator', icon: 'video_camera_front', title: 'Content Creator', desc: 'Get booked by hosts and developers to create content for real properties', perks: ['Connect Instagram, TikTok or YouTube to verify your audience','Set your own rates','Get paid straight to your wallet'] },
]

const Register = () => {
  const [searchParams] = useSearchParams()
  const requestedRole = searchParams.get('role') || ''
  // Creator signup can be closed by a super admin (Settings > Creator signups).
  const { allowCreatorSignups, loading: settingsLoading } = useFeeSettings()
  const offeredRoles = allowCreatorSignups ? ['developer', 'creator'] : ['developer']
  const initialRole = ['developer', 'creator'].includes(requestedRole) ? requestedRole : ''

  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
    role: initialRole,
  })
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState({})
  const [step, setStep] = useState(initialRole ? 2 : 1)
  const [registrationComplete, setRegistrationComplete] = useState(false)

  const { signUp, isAuthenticated, profile, isDemoMode } = useAuth()

  // A ?role=creator link while signups are closed falls back to the picker.
  useEffect(() => {
    if (!settingsLoading && formData.role && !offeredRoles.includes(formData.role)) {
      setFormData((prev) => ({ ...prev, role: '' }))
      setStep(1)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsLoading, allowCreatorSignups])
  const navigate = useNavigate()

  useEffect(() => {
    if (isAuthenticated && profile) {
      const dashboards = { admin: '/admin', developer: '/developer', creator: '/creator' }
      navigate(dashboards[profile.role] || '/creator', { replace: true })
    }
  }, [isAuthenticated, profile, navigate])

  const updateField = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }))
    if (errors[field]) setErrors(prev => ({ ...prev, [field]: null }))
  }

  const selectRole = (role) => {
    updateField('role', role)
    setStep(2)
  }

  const validate = () => {
    const newErrors = {}
    if (!formData.fullName.trim()) newErrors.fullName = 'Name is required'
    else if (formData.fullName.trim().length < 2) newErrors.fullName = 'Name must be at least 2 characters'
    if (!formData.email) newErrors.email = 'Email is required'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) newErrors.email = 'Please enter a valid email'
    if (!formData.password) newErrors.password = 'Password is required'
    else if (formData.password.length < 12) newErrors.password = 'Password must be at least 12 characters'
    else if (!isStrongPassword(formData.password)) {
      newErrors.password = 'Password must include uppercase, lowercase, number, and special character'
    }
    if (formData.password !== formData.confirmPassword) newErrors.confirmPassword = 'Passwords do not match'
    if (!formData.role) newErrors.role = 'Please select a role'
    else if (!offeredRoles.includes(formData.role)) newErrors.role = 'Creator signups are closed right now'
    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!validate()) return
    setLoading(true)
    setErrors({})
    try {
      const result = await signUp({
        email: formData.email,
        password: formData.password,
        fullName: formData.fullName,
        role: formData.role,
      })
      // Audit-trail row: who accepted which policy versions, when and from where.
      // Two-step strategy:
      //   1. If a session already exists (no email-confirmation flow), insert immediately.
      //   2. Otherwise, stash the intent and let PendingTermsAcceptanceFlush
      //      write the row after the user signs in (RLS requires auth.uid()).
      if (!isDemoMode) {
        const roleAgreementKey = formData.role === 'creator'
          ? 'creatorAgreement' : formData.role === 'developer'
          ? 'developerAgreement' : 'terms'
        const acceptancePayload = {
          role: formData.role,
          terms_version: COMPANY.lastUpdated.terms,
          privacy_version: COMPANY.lastUpdated.privacy,
          role_agreement_key: roleAgreementKey,
          role_agreement_version: COMPANY.lastUpdated[roleAgreementKey],
          user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : null,
        }
        const sessionUserId = result?.session?.user?.id
        if (sessionUserId) {
          try {
            await supabase.from('terms_acceptances').insert({ user_id: sessionUserId, ...acceptancePayload })
          } catch (auditErr) {
            console.warn('Could not persist terms acceptance:', auditErr?.message || auditErr)
            stashPendingTermsAcceptance(acceptancePayload)
          }
        } else {
          stashPendingTermsAcceptance(acceptancePayload)
        }
      }
      if (isDemoMode) navigate('/login')
      else if (!result?.session) setRegistrationComplete(true)
    } catch (error) {
      console.error('Registration error:', error)
    } finally {
      setLoading(false)
    }
  }

  const inputBase = (hasError) => authInput(hasError)

  if (registrationComplete) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center py-16 px-5 bg-white">
        <div className="w-full max-w-[440px] text-center animate-rise-in">
          <div className="w-20 h-20 bg-secondary-container rounded-[26px] flex items-center justify-center mx-auto mb-6">
            <span className="material-symbols-outlined text-secondary text-[36px]">mark_email_read</span>
          </div>
          <h2 className="text-[34px] leading-tight font-bold tracking-[-0.035em] text-on-surface mb-3">Check your email</h2>
          <p className="text-[16px] leading-relaxed text-on-surface-variant mb-8">
            We've sent a verification link to <strong>{formData.email}</strong>. Click the link to activate your account.
          </p>
          <div className="space-y-3">
            <Link
              to="/login"
              className={authPrimaryButton}
            >
              Go to Login
            </Link>
            <p className="font-label-md text-label-md text-on-surface-variant">
              Didn't receive the email? Check your spam folder or{' '}
              <button
                onClick={() => setRegistrationComplete(false)}
                className="text-secondary hover:underline"
              >
                try again
              </button>
            </p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle={step === 1 ? 'Choose how you want to use the platform.' : 'Fill in your details to get started.'}
      image="bg-interior"
      panelTitle="Every listing deserves a page worth sharing."
      panelBody="Add a stay, apartment, house or development and go live in minutes."
    >
      <div>

        {isDemoMode && (
          <div className="mb-6 p-4 bg-secondary-container rounded-2xl">
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-secondary text-[20px]">info</span>
              <div>
                <p className="text-[14px] font-semibold text-on-secondary-container">Demo Mode Active</p>
                <p className="text-[13px] text-on-secondary-container/80 mt-1">
                  Registration will simulate account creation. No email will be sent.
                </p>
              </div>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="grid gap-4">
            {ROLE_OPTIONS.filter((opt) => offeredRoles.includes(opt.role)).map((opt) => (
              <button
                key={opt.role}
                onClick={() => selectRole(opt.role)}
                className="group p-6 rounded-[24px] border border-outline-variant bg-white text-left hover:border-on-surface hover:shadow-card-hover transition-all"
              >
                <div className="flex items-center justify-between mb-5">
                  <div className="w-12 h-12 bg-primary rounded-2xl flex items-center justify-center text-white">
                    <span className="material-symbols-outlined icon-fill">{opt.icon}</span>
                  </div>
                  <span className="material-symbols-outlined text-on-surface-variant group-hover:text-on-surface group-hover:translate-x-0.5 transition-all">arrow_forward</span>
                </div>
                <h3 className="text-[21px] font-semibold tracking-[-0.02em] text-on-surface mb-1.5">{opt.title}</h3>
                <p className="font-body-sm text-body-sm text-on-surface-variant mb-4">{opt.desc}</p>
                <ul className="space-y-2">
                  {opt.perks.map(p => (
                    <li key={p} className="flex items-center gap-2 font-body-sm text-body-sm text-on-surface">
                      <span className="material-symbols-outlined icon-fill text-secondary text-[18px]">check_circle</span>
                      {p}
                    </li>
                  ))}
                </ul>
              </button>
            ))}
          </div>
        )}

        {step === 2 && (
          <div>
            {/* Role indicator */}
            <div className="flex items-center gap-3 mb-6 p-3 rounded-2xl bg-surface-container-low">
              <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center text-white">
                <span className="material-symbols-outlined text-[20px]">
                  {formData.role === 'developer' ? 'domain' : 'video_camera_front'}
                </span>
              </div>
              <div>
                <p className="text-[14px] font-semibold text-on-surface capitalize">
                  {formData.role} Account
                </p>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-[13px] text-secondary hover:underline"
                >
                  Change role
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-5">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="fullName" className={authLabel}>Full Name</label>
                <input
                  id="fullName"
                  type="text"
                  value={formData.fullName}
                  onChange={(e) => updateField('fullName', e.target.value)}
                  placeholder={formData.role === 'developer' ? 'Company Name' : 'Your Name'}
                  autoComplete="name"
                  className={inputBase(!!errors.fullName)}
                />
                {errors.fullName && <p className="text-[13px] text-error">{errors.fullName}</p>}
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="email" className={authLabel}>Email Address</label>
                <input
                  id="email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  className={inputBase(!!errors.email)}
                />
                {errors.email && <p className="text-[13px] text-error">{errors.email}</p>}
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="password" className={authLabel}>Password</label>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={formData.password}
                    onChange={(e) => updateField('password', e.target.value)}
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
                  {errors.password || 'Min 12 chars with uppercase, lowercase, number & symbol.'}
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="confirmPassword" className={authLabel}>Confirm Password</label>
                <input
                  id="confirmPassword"
                  type={showPassword ? 'text' : 'password'}
                  value={formData.confirmPassword}
                  onChange={(e) => updateField('confirmPassword', e.target.value)}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  className={inputBase(!!errors.confirmPassword)}
                />
                {errors.confirmPassword && <p className="text-[13px] text-error">{errors.confirmPassword}</p>}
              </div>

              <p className="text-[12px] leading-relaxed text-on-surface-variant">
                By creating an account, you agree to our{' '}
                <Link to="/legal/terms" target="_blank" className="text-secondary hover:underline">Terms of Service</Link>,{' '}
                <Link to="/legal/privacy" target="_blank" className="text-secondary hover:underline">Privacy Policy</Link>
                {formData.role === 'creator' && (
                  <>{' '}and the{' '}
                    <Link to="/legal/creator-agreement" target="_blank" className="text-secondary hover:underline">Creator Agreement</Link></>
                )}
                {formData.role === 'developer' && (
                  <>{' '}and the{' '}
                    <Link to="/legal/developer-agreement" target="_blank" className="text-secondary hover:underline">Developer Agreement</Link></>
                )}
                . Effective {COMPANY.lastUpdated.terms}.
              </p>

              {errors.role && <p className="text-[13px] text-error">{errors.role}</p>}

              <button
                type="submit"
                disabled={loading}
                className={authPrimaryButton}
              >
                {loading ? (
                  <>
                    <span className="material-symbols-outlined animate-spin text-[18px]">progress_activity</span>
                    Creating account…
                  </>
                ) : 'Create Account'}
              </button>
            </form>

            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-outline-variant" />
              </div>
              <div className="relative flex justify-center text-[13px]">
                <span className="px-3 bg-white text-on-surface-variant">
                  Already have an account?
                </span>
              </div>
            </div>

            <Link
              to="/login"
              className={authSecondaryButton}
            >
              Sign In
            </Link>
          </div>
        )}
      </div>
    </AuthShell>
  )
}

export default Register
