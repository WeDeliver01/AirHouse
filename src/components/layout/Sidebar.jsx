import { NavLink, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useNotifications } from '../../context/NotificationContext'
import { cn } from '../../lib/utils'
import { NAV_ITEMS, getRoleFromPath } from '../../lib/navItems'
import Logo, { LogoMark } from '../brand/Logo'

const Sidebar = ({
  open,
  collapsed = false,
  isMobile,
  onToggleCollapse,
  onClose,
}) => {
  const { profile, signOut, isSuperAdmin } = useAuth()
  const { unreadMessageCount } = useNotifications()
  const navigate = useNavigate()
  const location = useLocation()

  const currentRole = profile?.role || getRoleFromPath(location.pathname)
  const navItems = (NAV_ITEMS[currentRole] || []).filter(
    (item) => !item.superAdminOnly || isSuperAdmin
  )

  const isCollapsed = !isMobile && collapsed

  const handleSignOut = async () => {
    await signOut()
    navigate('/')
  }

  const handleNavClick = () => {
    if (isMobile) onClose()
  }

  return (
    <aside
      className={cn(
        'fixed top-0 left-0 h-screen bg-white/80 backdrop-blur-2xl border-r border-black/[0.06] z-30 flex flex-col transition-[transform,width] duration-300 ease-apple',
        isMobile
          ? cn('w-72 bg-white shadow-2xl', open ? 'translate-x-0' : '-translate-x-full')
          : cn('translate-x-0', isCollapsed ? 'w-[72px]' : 'w-64')
      )}
    >
      {/* Brand block */}
      <div className="h-16 flex items-center justify-between px-4 flex-shrink-0">
        {(!isCollapsed || isMobile) ? (
          <NavLink to="/" className="min-w-0 rounded-lg" aria-label="AirHouse home">
            <Logo size={30} />
          </NavLink>
        ) : (
          <NavLink to="/" className="mx-auto rounded-lg" aria-label="AirHouse home"><LogoMark size={32} /></NavLink>
        )}
        {isMobile ? (
          <button
            onClick={onClose}
            className="w-8 h-8 inline-flex items-center justify-center rounded-full bg-surface-container-low hover:bg-surface-container-high transition-colors flex-shrink-0"
            aria-label="Close menu"
          >
            <span className="material-symbols-outlined text-on-surface-variant text-[20px]">close</span>
          </button>
        ) : (
          !isCollapsed && (
            <button
              onClick={onToggleCollapse}
              className="w-8 h-8 inline-flex items-center justify-center rounded-full hover:bg-black/[0.05] transition-colors flex-shrink-0"
              aria-label="Collapse sidebar"
            >
              <span className="material-symbols-outlined text-on-surface-variant text-[20px]">
                left_panel_close
              </span>
            </button>
          )
        )}
      </div>

      {/* Collapsed-state expand button */}
      {isCollapsed && (
        <button
          onClick={onToggleCollapse}
          className="mx-auto mt-1 w-9 h-9 inline-flex items-center justify-center rounded-full hover:bg-black/[0.05] transition-colors"
          aria-label="Expand sidebar"
        >
          <span className="material-symbols-outlined text-on-surface-variant text-[20px]">left_panel_open</span>
        </button>
      )}

      {/* Nav items */}
      <nav className="flex-1 overflow-y-auto pt-2 pb-4 overscroll-contain">
        <ul className={cn('space-y-0.5', isCollapsed ? 'px-2' : 'px-3')}>
          {navItems.map((item) => {
            const badgeCount = item.path === '/messages' ? unreadMessageCount : 0
            const showBadge = badgeCount > 0
            const badgeLabel = badgeCount > 99 ? '99+' : String(badgeCount)
            return (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  end={item.end}
                  onClick={handleNavClick}
                  title={isCollapsed
                    ? (showBadge ? `${item.label} (${badgeLabel} unread)` : item.label)
                    : undefined}
                  className={({ isActive }) =>
                    cn(
                      'group flex items-center gap-3 rounded-[10px] text-[14px] tracking-[-0.01em] transition-colors duration-150',
                      isCollapsed
                        ? 'justify-center h-10'
                        : 'px-2.5 h-9',
                      isActive
                        ? 'bg-black/[0.06] text-on-surface font-semibold'
                        : 'text-ink-soft font-medium hover:bg-black/[0.035] hover:text-on-surface'
                    )
                  }
                >
                  <span className="relative flex-shrink-0">
                    <span className="material-symbols-outlined nav-icon text-[20px] text-on-surface-variant group-[.active]:text-on-surface">
                      {item.icon}
                    </span>
                    {showBadge && isCollapsed && (
                      <span className="absolute -top-1 -right-1.5 min-w-[16px] h-[16px] flex items-center justify-center px-1 text-[10px] font-bold text-white bg-secondary rounded-full leading-none border-2 border-white">
                        {badgeLabel}
                      </span>
                    )}
                  </span>
                  {!isCollapsed && (
                    <>
                      <span className="truncate flex-1">{item.label}</span>
                      {showBadge && (
                        <span className="ml-auto min-w-[20px] h-5 flex items-center justify-center px-1.5 text-[11px] font-semibold text-white bg-secondary rounded-full leading-none">
                          {badgeLabel}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              </li>
            )
          })}
        </ul>
      </nav>

      {/* Footer */}
      <div className={cn('border-t border-black/[0.06] flex-shrink-0', isCollapsed ? 'p-2' : 'p-3')}>
        <button
          onClick={handleSignOut}
          title={isCollapsed ? 'Sign Out' : undefined}
          className={cn(
            'flex items-center gap-3 w-full rounded-[10px] text-[14px] font-medium text-ink-soft hover:bg-error-container hover:text-error transition-colors',
            isCollapsed ? 'justify-center h-10' : 'px-2.5 h-9'
          )}
        >
          <span className="material-symbols-outlined text-[20px]">logout</span>
          {!isCollapsed && <span>Sign Out</span>}
        </button>
      </div>
    </aside>
  )
}

export default Sidebar
