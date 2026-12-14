"""Safe temporary workspace isolation and cleanup utilities."""

from contextlib import contextmanager
from pathlib import Path
import shutil
import tempfile
from typing import Iterator


@contextmanager
def isolated_temp_file(filename: str, content: str) -> Iterator[Path]:
    """
    Create an isolated temporary directory containing only the sanitized source file.
    Always cleans up the temporary directory even when an analyzer fails or times out.
    """
    temp_dir = Path(tempfile.mkdtemp(prefix="codesentry_"))
    try:
        target = (temp_dir / filename).resolve()
        # Defense-in-depth containment check
        if target.parent != temp_dir.resolve():
            raise ValueError("Invalid temporary file path resolved outside sandbox directory.")
        target.write_text(content, encoding="utf-8")
        yield target
    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)
