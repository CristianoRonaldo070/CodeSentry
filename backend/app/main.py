"""FastAPI application entrypoint for CodeSentry."""

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import analysis, analyzers, explanations, health, rules
from app.config import settings

app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="Stateless static code quality, complexity, duplication, and security analysis API.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_origin_regex=settings.CORS_ORIGIN_REGEX,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Accept"],
)


@app.middleware("http")
async def limit_request_size(request: Request, call_next):
    content_length = request.headers.get("content-length")
    if content_length is not None:
        try:
            if int(content_length) > settings.MAX_REQUEST_SIZE_BYTES:
                return JSONResponse(
                    status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                    content={"detail": f"Request payload exceeds {settings.MAX_REQUEST_SIZE_BYTES // 1024} KB limit."},
                )
        except ValueError:
            return JSONResponse(
                status_code=status.HTTP_400_BAD_REQUEST,
                content={"detail": "Invalid Content-Length header."},
            )
    return await call_next(request)


@app.exception_handler(Exception)
async def safe_exception_handler(request: Request, exc: Exception):
    """Prevent internal stack traces from leaking to API clients."""
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "An unexpected internal error occurred while processing the request."},
    )


@app.get("/", tags=["health"])
async def root_status():
    """Root status endpoint for deployment health checks."""
    return {
        "service": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "status": "ok",
        "health": "/api/health",
    }


app.include_router(health.router)
app.include_router(analyzers.router)
app.include_router(rules.router)
app.include_router(analysis.router)
app.include_router(explanations.router)
