from datetime import UTC, datetime

import pytest
from pydantic import ValidationError

from app.schemas.user import UserCreate, UserRead


def test_user_create_validates_email() -> None:
    with pytest.raises(ValidationError):
        UserCreate(email="not-an-email", password="secret")


def test_user_read_does_not_expose_hashed_password() -> None:
    user = UserRead(
        id=1,
        email="user@example.com",
        full_name="Test User",
        is_active=True,
        created_at=datetime.now(UTC),
        updated_at=datetime.now(UTC),
    )

    assert "hashed_password" not in UserRead.model_fields
    assert "hashed_password" not in user.model_dump()
