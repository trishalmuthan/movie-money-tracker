import type { Dashboard } from '../api/dashboard'

const spending = (gift_cards: number, subscription: number, my_tickets: number, guest_tickets: number, refunds: number) => ({
  gift_cards,
  subscription,
  my_tickets,
  guest_tickets,
  refunds,
})

/** The M6 plan's made-up reference scenario, as GET /dashboard returns it. */
export const DASHBOARD: Dashboard = {
  all_time: {
    spent: 6400,
    spending: spending(4000, 1000, 600, 1200, -400),
    movies: 3,
    tickets: 6,
    cost_per_movie: 800,
    full_price_per_movie: 1500,
    cost_per_ticket: 1067,
    saved_vs_full_price: 1500,
    gift_card_discounts: 1000,
  },
  years: [
    {
      year: 2026,
      spent: 1800,
      spending: spending(0, 0, 600, 1200, 0),
      movies: 2,
      tickets: 4,
      cost_per_movie: 700,
      full_price_per_movie: 1500,
      cost_per_ticket: 450,
      saved_vs_full_price: 1200,
      gift_card_discounts: 0,
      months: [
        { month: '2026-01', spent: 1800, spending: spending(0, 0, 600, 1200, 0), movies: 1 },
        { month: '2026-02', spent: 0, spending: spending(0, 0, 0, 0, 0), movies: 1 },
      ],
    },
    {
      year: 2025,
      spent: 4600,
      spending: spending(4000, 1000, 0, 0, -400),
      movies: 1,
      tickets: 2,
      cost_per_movie: 1000,
      full_price_per_movie: 1500,
      cost_per_ticket: 2300,
      saved_vs_full_price: 300,
      gift_card_discounts: 1000,
      months: [
        { month: '2025-11', spent: 5000, spending: spending(4000, 1000, 0, 0, 0), movies: 1 },
        { month: '2025-12', spent: -400, spending: spending(0, 0, 0, 0, -400), movies: 0 },
      ],
    },
  ],
}

export const EMPTY_DASHBOARD: Dashboard = {
  all_time: {
    spent: 0,
    spending: spending(0, 0, 0, 0, 0),
    movies: 0,
    tickets: 0,
    cost_per_movie: null,
    full_price_per_movie: null,
    cost_per_ticket: null,
    saved_vs_full_price: 0,
    gift_card_discounts: 0,
  },
  years: [],
}
