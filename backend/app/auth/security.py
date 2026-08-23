from datetime import UTC, datetime, timedelta
import os

import jwt
from passlib.context import CryptContext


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


def create_access_token(user_id: int) -> str:
    expires_at = datetime.now(UTC) + timedelta(minutes=get_access_token_expire_minutes())
    payload = {
        "sub": str(user_id),
        "exp": expires_at,
    }

    return jwt.encode(payload, get_jwt_secret_key(), algorithm=JWT_ALGORITHM)


def decode_access_token(token: str) -> dict[str, object]:
    return jwt.decode(token, get_jwt_secret_key(), algorithms=[JWT_ALGORITHM])


def hash_password(password: str) -> str:
    return _pwd_context.hash(password)


def verify_password(password: str, hashed_password: str) -> bool:
    return _pwd_context.verify(password, hashed_password)


def verify_password_for_user_lookup(password: str, hashed_password: str) -> bool:
    return verify_password(password, hashed_password or _DUMMY_PASSWORD_HASH)
