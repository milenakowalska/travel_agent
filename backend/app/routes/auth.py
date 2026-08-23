import os
from datetime import UTC, datetime
from secrets import compare_digest

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.dependencies import get_current_user
from app.auth.security import (
    build_refresh_token,
    create_access_token,
    create_refresh_token_value,
    hash_password,
    hash_refresh_token,
    verify_password_for_user_lookup,
)
from app.db.database import get_db
from app.db.models import RefreshToken, User
from app.schemas.user import RefreshTokenRequest, Token, UserCreate, UserRead


router = APIRouter(prefix="/auth", tags=["auth"])
INVALID_CREDENTIALS_EXCEPTION = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Invalid credentials",
    headers={"WWW-Authenticate": "Bearer"},
)
INVALID_REFRESH_TOKEN_EXCEPTION = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Invalid refresh token",
    headers={"WWW-Authenticate": "Bearer"},
)
INVALID_INVITE_CODE_EXCEPTION = HTTPException(
    status_code=status.HTTP_403_FORBIDDEN,
    detail="Invalid invite code",
)


def _now_utc() -> datetime:
    return datetime.now(UTC)


def _is_expired(expires_at: datetime) -> bool:
    now = _now_utc()
    if expires_at.tzinfo is None:
        return expires_at <= now.replace(tzinfo=None)

    return expires_at <= now


def _issue_token_pair(user: User, db: Session) -> Token:
    refresh_token_value = create_refresh_token_value()
    db.add(build_refresh_token(user.id, refresh_token_value))
    return Token(
        access_token=create_access_token(user.id),
        refresh_token=refresh_token_value,
    )


def _validate_invite_code(invite_code: str | None) -> None:
    required_invite_code = os.getenv("INVITE_CODE")
    if not required_invite_code:
        return

    if invite_code is None or not compare_digest(invite_code, required_invite_code):
        raise INVALID_INVITE_CODE_EXCEPTION


def _get_valid_refresh_token(refresh_token_value: str, db: Session) -> RefreshToken:
    refresh_token = db.scalar(
        select(RefreshToken).where(
            RefreshToken.token_hash == hash_refresh_token(refresh_token_value),
        ),
    )

    if (
        refresh_token is None
        or refresh_token.revoked_at is not None
        or _is_expired(refresh_token.expires_at)
    ):
        raise INVALID_REFRESH_TOKEN_EXCEPTION

    user = db.get(User, refresh_token.user_id)
    if user is None or not user.is_active:
        raise INVALID_REFRESH_TOKEN_EXCEPTION

    return refresh_token


@router.post(
    "/register",
    response_model=UserRead,
    status_code=status.HTTP_201_CREATED,
)
def register_user(user_create: UserCreate, db: Session = Depends(get_db)) -> User:
    _validate_invite_code(user_create.invite_code)

    email = str(user_create.email).lower()

    existing_user = db.scalar(select(User).where(User.email == email))
    if existing_user is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email is already registered",
        )

    user = User(
        email=email,
        hashed_password=hash_password(user_create.password),
        full_name=user_create.full_name,
    )
    db.add(user)

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email is already registered",
        ) from exc

    db.refresh(user)
    return user


@router.post("/login", response_model=Token)
def login_user(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
) -> Token:
    email = form_data.username.lower()
    user = db.scalar(select(User).where(User.email == email))
    hashed_password = user.hashed_password if user is not None else ""

    if not verify_password_for_user_lookup(form_data.password, hashed_password):
        raise INVALID_CREDENTIALS_EXCEPTION

    if user is None or not user.is_active:
        raise INVALID_CREDENTIALS_EXCEPTION

    token_pair = _issue_token_pair(user, db)
    db.commit()

    return token_pair


@router.get("/me", response_model=UserRead)
def read_current_user(current_user: User = Depends(get_current_user)) -> User:
    return current_user


@router.post("/refresh", response_model=Token)
def refresh_tokens(
    refresh_token_request: RefreshTokenRequest,
    db: Session = Depends(get_db),
) -> Token:
    refresh_token = _get_valid_refresh_token(refresh_token_request.refresh_token, db)
    user = db.get(User, refresh_token.user_id)
    if user is None:
        raise INVALID_REFRESH_TOKEN_EXCEPTION

    token_pair = _issue_token_pair(user, db)
    db.flush()

    refresh_token.revoked_at = _now_utc()
    refresh_token.replaced_by_token_id = db.scalar(
        select(RefreshToken.id).where(
            RefreshToken.token_hash == hash_refresh_token(token_pair.refresh_token),
        ),
    )
    db.commit()

    return token_pair


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout_user(
    refresh_token_request: RefreshTokenRequest,
    db: Session = Depends(get_db),
) -> None:
    refresh_token = _get_valid_refresh_token(refresh_token_request.refresh_token, db)
    refresh_token.revoked_at = _now_utc()
    db.commit()
