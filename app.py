from __future__ import annotations

import os
from pathlib import Path

from flask import Flask, abort, jsonify, render_template


BASE_DIR = Path(__file__).resolve().parent
TARGET_FOLDER = (BASE_DIR / "demo_project").resolve()
SCRIPT_FILENAME = "script.txt"
DEFAULT_HOST = "127.0.0.1"
ALLOWED_BIND_HOSTS = {"127.0.0.1", "0.0.0.0"}
APP_HOST = os.getenv("APP_HOST", DEFAULT_HOST)
APP_DEBUG = os.getenv("APP_DEBUG", "1").strip().lower() not in {"0", "false", "no", "off"}
SUPPORTED_TEXT_EXTENSIONS = {
    ".bat",
    ".c",
    ".cc",
    ".cfg",
    ".cmd",
    ".conf",
    ".cpp",
    ".cs",
    ".css",
    ".csv",
    ".cxx",
    ".dart",
    ".go",
    ".graphql",
    ".h",
    ".hpp",
    ".htm",
    ".html",
    ".ini",
    ".java",
    ".js",
    ".json",
    ".jsx",
    ".kt",
    ".kts",
    ".less",
    ".log",
    ".lua",
    ".m",
    ".md",
    ".mjs",
    ".mm",
    ".php",
    ".pl",
    ".pm",
    ".properties",
    ".proto",
    ".ps1",
    ".py",
    ".r",
    ".rb",
    ".rs",
    ".sass",
    ".scala",
    ".scss",
    ".sh",
    ".sql",
    ".svg",
    ".swift",
    ".toml",
    ".ts",
    ".tsx",
    ".txt",
    ".vb",
    ".xml",
    ".yaml",
    ".yml",
    ".zsh",
}
SUPPORTED_TEXT_FILENAMES = {
    ".dockerignore",
    ".editorconfig",
    ".env",
    ".env.example",
    ".gitattributes",
    ".gitignore",
    "cmakelists.txt",
    "dockerfile",
    "makefile",
}
EXCLUDED_BINARY_EXTENSIONS = {
    ".7z",
    ".avi",
    ".bin",
    ".bmp",
    ".class",
    ".dll",
    ".doc",
    ".docx",
    ".exe",
    ".gif",
    ".gz",
    ".ico",
    ".jar",
    ".jpeg",
    ".jpg",
    ".mov",
    ".mp3",
    ".mp4",
    ".pdf",
    ".png",
    ".ppt",
    ".pptx",
    ".pyc",
    ".so",
    ".tar",
    ".wav",
    ".webm",
    ".webp",
    ".xls",
    ".xlsx",
    ".zip",
}
MONACO_LANGUAGE_BY_EXTENSION = {
    ".bat": "bat",
    ".c": "c",
    ".cc": "cpp",
    ".cmd": "bat",
    ".conf": "ini",
    ".cpp": "cpp",
    ".cs": "csharp",
    ".css": "css",
    ".dart": "dart",
    ".go": "go",
    ".graphql": "graphql",
    ".h": "c",
    ".hpp": "cpp",
    ".htm": "html",
    ".html": "html",
    ".ini": "ini",
    ".java": "java",
    ".js": "javascript",
    ".json": "json",
    ".jsx": "javascript",
    ".kt": "kotlin",
    ".kts": "kotlin",
    ".less": "less",
    ".lua": "lua",
    ".m": "objective-c",
    ".md": "markdown",
    ".mjs": "javascript",
    ".mm": "objective-cpp",
    ".php": "php",
    ".ps1": "powershell",
    ".py": "python",
    ".r": "r",
    ".rb": "ruby",
    ".rs": "rust",
    ".sass": "scss",
    ".scala": "scala",
    ".scss": "scss",
    ".sh": "shell",
    ".sql": "sql",
    ".svg": "xml",
    ".swift": "swift",
    ".toml": "ini",
    ".ts": "typescript",
    ".tsx": "typescript",
    ".txt": "plaintext",
    ".vb": "vb",
    ".xml": "xml",
    ".yaml": "yaml",
    ".yml": "yaml",
}
MONACO_LANGUAGE_BY_FILENAME = {
    ".dockerignore": "plaintext",
    ".editorconfig": "ini",
    ".env": "shell",
    ".env.example": "shell",
    ".gitattributes": "plaintext",
    ".gitignore": "plaintext",
    "cmakelists.txt": "cmake",
    "dockerfile": "dockerfile",
    "makefile": "makefile",
}

app = Flask(__name__)


if APP_HOST not in ALLOWED_BIND_HOSTS:
    APP_HOST = DEFAULT_HOST

try:
    APP_PORT = int(os.getenv("APP_PORT", "5000"))
except ValueError:
    APP_PORT = 5000


def read_text_file(path: Path) -> str:
    return path.read_text(encoding="utf-8", errors="replace")


def count_lines(content: str) -> int:
    if not content:
        return 0
    return len(content.splitlines())


def looks_like_text_file(path: Path) -> bool:
    if path.suffix.lower() in EXCLUDED_BINARY_EXTENSIONS:
        return False

    try:
        with path.open("rb") as file:
            chunk = file.read(4096)
    except OSError:
        return False

    return b"\x00" not in chunk


