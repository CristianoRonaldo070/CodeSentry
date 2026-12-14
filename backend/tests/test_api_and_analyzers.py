"""Comprehensive Pytest suite for CodeSentry backend."""

from pathlib import Path
import subprocess
from unittest.mock import patch

import httpx
import pytest

from app.analyzers.runner import run_tool_command
from app.config import settings
from app.main import app
from app.security.input_validation import redact_secrets
from app.utils.temporary_files import isolated_temp_file


@pytest.fixture
async def api_client():
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        yield client


async def test_health_endpoint(api_client: httpx.AsyncClient):
    resp = await api_client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["version"] == settings.APP_VERSION
    assert data["available_tools"]["ruff"] is True
    assert data["available_tools"]["bandit"] is True
    assert data["available_tools"]["radon"] is True
    assert data["ollama_enabled"] is False
    assert data["ollama_available"] is False


async def test_analyzers_and_rules_endpoints(api_client: httpx.AsyncClient):
    resp = await api_client.get("/api/analyzers")
    assert resp.status_code == 200
    data = resp.json()
    langs = {entry["language"]: entry for entry in data["supported_languages"]}
    assert "python" in langs
    assert langs["python"]["coverage_level"] == "full"
    assert "javascript" in langs
    assert "java" in langs

    rules_resp = await api_client.get("/api/rules")
    assert rules_resp.status_code == 200
    rules_data = rules_resp.json()
    assert rules_data["total"] >= 10
    assert any(r["rule_id"] == "BANDIT-B602" for r in rules_data["rules"])


