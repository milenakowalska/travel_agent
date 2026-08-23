from datetime import UTC, datetime, timedelta
import os

import jwt
from passlib.context import CryptContext


JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 30
_JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "change-me")
_pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

def create_access_token(user_id: int) -> str:
    expires_at = datetime.now(UTC) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {
        "sub": str(user_id),
        "exp": expires_at,
    }

    return jwt.encode(payload, _JWT_SECRET_KEY, algorithm=JWT_ALGORITHM)


def decode_access_token(token: str) -> dict[str, object]:
    return jwt.decode(token, _JWT_SECRET_KEY, algorithms=[JWT_ALGORITHM])


def hash_password(password: str) -> str:
    return _pwd_context.hash(password)


def verify_password(password: str, hashed_password: str) -> bool:
    return _pwd_context.verify(password, hashed_password)


def verify_password_for_user_lookup(password: str, hashed_password: str) -> bool:
    return verify_password(password, hashed_password)
