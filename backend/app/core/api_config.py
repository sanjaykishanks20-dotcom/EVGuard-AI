"""API-only settings; the verified inference contract is unchanged."""
import os


def cors_origins() -> list[str]:
    origins = [value.strip() for value in os.getenv(
        "EVGUARD_CORS_ORIGINS", "http://localhost:3000"
    ).split(",") if value.strip()]
    if "*" in origins:
        raise ValueError("Configure explicit CORS origins; wildcard origins are not supported")
    return origins
