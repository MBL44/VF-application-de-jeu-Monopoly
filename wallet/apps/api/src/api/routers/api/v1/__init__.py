import httpx
from fastapi import Depends, HTTPException, Request, params
from utils.mistral import caller_credentials


async def authenticate_caller(request: Request) -> None:
    try:
        credentials = caller_credentials()
        if credentials is None:
            raise ValueError("missing caller credentials")
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(
                f"{credentials.server_url.rstrip('/')}/users/me",
                headers={"Authorization": f"Bearer {credentials.token}"},
            )
        response.raise_for_status()
        owner_id = response.json().get("id")
        if not isinstance(owner_id, str) or not owner_id:
            raise ValueError("missing user id")
    except Exception as error:
        raise HTTPException(status_code=401, detail="Authentication required") from error
    request.state.owner_id = owner_id


dependencies: tuple[params.Depends, ...] = (Depends(authenticate_caller),)
