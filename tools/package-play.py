"""Run the actual ZIP contents through the static server described in RELEASE.md."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from urllib.parse import unquote, urlsplit
import hashlib
import json
import os
import subprocess
import zipfile

os.chdir(Path(__file__).resolve().parents[1])
archive = Path('release/gangnam-city-web-preview.zip')
proof = Path('tools/five-walks/zip')
digest = hashlib.sha256(archive.read_bytes()).hexdigest()
if archive.with_suffix('.zip.sha256').read_text('ascii').split() != [digest, archive.name]:
    raise ValueError('Web ZIP checksum mismatch')


class Handler(SimpleHTTPRequestHandler):
    def log_request(self, code='-', size='-'):
        path = unquote(urlsplit(self.path).path).lstrip('/') or 'index.html'
        self.server.responses.append((path, int(code)))


with TemporaryDirectory(prefix='static-', dir='tools') as temp:
    root = Path(temp).resolve()
    if root.parent != Path('tools').resolve() or not root.name.startswith('static-'):
        raise ValueError(root)
    with zipfile.ZipFile(archive) as release:
        entries = set(release.namelist())
        if not {'index.html', 'RELEASE.md', 'notices.txt', 'seoul.json'} <= entries:
            raise ValueError('Missing release files')
        for item in entries:
            if (root / item).resolve().is_relative_to(root) and '\\' not in item and ':' not in item:
                release.extract(item, root)
            else:
                raise ValueError(item)
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=str(root))) as http:
        http.responses = []
        worker = Thread(target=http.serve_forever, daemon=True)
        worker.start()
        try:
            env = dict(os.environ, GANGNAM_ZIP_PORT=str(http.server_port))
            subprocess.run(['node', 'tools/five-walks.mjs', '--zip'], env=env, check=True, timeout=300)
        finally:
            http.shutdown()
            worker.join()
    requested = set()
    for name, code in http.responses:
        if code not in (200, 304) or name not in entries:
            raise ValueError((name, code))
        requested.add(name)
    if not {'index.html', 'seoul.json', 'arrival.jpg'} <= requested:
        raise ValueError('Did not load a fresh game')
    if digest != hashlib.sha256(archive.read_bytes()).hexdigest():
        raise ValueError('Web ZIP changed during the test')
    record = {'zip': digest, 'requests': len(http.responses), 'files': sorted(requested)}
    for name in ['directions.json', 'five.jpg', 'restored.jpg']:
        record[name] = hashlib.sha256((proof / name).read_bytes()).hexdigest()
    (proof / 'static.json').write_text(json.dumps(record, indent=2), encoding='utf8')
    print('PASS fresh web ZIP', digest[:12], len(requested), 'distinct assets via loopback only')
