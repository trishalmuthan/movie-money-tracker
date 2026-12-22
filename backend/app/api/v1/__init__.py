from fastapi import APIRouter

from app.api.v1 import (
    activity,
    backup,
    chains,
    credits,
    dashboard,
    fees,
    films,
    gift_cards,
    health,
    imports,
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
    imports,
    films,
    backup,
):
    api_router.include_router(module.router)
