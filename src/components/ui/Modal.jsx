import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '../../lib/utils'
import { X } from 'lucide-react'

const Modal = ({
  isOpen,
  onClose,
  title,
  description,
  children,
  className,
  size = 'default',
  showCloseButton = true,
}) => {
  const overlayRef = useRef(null)

  const sizes = {
    sm: 'max-w-md',
    default: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
    full: 'max-w-[90vw]',
  }

  // Close on escape key
  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape') onClose()
    }

    if (isOpen) {
      document.addEventListener('keydown', handleEscape)
      document.body.style.overflow = 'hidden'
    }

    return () => {
      document.removeEventListener('keydown', handleEscape)
      document.body.style.overflow = 'unset'
    }
  }, [isOpen, onClose])

  // Close on overlay click
  const handleOverlayClick = (e) => {
    if (e.target === overlayRef.current) onClose()
  }

  if (!isOpen) return null

  return createPortal(
    <div
      ref={overlayRef}
      onClick={handleOverlayClick}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/30 backdrop-blur-md animate-fade-in"
    >
      <div
        className={cn(
          'w-full bg-white rounded-3xl shadow-2xl animate-scale-in max-h-[calc(100vh-2rem)] overflow-y-auto',
          sizes[size],
          className
        )}
      >
        {/* Header */}
        {(title || showCloseButton) && (
          <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-2">
            <div>
              {title && (
                <h2 className="text-[21px] font-semibold tracking-[-0.02em] text-on-surface">
                  {title}
                </h2>
              )}
              {description && (
                <p className="mt-1 text-sm text-text-secondary">
                  {description}
                </p>
              )}
            </div>
            {showCloseButton && (
              <button
                onClick={onClose}
                className="w-8 h-8 -mr-1 inline-flex items-center justify-center rounded-full bg-surface-container-low hover:bg-surface-container-high transition-colors flex-shrink-0"
                aria-label="Close"
              >
                <X className="w-4 h-4 text-on-surface-variant" />
              </button>
            )}
          </div>
        )}

        {/* Content */}
        <div className="px-6 pb-6 pt-4">
          {children}
        </div>
      </div>
    </div>,
    document.body
  )
}

export const ModalFooter = ({ children, className }) => (
  <div className={cn('flex justify-end gap-3 mt-6 pt-5 border-t border-outline-variant', className)}>
    {children}
  </div>
)

export default Modal
