import { Outlet, Link } from 'react-router-dom'
import Navbar from './Navbar'
import { COMPANY, formatAddress } from '../../data/companyInfo'
import { openCookieSettings } from '../CookieConsentBanner'
import Logo from '../brand/Logo'

const linkCls = 'text-on-surface-variant hover:text-on-surface transition-colors'

const PublicLayout = () => {
  return (
    <div className="min-h-screen bg-white flex flex-col">
      <Navbar />
      <main className="flex-grow">
        <Outlet />
      </main>

      <footer className="w-full bg-surface-container-low border-t border-black/[0.05]">
        <div className="max-w-content mx-auto px-5 sm:px-8 pt-14 pb-10">
          <div className="grid grid-cols-2 md:grid-cols-12 gap-10 mb-12">
            <div className="col-span-2 md:col-span-6">
              <Logo size={28} />
              <p className="mt-4 text-[14px] leading-relaxed text-on-surface-variant max-w-sm">
                Shareable listing pages and creator-led campaigns that turn
                attention into real enquiries for stays, homes and developments.
              </p>
            </div>

            <div className="md:col-span-3">
              <p className="text-[12px] font-semibold text-on-surface mb-4">Legal</p>
              <ul className="space-y-2.5 text-[13px]">
                <li><Link to="/legal/terms" className={linkCls}>Terms of Service</Link></li>
                <li><Link to="/legal/privacy" className={linkCls}>Privacy Policy</Link></li>
                <li><Link to="/legal/cookies" className={linkCls}>Cookie Policy</Link></li>
                <li><Link to="/legal/refunds" className={linkCls}>Refund Policy</Link></li>
                <li><Link to="/legal/aup" className={linkCls}>Acceptable Use</Link></li>
                <li><Link to="/legal/paia" className={linkCls}>PAIA Manual</Link></li>
              </ul>
            </div>

            <div className="md:col-span-3">
              <p className="text-[12px] font-semibold text-on-surface mb-4">Help</p>
              <ul className="space-y-2.5 text-[13px]">
                <li><Link to="/help" className={linkCls}>Help Centre</Link></li>
                <li><Link to="/legal" className={linkCls}>All Policies</Link></li>
                <li>
                  <button type="button" onClick={openCookieSettings} className={linkCls}>
                    Cookie Settings
                  </button>
                </li>
                <li><a href={`mailto:${COMPANY.email.support}`} className={linkCls}>Contact Support</a></li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-black/[0.08] flex flex-col lg:flex-row justify-between gap-3 text-[12px] leading-relaxed text-on-surface-variant">
            <p>
              © {new Date().getFullYear()} {COMPANY.tradingName}. All rights reserved. Governed by {COMPANY.governingLaw}.
            </p>
            <p className="lg:text-right">
              {COMPANY.legalName} · Reg. {COMPANY.regNumber} · {formatAddress()} ·{' '}
              <a className="hover:text-on-surface" href={`mailto:${COMPANY.email.support}`}>{COMPANY.email.support}</a>
              {' · '}
              <a className="hover:text-on-surface" href={`tel:${COMPANY.phone.replace(/\s+/g, '')}`}>{COMPANY.phone}</a>
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}

export default PublicLayout
