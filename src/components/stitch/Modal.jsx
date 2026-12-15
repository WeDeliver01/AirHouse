import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '../../lib/utils'
import Icon from './Icon'

/**
 * Stitch Modal — surface-container-lowest dialog with the canonical
 * ambient-shadow elevation and a scrim overlay.
 */
export default function Modal({
  isOpen,
  onClose,
  title,
  description,
  children,
  className,
  size = 'md',
  showCloseButton = true,
  footer,
}) {
  const overlayRef = useRef(null)

  const sizes = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
    full: 'max-w-[90vw]',
  }

  useEffect(() => {
    if (!isOpen) return undefined
    const handleEscape = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    document.addEventListener('keydown', handleEscape)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', handleEscape)
      document.body.style.overflow = prev
    }
  }, [isOpen, onClose])

  const handleOverlayClick = (e) => {
    if (e.target === overlayRef.current) onClose?.()
  }

  if (!isOpen) return null

  return createPortal(
    <div
      ref={overlayRef}
      onClick={handleOverlayClick}
      className="fixed inset-0 z-50 flex items-center justify-center p-md bg-black/30 backdrop-blur-md animate-fade-in"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={cn(
          'w-full bg-white rounded-3xl shadow-2xl animate-scale-in max-h-[calc(100vh-2rem)] overflow-y-auto',
          sizes[size] || sizes.md,
          className,
        )}
      >
        {(title || showCloseButton) && (
          <div className="flex items-start justify-between gap-md px-md pt-md pb-xs">
            <div className="min-w-0">
              {title && (
                <h2 className="text-[21px] leading-7 font-semibold tracking-[-0.02em] text-on-surface">
                  {title}
                </h2>
              )}
              {description && (
                <p className="mt-xs font-body-sm text-body-sm text-on-surface-variant">
                  {description}
                </p>
              )}
            </div>
            {showCloseButton && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="inline-flex items-center justify-center w-8 h-8 -mr-1 flex-shrink-0 rounded-full bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-colors"
              >
                <Icon name="close" size={18} />
              </button>
            )}
          </div>
        )}
        <div className="p-md">{children}</div>
        {footer && (
          <div className="flex justify-end gap-sm px-md py-4 border-t border-outline-variant/70 bg-surface-container-low/60">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
