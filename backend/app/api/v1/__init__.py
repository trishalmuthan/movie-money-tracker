from fastapi import APIRouter

from app.api.v1 import (
    activity,
    chains,
    credits,
    fees,
    films,
    gift_cards,
    health,
    imports,
    plans,
    visits,
    wallets,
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
    wallets,
    imports,
    films,
):
    api_router.include_router(module.router)
