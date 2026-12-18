import { describe, it, expect, vi } from 'vitest'

vi.mock('../supabase', () => ({ supabase: {} }))

import { developerPriceCents, cartDeveloperTotalCents, developerAssignmentBudget } from '../pricing'

describe('developerPriceCents', () => {
  it('adds the platform share on top of the creator price, matching the server', () => {
    expect(developerPriceCents(50000, 0.027)).toBe(51388)
    expect(developerPriceCents(20000, 0.027)).toBe(20555)
  })

  it('rounds up so the creator is never short', () => {
    expect(developerPriceCents(1, 0.5)).toBe(2)
    expect(developerPriceCents(3, 0.1)).toBe(4)
  })

  it('does not add a cent for an exact division', () => {
    expect(developerPriceCents(90000, 0.1)).toBe(100000)
  })

  it('leaves the price alone with no share or a bad rate', () => {
    expect(developerPriceCents(50000, 0)).toBe(50000)
    expect(developerPriceCents(50000, 'x')).toBe(50000)
  })
})

describe('cartDeveloperTotalCents', () => {
  it('prices each line, then multiplies by quantity', () => {
    const items = [
      { quantity: 2, unit_price_cents: 50000 },
      { quantity: 1, unit_price_cents: 20000 },
    ]
    expect(cartDeveloperTotalCents(items, 0.027)).toBe(123331)
  })
})

describe('developerAssignmentBudget', () => {
  const campaign = { total_budget: 1233.31, creator_budget: 1200 }

  it('shows the full price for a single-creator booking', () => {
    expect(developerAssignmentBudget(1200, campaign)).toBe(1233.31)
  })

  it('scales a partial assignment by the campaign ratio', () => {
    expect(developerAssignmentBudget(600, { total_budget: 1000, creator_budget: 900 })).toBe(666.67)
  })

  it('falls back sensibly when data is missing', () => {
    expect(developerAssignmentBudget(null, campaign)).toBe(1233.31)
    expect(developerAssignmentBudget(500, null)).toBe(500)
  })
})
