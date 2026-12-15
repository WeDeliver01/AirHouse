import { useState } from 'react'
import { cn } from '../../lib/utils'

export const Tabs = ({ 
  tabs, 
  defaultTab, 
  onChange,
  className 
}) => {
  const [activeTab, setActiveTab] = useState(defaultTab || tabs[0]?.id)

  const handleTabChange = (tabId) => {
    setActiveTab(tabId)
    onChange?.(tabId)
  }

  return (
    <div className={className}>
      {/* Tab Headers */}
      <div className="inline-flex max-w-full overflow-x-auto scrollbar-hide p-1 gap-1 rounded-full bg-surface-container">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => handleTabChange(tab.id)}
            className={cn(
              'px-4 h-9 text-sm font-medium transition-all duration-200 relative rounded-full whitespace-nowrap',
              activeTab === tab.id
                ? 'bg-white text-on-surface shadow-sm'
                : 'text-on-surface-variant hover:text-on-surface'
            )}
          >
            <div className="flex items-center gap-2">
              {tab.icon && <tab.icon className="w-4 h-4" />}
              {tab.label}
              {tab.count !== undefined && (
                <span className={cn(
                  'px-2 py-0.5 text-xs rounded-full',
                  activeTab === tab.id 
                    ? 'bg-primary text-white'
                    : 'bg-surface-container-high text-on-surface-variant'
                )}>
                  {tab.count}
                </span>
              )}
            </div>
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="pt-6">
        {tabs.find(t => t.id === activeTab)?.content}
      </div>
    </div>
  )
}

export default Tabs
