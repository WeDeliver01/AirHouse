import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import App from './App'
import { AuthProvider } from './context/AuthContext'
import ScrollToTop from './components/ui/ScrollToTop'
import CookieConsentBanner from './components/CookieConsentBanner'
import PendingTermsAcceptanceFlush from './components/PendingTermsAcceptanceFlush'
import ErrorBoundary from './components/ErrorBoundary'
import { initMonitoring } from './lib/monitoring'
import './styles/globals.css'

// Start error reporting before anything renders, so a failure during the
// first paint is still captured. Safe when no DSN is configured.
initMonitoring()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <ErrorBoundary>
      <AuthProvider>
        <ScrollToTop />
        <App />
        <CookieConsentBanner />
        <PendingTermsAcceptanceFlush />
        <Toaster 
          position="top-right"
          toastOptions={{
            duration: 4000,
            style: {
              background: 'rgba(255, 255, 255, 0.92)',
              color: '#1d1d1f',
              border: '1px solid rgba(0, 0, 0, 0.06)',
              borderRadius: '16px',
              padding: '12px 16px',
              fontSize: '14px',
              fontWeight: 500,
              boxShadow: '0 4px 8px rgba(0,0,0,0.04), 0 16px 40px rgba(0,0,0,0.10)',
              backdropFilter: 'saturate(180%) blur(20px)',
              WebkitBackdropFilter: 'saturate(180%) blur(20px)',
            },
            success: {
              iconTheme: {
                primary: '#1f8a3d',
                secondary: '#ffffff',
              },
            },
            error: {
              iconTheme: {
                primary: '#d70015',
                secondary: '#ffffff',
              },
            },
          }}
        />
      </AuthProvider>
      </ErrorBoundary>
    </BrowserRouter>
  </React.StrictMode>,
)
