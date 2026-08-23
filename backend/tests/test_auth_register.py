from collections.abc import Generator
from datetime import UTC, datetime, timedelta

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.security import (
    JWT_ALGORITHM,
    decode_access_token,
    get_jwt_secret_key,
    hash_refresh_token,
    verify_password,
)
from app.db.database import Base, get_db
from app.db.models import RefreshToken, User
from app.main import app


@pytest.fixture(autouse=True)
def jwt_settings(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("JWT_SECRET_KEY", "test-secret")
    monkeypatch.setenv("ACCESS_TOKEN_EXPIRE_MINUTES", "30")
    monkeypatch.setenv("REFRESH_TOKEN_EXPIRE_DAYS", "30")
    monkeypatch.delenv("INVITE_CODE", raising=False)


@pytest.fixture()
def db_session() -> Generator[Session, None, None]:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(
        bind=engine,
        autoflush=False,
        autocommit=False,
        expire_on_commit=False,
    )

    Base.metadata.create_all(bind=engine)

    with TestingSessionLocal() as session:
        yield session

    Base.metadata.drop_all(bind=engine)


@pytest.fixture()
def client(db_session: Session) -> Generator[TestClient, None, None]:
    def override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = override_get_db

    with TestClient(app) as test_client:
        yield test_client

    app.dependency_overrides.clear()


def test_register_creates_user_without_returning_password(
    client: TestClient,
    db_session: Session,
) -> None:
    response = client.post(
        "/auth/register",
        json={
            "email": "New.User@Example.COM",
            "password": "StrongPass1",
            "full_name": "New User",
        },
    )

    assert response.status_code == 201
    body = response.json()
    assert body["email"] == "new.user@example.com"
    assert body["full_name"] == "New User"
    assert body["is_active"] is True
    assert "password" not in body
    assert "hashed_password" not in body

    user = db_session.scalar(select(User).where(User.email == "new.user@example.com"))
    assert user is not None
    assert user.hashed_password != "StrongPass1"
    assert verify_password("StrongPass1", user.hashed_password)


def test_register_returns_conflict_for_duplicate_email(client: TestClient) -> None:
    payload = {
        "email": "duplicate@example.com",
        "password": "StrongPass1",
    }

    first_response = client.post("/auth/register", json=payload)
    second_response = client.post("/auth/register", json=payload)

    assert first_response.status_code == 201
    assert second_response.status_code == 409
    assert second_response.json() == {"detail": "Email is already registered"}


def test_register_validates_password_complexity(client: TestClient) -> None:
    response = client.post(
        "/auth/register",
        json={
            "email": "weak@example.com",
            "password": "short",
        },
    )

    assert response.status_code == 422


def test_register_requires_invite_code_when_configured(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("INVITE_CODE", "portfolio-demo")

    response = client.post(
        "/auth/register",
        json={
            "email": "invite@example.com",
            "password": "StrongPass1",
        },
    )

    assert response.status_code == 403
    assert response.json() == {"detail": "Invalid invite code"}


def test_register_accepts_valid_invite_code(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("INVITE_CODE", "portfolio-demo")

    response = client.post(
        "/auth/register",
        json={
            "email": "invite@example.com",
            "password": "StrongPass1",
            "invite_code": "portfolio-demo",
        },
    )

    assert response.status_code == 201
    assert response.json()["email"] == "invite@example.com"


def test_login_returns_access_token_for_valid_credentials(client: TestClient) -> None:
    register_response = client.post(
        "/auth/register",
        json={
            "email": "login@example.com",
            "password": "StrongPass1",
        },
    )

    response = client.post(
        "/auth/login",
        data={
            "username": "login@example.com",
            "password": "StrongPass1",
        },
    )

    assert register_response.status_code == 201
    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert isinstance(body["access_token"], str)
    assert isinstance(body["refresh_token"], str)

    token_payload = decode_access_token(body["access_token"])
    assert token_payload["sub"] == str(register_response.json()["id"])
    assert "exp" in token_payload
    assert "email" not in token_payload


def test_login_stores_only_hashed_refresh_token(
    client: TestClient,
    db_session: Session,
) -> None:
    client.post(
        "/auth/register",
        json={
            "email": "refresh-storage@example.com",
            "password": "StrongPass1",
        },
    )

    response = client.post(
        "/auth/login",
        data={
            "username": "refresh-storage@example.com",
            "password": "StrongPass1",
        },
    )

    refresh_token_value = response.json()["refresh_token"]
    refresh_token = db_session.scalar(
        select(RefreshToken).where(
            RefreshToken.token_hash == hash_refresh_token(refresh_token_value),
        ),
    )
    assert refresh_token is not None
    assert refresh_token.token_hash != refresh_token_value


def test_login_uses_configured_access_token_expiry(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("ACCESS_TOKEN_EXPIRE_MINUTES", "45")
    client.post(
        "/auth/register",
        json={
            "email": "configured-expiry@example.com",
            "password": "StrongPass1",
        },
    )

    before_login = datetime.now(UTC)
    response = client.post(
        "/auth/login",
        data={
            "username": "configured-expiry@example.com",
            "password": "StrongPass1",
        },
    )

    token_payload = decode_access_token(response.json()["access_token"])
    expires_at = datetime.fromtimestamp(token_payload["exp"], UTC)
    assert before_login + timedelta(minutes=44) <= expires_at
    assert before_login + timedelta(minutes=46) >= expires_at


def test_auth_me_returns_current_user(client: TestClient) -> None:
    register_response = client.post(
        "/auth/register",
        json={
            "email": "me@example.com",
            "password": "StrongPass1",
            "full_name": "Current User",
        },
    )
    login_response = client.post(
        "/auth/login",
        data={
            "username": "me@example.com",
            "password": "StrongPass1",
        },
    )

    response = client.get(
        "/auth/me",
        headers={"Authorization": f"Bearer {login_response.json()['access_token']}"},
    )

    assert register_response.status_code == 201
    assert response.status_code == 200
    assert response.json()["id"] == register_response.json()["id"]
    assert response.json()["email"] == "me@example.com"
    assert response.json()["full_name"] == "Current User"
    assert "hashed_password" not in response.json()


def test_auth_me_rejects_tampered_token(client: TestClient) -> None:
    response = client.get(
        "/auth/me",
        headers={"Authorization": "Bearer tampered.token.value"},
    )

    assert response.status_code == 401
    assert response.json() == {"detail": "Invalid or expired token"}


def test_auth_me_rejects_expired_token(client: TestClient) -> None:
    register_response = client.post(
        "/auth/register",
        json={
            "email": "expired@example.com",
            "password": "StrongPass1",
        },
    )
    expired_token = jwt.encode(
        {
            "sub": str(register_response.json()["id"]),
            "exp": datetime.now(UTC) - timedelta(minutes=1),
        },
        get_jwt_secret_key(),
        algorithm=JWT_ALGORITHM,
    )

    response = client.get(
        "/auth/me",
        headers={"Authorization": f"Bearer {expired_token}"},
    )

    assert response.status_code == 401
    assert response.json() == {"detail": "Invalid or expired token"}


def test_refresh_rotates_refresh_token(
    client: TestClient,
    db_session: Session,
) -> None:
    client.post(
        "/auth/register",
        json={
            "email": "rotate@example.com",
            "password": "StrongPass1",
        },
    )
    login_response = client.post(
        "/auth/login",
        data={
            "username": "rotate@example.com",
            "password": "StrongPass1",
        },
    )
    old_refresh_token_value = login_response.json()["refresh_token"]

    response = client.post(
        "/auth/refresh",
        json={"refresh_token": old_refresh_token_value},
    )

    assert response.status_code == 200
    assert response.json()["token_type"] == "bearer"
    assert response.json()["refresh_token"] != old_refresh_token_value

    old_refresh_token = db_session.scalar(
        select(RefreshToken).where(
            RefreshToken.token_hash == hash_refresh_token(old_refresh_token_value),
        ),
    )
    assert old_refresh_token is not None
    assert old_refresh_token.revoked_at is not None
    assert old_refresh_token.replaced_by_token_id is not None


def test_refresh_rejects_reused_refresh_token(client: TestClient) -> None:
    client.post(
        "/auth/register",
        json={
            "email": "reuse@example.com",
            "password": "StrongPass1",
        },
    )
    login_response = client.post(
        "/auth/login",
        data={
            "username": "reuse@example.com",
            "password": "StrongPass1",
        },
    )
    refresh_token_value = login_response.json()["refresh_token"]

    first_response = client.post(
        "/auth/refresh",
        json={"refresh_token": refresh_token_value},
    )
    second_response = client.post(
        "/auth/refresh",
        json={"refresh_token": refresh_token_value},
    )

    assert first_response.status_code == 200
    assert second_response.status_code == 401
    assert second_response.json() == {"detail": "Invalid refresh token"}


def test_refresh_rejects_expired_refresh_token(
    client: TestClient,
    db_session: Session,
) -> None:
    client.post(
        "/auth/register",
        json={
            "email": "expired-refresh@example.com",
            "password": "StrongPass1",
        },
    )
    login_response = client.post(
        "/auth/login",
        data={
            "username": "expired-refresh@example.com",
            "password": "StrongPass1",
        },
    )
    refresh_token_value = login_response.json()["refresh_token"]
    refresh_token = db_session.scalar(
        select(RefreshToken).where(
            RefreshToken.token_hash == hash_refresh_token(refresh_token_value),
        ),
    )
    assert refresh_token is not None
    refresh_token.expires_at = datetime.now(UTC) - timedelta(minutes=1)
    db_session.commit()

    response = client.post(
        "/auth/refresh",
        json={"refresh_token": refresh_token_value},
    )

    assert response.status_code == 401
    assert response.json() == {"detail": "Invalid refresh token"}


def test_logout_revokes_refresh_token(
    client: TestClient,
    db_session: Session,
) -> None:
    client.post(
        "/auth/register",
        json={
            "email": "logout@example.com",
            "password": "StrongPass1",
        },
    )
    login_response = client.post(
        "/auth/login",
        data={
            "username": "logout@example.com",
            "password": "StrongPass1",
        },
    )
    refresh_token_value = login_response.json()["refresh_token"]

    response = client.post(
        "/auth/logout",
        json={"refresh_token": refresh_token_value},
    )
    refresh_response = client.post(
        "/auth/refresh",
        json={"refresh_token": refresh_token_value},
    )

    refresh_token = db_session.scalar(
        select(RefreshToken).where(
            RefreshToken.token_hash == hash_refresh_token(refresh_token_value),
        ),
    )
    assert response.status_code == 204
    assert refresh_token is not None
    assert refresh_token.revoked_at is not None
    assert refresh_response.status_code == 401


def test_login_normalizes_email_case(client: TestClient) -> None:
    register_response = client.post(
        "/auth/register",
        json={
            "email": "case@example.com",
            "password": "StrongPass1",
        },
    )

    response = client.post(
        "/auth/login",
        data={
            "username": "CASE@EXAMPLE.COM",
            "password": "StrongPass1",
        },
    )

    assert register_response.status_code == 201
    assert response.status_code == 200


@pytest.mark.parametrize(
    ("username", "password"),
    [
        ("missing@example.com", "StrongPass1"),
        ("login-failure@example.com", "WrongPass1"),
    ],
)
def test_login_returns_generic_unauthorized_for_invalid_credentials(
    client: TestClient,
    username: str,
    password: str,
) -> None:
    client.post(
        "/auth/register",
        json={
            "email": "login-failure@example.com",
            "password": "StrongPass1",
        },
    )

    response = client.post(
        "/auth/login",
        data={
            "username": username,
            "password": password,
        },
    )

    assert response.status_code == 401
    assert response.json() == {"detail": "Invalid credentials"}
