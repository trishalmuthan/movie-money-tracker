from fastapi import APIRouter

from app.api.v1 import (
    activity,
    backup,
    break_even,
    budgets,
    chains,
    credits,
    dashboard,
    facts,
    fees,
    film_matching,
    films,
    gift_cards,
    health,
    imports,
    people,
    plans,
    visits,
)

api_router = APIRouter()
for module in (
    health,
    chains,
    gift_cards,
    visits,
    credits,
    plans,
    fees,
    activity,
    dashboard,
    facts,
    imports,
    films,
    film_matching,
    backup,
    break_even,
    budgets,
    people,
):
    api_router.include_router(module.router)
