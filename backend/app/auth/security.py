from datetime import UTC, datetime, timedelta
import hashlib
import os
import secrets

import jwt
from passlib.context import CryptContext

from app.db.models import RefreshToken


JWT_ALGORITHM = "HS256"
_pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
_DUMMY_PASSWORD_HASH = _pwd_context.hash("DummyPassword1")


def get_jwt_secret_key() -> str:
    secret_key = os.environ["JWT_SECRET_KEY"]
    if not secret_key:
        raise RuntimeError("JWT_SECRET_KEY must not be empty")

    return secret_key


def get_access_token_expire_minutes() -> int:
    return int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "30"))


def get_refresh_token_expire_days() -> int:
    return int(os.getenv("REFRESH_TOKEN_EXPIRE_DAYS", "30"))


def create_access_token(user_id: int) -> str:
    expires_at = datetime.now(UTC) + timedelta(minutes=get_access_token_expire_minutes())
    payload = {
        "sub": str(user_id),
        "exp": expires_at,
    }

    return jwt.encode(payload, get_jwt_secret_key(), algorithm=JWT_ALGORITHM)


def decode_access_token(token: str) -> dict[str, object]:
    return jwt.decode(token, get_jwt_secret_key(), algorithms=[JWT_ALGORITHM])


def create_refresh_token_value() -> str:
    return secrets.token_urlsafe(64)


def hash_refresh_token(refresh_token: str) -> str:
    return hashlib.sha256(refresh_token.encode("utf-8")).hexdigest()


def build_refresh_token(user_id: int, refresh_token: str) -> RefreshToken:
    return RefreshToken(
        user_id=user_id,
        token_hash=hash_refresh_token(refresh_token),
        expires_at=datetime.now(UTC) + timedelta(days=get_refresh_token_expire_days()),
    )


def hash_password(password: str) -> str:
    return _pwd_context.hash(password)


def verify_password(password: str, hashed_password: str) -> bool:
    return _pwd_context.verify(password, hashed_password)


def verify_password_for_user_lookup(password: str, hashed_password: str) -> bool:
    return verify_password(password, hashed_password or _DUMMY_PASSWORD_HASH)
