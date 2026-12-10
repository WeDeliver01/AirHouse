import { useState, useRef, useEffect } from 'react'
import { cn } from '../../lib/utils'

export const Dropdown = ({
  trigger,
  children,
  align = 'right',
  className,
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const dropdownRef = useRef(null)

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  return (
    <div className="relative" ref={dropdownRef}>
      <div onClick={() => setIsOpen(!isOpen)}>
        {trigger}
      </div>

      {isOpen && (
        <div
          className={cn(
            'absolute top-full mt-2 min-w-[220px] bg-white/95 backdrop-blur-xl border border-black/[0.06] rounded-2xl shadow-xl p-1.5 z-50 animate-scale-in',
            align === 'right' ? 'right-0' : 'left-0',
            className
          )}
        >
          {children}
        </div>
      )}
    </div>
  )
}

export const DropdownItem = ({
  children,
  onClick,
  icon: Icon,
  danger = false,
  disabled = false,
  className,
}) => {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex items-center gap-2.5 w-full px-3 py-2 rounded-lg text-sm text-left transition-colors',
        danger 
          ? 'text-danger hover:bg-danger-soft' 
          : 'text-on-surface hover:bg-surface-container-low',
        disabled && 'opacity-50 cursor-not-allowed',
        className
      )}
    >
      {Icon && <Icon className="w-4 h-4" />}
      {children}
    </button>
  )
}

export const DropdownDivider = () => (
  <div className="border-t border-outline-variant my-1.5 mx-2" />
)

export default Dropdown
