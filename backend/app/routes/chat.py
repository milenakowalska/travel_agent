import os
from typing import Protocol

from fastapi import APIRouter, Depends, HTTPException, status
from openai import OpenAI, OpenAIError

from app.auth.dependencies import get_current_user
from app.db.models import User
from app.schemas.chat import ChatRequest, ChatResponse


TRAVEL_ASSISTANT_INSTRUCTIONS = """
You are a friendly travel assistant. Help users think through destinations,
budgets, activities, safety, and practical travel tradeoffs. 
Ask concise follow-up questions when important details are missing.
Do not invent visa, legal, medical, or safety facts. 
Always answer in a concise way, max. 500 characters.
""".strip()

router = APIRouter(prefix="/chat", tags=["chat"])


class ResponsesClient(Protocol):
    def create(self, **kwargs: object) -> object: ...


class OpenAIClient(Protocol):
    responses: ResponsesClient


def get_openai_client() -> OpenAIClient:
    if not os.getenv("OPENAI_API_KEY"):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="OpenAI API key is not configured",
        )

    return OpenAI()


def get_openai_model() -> str:
    return os.getenv("OPENAI_MODEL", "gpt-5-mini")


@router.post("", response_model=ChatResponse)
def create_chat_response(
    chat_request: ChatRequest,
    current_user: User = Depends(get_current_user),
    openai_client: OpenAIClient = Depends(get_openai_client),
) -> ChatResponse:
    del current_user

    try:
        response = openai_client.responses.create(
            model=get_openai_model(),
            instructions=TRAVEL_ASSISTANT_INSTRUCTIONS,
            input=[
                {"role": message.role, "content": message.content}
                for message in chat_request.messages
            ],
        )
    except OpenAIError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Travel assistant is temporarily unavailable",
        ) from exc

    content = getattr(response, "output_text", "").strip()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Travel assistant returned an empty response",
        )

    return ChatResponse(message={"role": "assistant", "content": content})
