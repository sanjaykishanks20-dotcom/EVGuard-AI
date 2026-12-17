"""Sanitized structured errors; no exception strings or request input echoes."""
import logging
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException
from app.core.config import FEATURES
from app.schemas.error import ErrorResponse, ErrorDetail, ValidationIssue
from app.services.predictions import UnusableTelemetryError
from app.services.replay import ReplayError

logger = logging.getLogger(__name__)


class DetectorUnavailableError(RuntimeError):
    pass


def error_response(status: int, code: str, message: str, issues=None):
    body = ErrorResponse(error=ErrorDetail(code=code, message=message, issues=issues or []))
    return JSONResponse(status_code=status, content=body.model_dump())


def install_error_handlers(app: FastAPI):
    @app.exception_handler(ReplayError)
    async def replay_error(request: Request, exc: ReplayError):
        if request.url.path.startswith("/api/v1/research/"):
            return error_response(exc.status, exc.code, exc.message)
        return JSONResponse(status_code=exc.status, content={"mode": "dataset_replay",
            "error": {"code": exc.code, "message": exc.message, "issues": []}})

    @app.exception_handler(RequestValidationError)
    async def invalid_request(request: Request, exc: RequestValidationError):
        allowed = {"body", "observations", "int", "float", "str", *FEATURES}
        issues = [ValidationIssue(
            location=[part if isinstance(part, int) or part in allowed else "field"
                      for part in item["loc"]], code=item["type"],
        ) for item in exc.errors()]
        if request.url.path.startswith("/api/v1/replay"):
            return JSONResponse(status_code=422, content={"mode": "dataset_replay", "error": {
                "code": "invalid_request", "message": "Invalid replay request; check the documented fields and limits.",
                "issues": [issue.model_dump() for issue in issues]}})
        if request.url.path.startswith("/api/v1/research/multiclass/"):
            return error_response(422, "invalid_research_request",
                "Expected exactly 10 observations with all 96 research telemetry fields and supported scalar values; metadata is not accepted.", issues)
        if request.url.path.startswith("/api/v1/research/"):
            return error_response(422, "invalid_explanation_request",
                "Expected a replay session ID, nonnegative generation and exactly 10 source indices for the current paused or completed window.", issues)
        return error_response(422, "invalid_request", "Expected exactly 10 observations with all 33 required telemetry fields and supported scalar values.", issues)

    @app.exception_handler(UnusableTelemetryError)
    async def unusable(request: Request, exc: UnusableTelemetryError):
        return error_response(422, "unusable_telemetry", "Telemetry must be finite after numeric coercion and saved-median imputation.")

    @app.exception_handler(DetectorUnavailableError)
    async def unavailable(request: Request, exc: DetectorUnavailableError):
        return error_response(503, "detector_unavailable", "Detector is not initialized.")

    @app.exception_handler(HTTPException)
    async def http_error(request: Request, exc: HTTPException):
        return error_response(exc.status_code, "http_error", "HTTP request could not be completed.")

    @app.exception_handler(Exception)
    async def unexpected(request: Request, exc: Exception):
        logger.exception("Unexpected API failure")
        return error_response(500, "internal_error", "The request could not be completed due to an internal error.")
