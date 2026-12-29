"""Create the static web release, or verify and play it directly from the ZIP."""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import subprocess
import tempfile
from threading import Thread
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlsplit
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED, ZIP_STORED

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
TARGET = ROOT / "에테르 섬 - 웹 배포.zip"
TYPES = {
    ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8", ".webmanifest": "application/manifest+json",
    ".txt": "text/plain; charset=utf-8", ".mp3": "audio/mpeg", ".woff2": "font/woff2",
    ".webp": "image/webp", ".png": "image/png"
}


def sources():
    subprocess.run(["node", "tools/release-check.mjs"], cwd=ROOT, check=True)
    worker = "aether-sw.js"
    first = (DIST / worker).read_text(encoding="utf8").splitlines()[0]
    match = re.fullmatch(r'const releaseId="([a-f0-9]{20})",shellFiles=(.*);', first)
    if not match:
        raise ValueError("Unsupported offline manifest")
    names = [name for name, integrity in json.loads(match[2])] + [worker]
    if len(names) != len(set(names)) or not {"index.html", "Galmuri-LICENSE.txt", "aether.webmanifest"} <= set(names):
        raise ValueError("Incomplete or duplicate entries")
    files = {}
    for name in sorted(names):
        path = DIST / name
        if not re.fullmatch(r"(?:assets/)?[\w-]+\.[\w]+", name) or path.resolve() != path or path.suffix not in TYPES:
            raise ValueError(name)
        files[name] = path.read_bytes()
    return match[1], files


def verify(path, files):
    with ZipFile(path) as archive:
        if archive.namelist() != list(files):
            raise ValueError("Unexpected archive layout")
        data = {}
        for name, expected in files.items():
            if archive.getinfo(name).file_size != len(expected) or archive.read(name) != expected:
                raise ValueError("Different bytes in " + name)
            data[name] = archive.read(name)
        return data


def pack(files):
    with tempfile.NamedTemporaryFile(dir=ROOT, prefix=".web-", suffix=".part", delete=False) as f:
        temp = Path(f.name)
    try:
        with ZipFile(temp, "w") as archive:
            for name, content in files.items():
                info = ZipInfo(name, (2026, 12, 27, 0, 0, 0))
                info.create_system = 3
                info.external_attr = 0o100644 << 16
                info.compress_type = ZIP_STORED if name.endswith((".webp", ".mp3", ".woff2", ".png")) else ZIP_DEFLATED
                archive.writestr(info, content)
        verify(temp, files)
        os.replace(temp, TARGET)
    finally:
        temp.unlink(missing_ok=True)


def play(files):
    # A real nested path catches root-relative asset and service-worker scope mistakes.
    prefix = "/aether/"

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            url = unquote(urlsplit(self.path).path)
            name = url.removeprefix(prefix) or "index.html"
            if not url.startswith(prefix) or name not in files:
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header("Content-Type", TYPES[PurePosixPath(name).suffix])
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(files[name])))
            self.end_headers()
            self.wfile.write(files[name])

    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            url = f"http://127.0.0.1:{server.server_port}{prefix}"
            subprocess.run(["node", "tools/offline-play.mjs", url], cwd=ROOT, check=True, timeout=180)
        finally:
            server.shutdown()
            thread.join()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="Only check the existing ZIP")
    parser.add_argument("--play", action="store_true", help="Test offline play directly from subfolder-hosted ZIP contents")
    args = parser.parse_args()
    release, files = sources()
    if TARGET.resolve() != TARGET:
        raise ValueError(TARGET)
    if not args.check:
        pack(files)
    payload = verify(TARGET, files)
    print(release, len(payload), "files", TARGET.stat().st_size, "bytes", hashlib.sha256(TARGET.read_bytes()).hexdigest(), flush=True)
    if args.play:
        play(payload)