async def test_python_analysis_ruff_bandit_radon_and_duplication(api_client: httpx.AsyncClient):
    sample_py = """
import os
import json

API_PASSWORD = "SuperSecretPassword123!"

def risky_runner(user_cmd):
    unused_var = 42
    subprocess_cmd = f"ls {user_cmd}"
    import subprocess
    subprocess.run(subprocess_cmd, shell=True)

def complex_logic(a, b, c, d, e, f):
    if a > 0:
        if b > 0:
            if c > 0:
                if d > 0:
                    if e > 0:
                        return f + 1
    for i in range(10):
        if i % 2 == 0 and f > i:
            print(i)
    return 0

def block_alpha(items):
    total = 0
    for item in items:
        if item > 10:
            total += item * 2
        else:
            total += item
    return total

def block_beta(items):
    total = 0
    for item in items:
        if item > 10:
            total += item * 2
        else:
            total += item
    return total
"""
    resp = await api_client.post(
        "/api/analyze",
        json={
            "filename": "vulnerable.py",
            "language": "python",
            "source_code": sample_py,
            "checks": ["quality", "security", "complexity", "duplication"],
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "completed"
    assert data["filename"] == "vulnerable.py"
    assert data["quality_score"]["score"] < 90
    assert data["metrics"]["function_count"] == 4
    assert data["metrics"]["unused_imports_count"] >= 1
    assert data["metrics"]["unused_variables_count"] >= 1
    assert data["metrics"]["average_complexity"] is not None
    assert data["metrics"]["maintainability_index"] is not None
    assert data["metrics"]["duplicate_blocks_count"] >= 1

    rule_ids = {f["rule_id"] for f in data["findings"]}
    sources = {f["analyzer_source"] for f in data["findings"]}
    assert "ruff" in sources
    assert "bandit" in sources
    assert any(r.startswith("RUFF-") for r in rule_ids)
    assert any(r.startswith("BANDIT-") for r in rule_ids)
    assert "DUP-001" in rule_ids

    # Verify secret redaction in snippets
    serialized = resp.text
    assert "SuperSecretPassword123!" not in serialized
    assert "[REDACTED]" in serialized

    # Verify ephemeral cache fetch works for valid ID and 404 for unknown
    aid = data["analysis_id"]
    cached = await api_client.get(f"/api/analyze/{aid}")
    assert cached.status_code == 200
    assert cached.json()["analysis_id"] == aid
    missing_cached = await api_client.get("/api/analyze/nonexistent-id")
    assert missing_cached.status_code == 404


async def test_javascript_and_typescript_eslint_analysis(api_client: httpx.AsyncClient):
    js_code = """
var oldVar = 1;
const unusedItem = 2;
function evaluateUser(input) {
  if (input == "admin") {
    return eval(input);
  }
  return false;
}
"""
    resp = await api_client.post(
        "/api/analyze",
        json={
            "filename": "app.js",
            "language": "javascript",
            "source_code": js_code,
            "checks": ["quality", "security", "complexity", "duplication"],
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["language"] == "javascript"
    eslint_tool = next(t for t in data["analyzer_details"] if t["tool"] == "eslint")
    assert eslint_tool["available"] is True
    assert eslint_tool["executed"] is True
    rule_ids = {f["rule_id"] for f in data["findings"]}
    assert "ESLINT-no-eval" in rule_ids
    assert "ESLINT-eqeqeq" in rule_ids

    ts_code = """
export function greet(name: string): any {
  const unused = 123;
  return `Hello ${name}`;
}
"""
    ts_resp = await api_client.post(
        "/api/analyze",
        json={
            "filename": "greet.ts",
            "language": "typescript",
            "source_code": ts_code,
            "checks": ["quality", "security"],
        },
    )
    assert ts_resp.status_code == 200
    ts_data = ts_resp.json()
    assert any(f["analyzer_source"] == "eslint" for f in ts_data["findings"])


async def test_java_and_c_honest_coverage_and_heuristics(api_client: httpx.AsyncClient):
    c_code = """
#include <stdio.h>
#include <string.h>

void copy_input(char *src) {
    char buf[16];
    strcpy(buf, src);
}
"""
    resp = await api_client.post(
        "/api/analyze",
        json={
            "filename": "unsafe.c",
            "language": "c",
            "source_code": c_code,
            "checks": ["quality", "security", "complexity", "duplication"],
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert any(f["rule_id"] == "SEC-MEM-001" and f["is_heuristic"] is True for f in data["findings"])
    cpp_tool = next(t for t in data["analyzer_details"] if t["tool"] == "cppcheck")
    if not cpp_tool["available"]:
        assert data["status"] == "partial"
        assert len(data["warnings"]) >= 1
        assert len(data["quality_score"]["unavailable_checks"]) >= 1


async def test_validation_rejections(api_client: httpx.AsyncClient):
    r_lang = await api_client.post(
        "/api/analyze",
        json={"filename": "test.rb", "language": "ruby", "source_code": "puts 'hi'"},
    )
    assert r_lang.status_code == 422

    r_ext = await api_client.post(
        "/api/analyze",
        json={"filename": "script.exe", "language": "python", "source_code": "x = 1"},
    )
    assert r_ext.status_code == 400

    r_trav = await api_client.post(
        "/api/analyze",
        json={"filename": "../secret.py", "language": "python", "source_code": "x = 1"},
    )
    assert r_trav.status_code == 400

    r_empty = await api_client.post(
        "/api/analyze",
        json={"filename": "empty.py", "language": "python", "source_code": "   \n  "},
    )
    assert r_empty.status_code == 400

    big = "x = 1\n" * 60000
    r_big = await api_client.post(
        "/api/analyze",
        json={"filename": "big.py", "language": "python", "source_code": big},
    )
    assert r_big.status_code == 413


async def test_python_syntax_error_handled_gracefully(api_client: httpx.AsyncClient):
    bad_py = "def broken(:\n    pass\n"
    resp = await api_client.post(
        "/api/analyze",
        json={"filename": "broken.py", "language": "python", "source_code": bad_py},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert any(f["rule_id"] == "PY-SYNTAX" and f["severity"] == "Critical" for f in data["findings"])
    assert len(data["warnings"]) >= 1


def test_temp_file_cleanup():
    captured_path: Path | None = None
    with isolated_temp_file("sample.py", "x = 1\n") as p:
        captured_path = p
        assert p.is_file()
        assert p.parent.exists()
    assert captured_path is not None
    assert not captured_path.exists()
    assert not captured_path.parent.exists()


def test_tool_timeout_handling():
    with patch("app.analyzers.runner.subprocess.run", side_effect=subprocess.TimeoutExpired(cmd="ruff", timeout=1)):
        res = run_tool_command(["ruff", "--version"], timeout_seconds=1)
        assert res.timed_out is True
        assert res.returncode == -1
        assert "timed out" in (res.error or "").lower()


async def test_missing_dependencies_reported_honestly(api_client: httpx.AsyncClient):
    with patch(
        "app.analyzers.python_analyzer.get_tool_paths",
        return_value={"ruff": None, "bandit": None, "radon": None},
    ):
        resp = await api_client.post(
            "/api/analyze",
            json={"filename": "clean.py", "language": "python", "source_code": "def ok():\n    return 1\n"},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "partial"
        assert len(data["quality_score"]["unavailable_checks"]) >= 3
        assert any("unavailable" in w.lower() for w in data["warnings"])


def test_secret_redaction_utility():
    raw = 'api_key = "my-secret-value-999"\ntoken = "ghp_1234567890abcdefghij12345"'
    redacted = redact_secrets(raw)
    assert "my-secret-value-999" not in redacted
    assert "ghp_1234567890abcdefghij12345" not in redacted
    assert "[REDACTED]" in redacted


async def test_ollama_unavailable_when_disabled_or_unreachable(api_client: httpx.AsyncClient):
    resp = await api_client.post(
        "/api/explain",
        json={
            "rule_id": "BANDIT-B602",
            "title": "Subprocess shell=True",
            "severity": "Critical",
            "language": "python",
            "description": "Shell execution risk",
            "code_snippet": "subprocess.run(cmd, shell=True)",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["available"] is False
    assert "disabled" in data["message"].lower()

    with patch.object(settings, "OLLAMA_ENABLED", True), patch.object(
        settings, "OLLAMA_BASE_URL", "http://127.0.0.1:19999"
    ):
        resp2 = await api_client.post(
            "/api/explain",
            json={
                "rule_id": "BANDIT-B602",
                "title": "Subprocess shell=True",
                "severity": "Critical",
                "language": "python",
                "description": "Shell execution risk",
                "code_snippet": "subprocess.run(cmd, shell=True)",
            },
        )
        assert resp2.status_code == 200
        data2 = resp2.json()
        assert data2["available"] is False
