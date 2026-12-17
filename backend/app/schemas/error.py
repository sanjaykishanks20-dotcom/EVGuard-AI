from pydantic import Field
from app.schemas.base import StrictSchema


class ValidationIssue(StrictSchema):
    location: list[str | int]
    code: str


class ErrorDetail(StrictSchema):
    code: str
    message: str
    issues: list[ValidationIssue] = Field(default_factory=list)


class ErrorResponse(StrictSchema):
    error: ErrorDetail
