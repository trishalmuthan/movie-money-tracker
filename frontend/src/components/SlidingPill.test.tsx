import { render } from '@testing-library/react'
import { expect, it } from 'vitest'
import { SlidingPill } from './SlidingPill'

const tabs = (chosen: string) => (
  <div data-testid="tabs">
    <SlidingPill chosen={chosen} />
    {['a', 'b'].map((tab) => (
      <button key={tab} data-chosen={tab === chosen ? '' : undefined}>
        {tab}
      </button>
    ))}
  </div>
)

it('hides when nothing is chosen, like a page outside the menu', () => {
  const { container, rerender } = render(tabs('a'))
  const pill = container.querySelector<HTMLElement>('span')!
  expect(pill.style.opacity).toBe('1')
  rerender(tabs('elsewhere'))
  expect(pill.style.opacity).toBe('0')
})
