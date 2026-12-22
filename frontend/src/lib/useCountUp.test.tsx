import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Money } from '../components/Money'

const motion = (allowed: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: allowed }))

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('Money', () => {
  it('rolls to the exact amount, and screen readers get it from the start', () => {
    motion(true)
    render(<Money cents={49334} />)
    expect(screen.getByText('$493.34')).toHaveClass('sr-only')
    act(() => void vi.advanceTimersByTime(300))
    expect(screen.getByText('$493.34')).toHaveClass('sr-only')
    act(() => void vi.advanceTimersByTime(1000))
    expect(screen.getByText('$493.34')).not.toHaveClass('sr-only')
  })

  it('shows the amount at once when motion is turned off', () => {
    motion(false)
    const { rerender } = render(<Money cents={632} />)
    expect(screen.getByText('$6.32')).not.toHaveClass('sr-only')
    rerender(<Money cents={423} />)
    expect(screen.getByText('$4.23')).not.toHaveClass('sr-only')
  })
})
