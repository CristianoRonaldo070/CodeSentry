FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

# Install Node.js (for ESLint JS/TS static analysis) and cppcheck (for C/C++ analysis)
RUN apt-get update && apt-get install -y --no-install-recommends \
    nodejs \
    npm \
    cppcheck \
    && rm -rf /var/lib/apt/lists/*

# Create non-root user
RUN groupadd --gid 10001 codesentry \
    && useradd --uid 10001 --gid codesentry --shell /bin/false --create-home codesentry

WORKDIR /app

# Install Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Install isolated ESLint tools
COPY tools-js/package.json tools-js/package.json
RUN cd tools-js && npm install --omit=dev --no-audit --no-fund

# Copy application code
COPY app/ app/

RUN chown -R codesentry:codesentry /app
USER codesentry

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
