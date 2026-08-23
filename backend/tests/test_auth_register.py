from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.security import decode_access_token, verify_password
from app.db.database import Base, get_db
from app.db.models import User
from app.main import app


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

    token_payload = decode_access_token(body["access_token"])
    assert token_payload["sub"] == str(register_response.json()["id"])
    assert "exp" in token_payload
    assert "email" not in token_payload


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
