"""Safe subprocess execution and static-analysis tool discovery."""

from dataclasses import dataclass
import importlib.util
from pathlib import Path
import shutil
import subprocess
import sys
import time
from typing import Dict, List, Optional

from app.config import settings


@dataclass
class CommandResult:
    returncode: int
    stdout: str
    stderr: str
    timed_out: bool
    duration_ms: int
    error: Optional[str] = None


def _resolve_python_tool(name: str) -> Optional[str]:
    """Resolve a tool installed in the active Python environment or via python -m fallback."""
    bin_dir = settings.python_bin_dir
    for candidate in (bin_dir / f"{name}.exe", bin_dir / name):
        if candidate.is_file():
            return str(candidate)
    found = shutil.which(name)
    if found:
        return found
    if importlib.util.find_spec(name) is not None:
        return f"module:{name}"
    return None


def build_tool_command(resolved: str, extra_args: List[str]) -> List[str]:
    """Convert a resolved tool path or module marker into an argv list."""
    if resolved.startswith("module:"):
        mod_name = resolved.split(":", 1)[1]
        return [sys.executable, "-m", mod_name, *extra_args]
    return [resolved, *extra_args]


def resolve_eslint_command() -> Optional[List[str]]:
    """Resolve isolated Node + ESLint entrypoint."""
    node_bin = shutil.which("node")
    eslint_entry = settings.tools_js_dir / "node_modules" / "eslint" / "bin" / "eslint.js"
    eslint_config = settings.tools_js_dir / "eslint.config.mjs"
    if node_bin and eslint_entry.is_file() and eslint_config.is_file():
        return [node_bin, str(eslint_entry), "--format", "json", "--no-config-lookup", "--config", str(eslint_config)]
    return None


def get_tool_paths() -> Dict[str, Optional[str]]:
    """Return fixed paths for supported external tools."""
    return {
        "ruff": _resolve_python_tool("ruff"),
        "bandit": _resolve_python_tool("bandit"),
        "radon": _resolve_python_tool("radon"),
        "eslint": str(settings.tools_js_dir / "node_modules" / "eslint" / "bin" / "eslint.js")
        if resolve_eslint_command()
        else None,
        "semgrep": _resolve_python_tool("semgrep"),
        "cppcheck": shutil.which("cppcheck"),
        "pmd": shutil.which("pmd"),
    }


def run_tool_command(
    args: List[str],
    cwd: Optional[Path] = None,
    timeout_seconds: Optional[int] = None,
) -> CommandResult:
    """
    Execute an explicitly configured static-analysis command safely.
    - Never uses shell=True
    - Enforces execution timeout
    - Bounds captured stdout/stderr size
    """
    timeout = timeout_seconds or settings.ANALYZER_TIMEOUT_SECONDS
    start = time.perf_counter()
    try:
        completed = subprocess.run(
            args,
            cwd=str(cwd) if cwd else None,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            shell=False,
            check=False,
        )
        duration_ms = int((time.perf_counter() - start) * 1000)
        max_bytes = settings.MAX_TOOL_OUTPUT_BYTES
        stdout = completed.stdout[:max_bytes]
        stderr = completed.stderr[:max_bytes]
        return CommandResult(
            returncode=completed.returncode,
            stdout=stdout,
            stderr=stderr,
            timed_out=False,
            duration_ms=duration_ms,
        )
    except subprocess.TimeoutExpired:
        duration_ms = int((time.perf_counter() - start) * 1000)
        return CommandResult(
            returncode=-1,
            stdout="",
            stderr="",
            timed_out=True,
            duration_ms=duration_ms,
            error=f"Analyzer timed out after {timeout}s.",
        )
    except OSError as exc:
        duration_ms = int((time.perf_counter() - start) * 1000)
        return CommandResult(
            returncode=-1,
            stdout="",
            stderr="",
            timed_out=False,
            duration_ms=duration_ms,
            error=f"Failed to invoke analyzer: {type(exc).__name__}",
        )


def probe_tool_version(tool_name: str) -> Optional[str]:
    """Query the version string of an installed tool."""
    paths = get_tool_paths()
    if tool_name == "eslint":
        eslint_cmd = resolve_eslint_command()
        if not eslint_cmd:
            return None
        res = run_tool_command([eslint_cmd[0], eslint_cmd[1], "--version"], timeout_seconds=5)
        if res.returncode == 0 and res.stdout.strip():
            return res.stdout.strip().splitlines()[0][:64]
        return None

    tool_path = paths.get(tool_name)
    if not tool_path:
        return None

    flag = "--version"
    res = run_tool_command(build_tool_command(tool_path, [flag]), timeout_seconds=5)
    output = (res.stdout or res.stderr).strip()
    if res.returncode == 0 and output:
        return output.splitlines()[0][:64]
    return "available"