def is_supported_source_file(path: Path) -> bool:
    filename = path.name.lower()
    extension = path.suffix.lower()

    if filename == SCRIPT_FILENAME.lower():
        return False
    if filename in SUPPORTED_TEXT_FILENAMES:
        return True
    if extension in SUPPORTED_TEXT_EXTENSIONS:
        return True

    return looks_like_text_file(path)


def detect_monaco_language(filename: str) -> str:
    normalized = filename.lower()
    extension = Path(normalized).suffix

    if normalized in MONACO_LANGUAGE_BY_FILENAME:
        return MONACO_LANGUAGE_BY_FILENAME[normalized]
    if extension in MONACO_LANGUAGE_BY_EXTENSION:
        return MONACO_LANGUAGE_BY_EXTENSION[extension]

    return "plaintext"


def list_source_files(folder: Path) -> list[Path]:
    if not folder.exists() or not folder.is_dir():
        return []

    return sorted(
        [
            path
            for path in folder.iterdir()
            if path.is_file() and is_supported_source_file(path)
        ],
        key=lambda path: path.name.lower(),
    )


def parse_script_line(raw_line: str) -> tuple[str, str]:
    code_part, _, note_part = raw_line.partition("#")
    return code_part.strip(), note_part.strip()


def build_project_snapshot() -> dict:
    warnings: list[str] = []

    if not TARGET_FOLDER.exists():
        warnings.append(f"Configured folder does not exist: {TARGET_FOLDER}")
        return {
            "files": [],
            "steps": [],
            "warnings": warnings,
            "initialFile": None,
            "fileMap": {},
        }

    if not TARGET_FOLDER.is_dir():
        warnings.append(f"Configured path is not a folder: {TARGET_FOLDER}")
        return {
            "files": [],
            "steps": [],
            "warnings": warnings,
            "initialFile": None,
            "fileMap": {},
        }

    file_paths = list_source_files(TARGET_FOLDER)
    file_map = {path.name: path for path in file_paths}
    files = [path.name for path in file_paths]
    file_line_counts = {
        name: count_lines(read_text_file(path)) for name, path in file_map.items()
    }

    steps: list[dict[str, int | str]] = []
    script_path = TARGET_FOLDER / SCRIPT_FILENAME
    if script_path.exists():
        for line_number, raw_line in enumerate(read_text_file(script_path).splitlines(), start=1):
            stripped, note = parse_script_line(raw_line)
            if not stripped:
                continue

            parts = stripped.split()
            if len(parts) not in (2, 3):
                warnings.append(
                    f"{SCRIPT_FILENAME}:{line_number} ignored: expected "
                    "'filename line' or 'filename start end', optionally followed by '# note'."
                )
                continue

            filename = parts[0]
            if filename not in file_map:
                warnings.append(
                    f"{SCRIPT_FILENAME}:{line_number} ignored: '{filename}' is not a "
                    "top-level supported source file in the configured folder."
                )
                continue

            try:
                numeric_parts = [int(value) for value in parts[1:]]
            except ValueError:
                warnings.append(
                    f"{SCRIPT_FILENAME}:{line_number} ignored: line numbers must be integers."
                )
                continue

            if any(value < 1 for value in numeric_parts):
                warnings.append(
                    f"{SCRIPT_FILENAME}:{line_number} ignored: line numbers must be 1-based."
                )
                continue

            if len(numeric_parts) == 1:
                start_line = numeric_parts[0]
                end_line = numeric_parts[0]
            else:
                start_line, end_line = numeric_parts
                if end_line < start_line:
                    warnings.append(
                        f"{SCRIPT_FILENAME}:{line_number} ignored: end line must be "
                        "greater than or equal to start line."
                    )
                    continue

            max_line = file_line_counts[filename]
            if max_line == 0 or start_line > max_line or end_line > max_line:
                warnings.append(
                    f"{SCRIPT_FILENAME}:{line_number} ignored: '{filename}' only has "
                    f"{max_line} line(s)."
                )
                continue

            steps.append(
                {
                    "filename": filename,
                    "startLine": start_line,
                    "endLine": end_line,
                    "note": note,
                    "scriptLineNumber": line_number,
                }
            )
    else:
        warnings.append("No script.txt found in the configured folder. Step navigation is disabled.")

    initial_file = steps[0]["filename"] if steps else (files[0] if files else None)
    return {
        "files": files,
        "steps": steps,
        "warnings": warnings,
        "initialFile": initial_file,
        "fileMap": file_map,
    }


@app.get("/")
def index():
    return render_template("index.html", target_folder=str(TARGET_FOLDER))


@app.get("/remote")
def remote():
    return render_template("remote.html", target_folder=str(TARGET_FOLDER))


@app.get("/api/project")
def project_data():
    snapshot = build_project_snapshot()
    return jsonify(
        {
            "files": snapshot["files"],
            "steps": snapshot["steps"],
            "warnings": snapshot["warnings"],
            "initialFile": snapshot["initialFile"],
        }
    )


@app.get("/api/file/<path:filename>")
def file_data(filename: str):
    if Path(filename).name != filename:
        abort(404)

    snapshot = build_project_snapshot()
    file_map = snapshot["fileMap"]
    if filename not in file_map:
        abort(404)

    return jsonify(
        {
            "filename": filename,
            "content": read_text_file(file_map[filename]),
            "language": detect_monaco_language(filename),
        }
    )


if __name__ == "__main__":
    app.run(host=APP_HOST, port=APP_PORT, debug=APP_DEBUG, use_reloader=APP_DEBUG)
