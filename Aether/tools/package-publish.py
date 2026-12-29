"""Package the prepared public assets, without building, recording or uploading.

python -X utf8 tools/package-publish.py --dry-run  # inspect sources without creating a ZIP
python -X utf8 tools/package-publish.py --check  # inspect the existing ZIP
python -X utf8 tools/package-publish.py --trial  # verify one disposable ZIP
python -X utf8 tools/package-publish.py          # verify, back up, then replace
"""
import argparse
import hashlib
from html.parser import HTMLParser
import os
from pathlib import Path
import posixpath
import re
import shutil
import stat
import tempfile
from urllib.parse import unquote, urlsplit
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parent.parent
TARGET = ROOT / "에테르 섬 - 게시용.zip"
GAME = "에테르 섬.html"
GAME_ROUTES = ("eunwoo", "mir", "ian")
SUMS = "SHA256SUMS.txt"
CHUNK = 1024 * 1024


def require(ok, message):
    if not ok:
        raise ValueError(message)


def public_files():
    # Deliberately do not walk the project or either publishing directory.
    names = [GAME, "publish/index.html", "publish/게시 전 확인.md"]
    for channel in ("YouTube", "Reels", "Shorts", "TikTok"):
        for item in (channel + ".mp4", channel + ".srt", "cover.jpg", "게시문.txt"):
            names.append(f"publish/{channel}/{item}")
    for item in ("index.html", "avatar.png", "banner.jpg", "brand.txt",
                 "다솜-이전.png", "다솜-요람.png", "다솜-걸음마.png"):
        names.append("publish02/" + item)
    for title in ("첫날", "첫집", "병문안", "약속", "다솜", "은우", "미르", "이안", "지유의 아빠", "하늘", "햇살", "나래", "두세대", "퇴원", "강변", "단비"):
        names.extend([f"publish02/{title}.mp4", f"publish02/{title}-cover.jpg"])
        if title != "첫날":  # The first post is in brand.txt.
            names.append(f"publish02/{title}.txt")
    names.append("publish02/하늘.srt")
    names.append("publish02/햇살.srt")
    names.append("publish02/나래.srt")
    names.append("publish02/첫집.srt")
    names.append("publish02/퇴원.srt")
    names.append("publish02/강변.srt")
    names.append("publish02/단비.srt")
    names.append("publish02/두세대.srt")
    for item in ("1-아린.png", "2-미르.png", "3-단우.png", "4-미르.png", "게시문.txt"):
        names.append("publish02/병상/" + item)
    for item in ("1-가람.png", "2-가람.png", "게시문.txt"):
        names.append("publish02/단비/" + item)
    for item in ("index.html", "question.png", "grant.png", "trial.png", "grant-print.png", "trial-print.png", "게시문.txt"):
        names.append("publish02/첫기도/" + item)
    for item in ("1-걱정.png", "2-나무.png", "3-가을.png", "4-다음봄.png", "게시문.txt"):
        names.append("publish02/한마디/" + item)
    for item in ("01-요람.png", "02-집터.png", "03-귀갓길.png", "04-첫마디.png", "게시문.txt", "대체 텍스트.txt"):
        names.append("publish02/이안-카드/" + item)
    for item in ("1-가온의-부탁.png", "2-물만-준-밭.png", "3-단비.png",
                 "4-익은-이삭.png", "5-낫질.png", "6-첫-수확.png", "게시문.txt"):
        names.append("publish02/가온-사진/" + item)
    for item in ("1-창가.png", "2-조언.png", "3-망치.png", "4-완공.png", "5-요람.png", "6-기록.png", "게시문.txt"):
        names.append("publish02/나래-사진/" + item)
    for item in ("index.html", "게시문.txt", "rescue/01-wood.png", "rescue/02-prayer.png",
                 "rescue/03-grant.png", "rescue/04-result.png", "rescue/05-birth.png",
                 "stall/01-wood.png", "stall/04-result.png", "stall/05-birth.png"):
        names.append("publish02/두번째기도/" + item)
    return {"index.html": ROOT / "게시용 안내.html", **{n: ROOT / n for n in names}}


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids, self.refs = set(), []

    def handle_starttag(self, tag, attrs):
        for key, value in attrs:
            if key == "id":
                self.ids.add(value)
            if key in ("src", "poster", "href") and value and not value.startswith("data:"):
                self.refs.append(value)


def inspect_sources(files):
    html = {}
    for name, path in files.items():
        require(path.is_file() and path.resolve() == path and path.stat().st_size > 0,
                f"누락되거나 비어 있거나 다른 위치를 가리키는 파일: {name}")
        if path.suffix in (".mp4", ".jpg", ".png"):
            with path.open("rb") as stream:
                head = stream.read(12)
            valid = {".mp4": head[4:8] == b"ftyp", ".jpg": head.startswith(b"\xff\xd8\xff"),
                     ".png": head.startswith(b"\x89PNG\r\n\x1a\n")}
            require(valid[path.suffix], f"미디어 형식 오류: {name}")
            continue
        text = path.read_text("utf-8-sig")
        if name == GAME:
            require("data:image/" in text and "data:audio/" in text,
                    "음원과 그림이 포함된 단일 실행본이 필요합니다.")
            for route in GAME_ROUTES:
                require(f"#{route}" in text, f"단일 실행본의 이야기 바로가기 누락: #{route}")
            # Skip only embedded binary payloads and the font author's public
            # licence attribution when checking text. Archive the original bytes.
            text = re.sub(r";base64,[A-Za-z0-9+/=]+", ";base64,", text)
            text = re.sub(r'<script type="text/plain" id="galmuri-license">.*?</script>',
                          "", text, flags=re.S)
        private = r"(?i)file:///|[\\/]+users[\\/]+|[\w.+-]{1,64}@[\w.-]+\.[a-z]{2,}|\b01[016789][ -]\d{3,4}[ -]\d{4}\b|\b(?:password|access_token|refresh_token|client_secret|api_key)\b"
        require(not re.search(private, text), f"비공개 정보가 있는지 확인하세요: {name}")
        if path.suffix == ".html":
            page = html[name] = Links()
            page.feed(text)
            page.close()
    for name, page in html.items():
        routes = set()
        for ref in page.refs:
            url = urlsplit(ref)
            dest = posixpath.normpath(posixpath.join(posixpath.dirname(name), unquote(url.path))) if url.path else name
            require(not url.scheme and not url.netloc and dest in files,
                    f"묶음 밖의 경로 또는 누락된 링크: {name} → {ref}")
            if dest == GAME and url.fragment in GAME_ROUTES:
                routes.add(url.fragment)
            elif url.fragment:
                require(dest in html and unquote(url.fragment) in html[dest].ids,
                        f"페이지 위치 누락: {name} → {ref}")
        if name in ("index.html", "publish02/index.html"):
            for route in GAME_ROUTES:
                require(route in routes, f"게임 바로가기 누락: {name} → {GAME}#{route}")


def digest(stream, output=None):
    h = hashlib.sha256()
    while block := stream.read(CHUNK):
        h.update(block)
        if output is not None:
            output.write(block)
    return h.hexdigest()


def file_hash(path):
    with path.open("rb") as stream:
        return digest(stream)


def manifest(hashes):
    return "".join(f"{h}  {name}\n" for name, h in sorted(hashes.items())).encode()


def check_zip(path):
    # Read every member through the CRC checker. Never extract an existing ZIP.
    with ZipFile(path) as archive:
        entries = archive.infolist()
        require(0 < len(entries) <= 256 and sum(e.file_size for e in entries) < 2**31,
                "기존 묶음의 파일 수 또는 용량이 예상 범위를 벗어납니다.")
        seen, hashes = set(), {}
        for entry in entries:
            n = entry.filename
            require(not any(v in n for v in ("\\", ":")) and
                    all(part not in ("", ".", "..") for part in n.split("/")) and
                    n.casefold() not in seen and not entry.flag_bits & 1 and
                    not stat.S_ISLNK(entry.external_attr >> 16), "안전하지 않은 ZIP 항목")
            seen.add(n.casefold())
            if n == SUMS:
                require(entry.file_size < CHUNK, "잘못된 해시 목록 크기")
                continue
            with archive.open(entry) as src:
                hashes[n] = digest(src)
        if SUMS in archive.namelist():
            require(archive.read(SUMS) == manifest(hashes), "묶음 내부 파일의 해시가 다릅니다.")
        else:
            legacy = {n.removeprefix("publish/") for n in public_files() if n.startswith("publish/")}
            require(set(hashes) == legacy, "기존 게시용 ZIP의 구조를 확인하세요.")
    return hashes


def member(name):
    # Fixed timestamps and attributes keep identical inputs reproducible.
    info = ZipInfo(name, (1980, 1, 1, 0, 0, 0))
    info.create_system = 3
    info.external_attr = (stat.S_IFREG | 0o644) << 16
    info.compress_type = ZIP_STORED if name.endswith((".jpg", ".mp4", ".png")) else ZIP_DEFLATED
    return info


def write_zip(path, files):
    hashes = {}
    with ZipFile(path, "w") as archive:
        for name, src in sorted(files.items()):
            with src.open("rb") as stream, archive.open(member(name), "w") as output:
                hashes[name] = digest(stream, output)
        archive.writestr(member(SUMS), manifest(hashes))
    require(check_zip(path) == hashes, "압축 후 검증에 실패했습니다.")
    return hashes


def preserve(old_hash):
    backup_dir = ROOT / "studio" / "package-backups"
    require(backup_dir.resolve() == backup_dir, "백업 위치를 확인하세요.")
    backup_dir.mkdir(parents=True, exist_ok=True)
    backup = backup_dir / f"{TARGET.stem}-{old_hash[:16]}.zip"
    require(backup.resolve() == backup, "백업 파일의 위치를 확인하세요.")
    if not backup.exists():
        with TARGET.open("rb") as src, backup.open("xb") as dst:
            shutil.copyfileobj(src, dst, CHUNK)
            dst.flush()
            os.fsync(dst.fileno())
    require(file_hash(backup) == old_hash == file_hash(TARGET), "백업이 원본과 다릅니다.")
    print("원본 보관:", backup.relative_to(ROOT))


def main():
    parser = argparse.ArgumentParser(description="에테르 섬 공개 자료 묶음")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--dry-run", action="store_true", help="ZIP을 만들지 않고 게시 자료와 링크 검사")
    mode.add_argument("--check", action="store_true", help="기존 ZIP과 현재 원본의 일치 여부 확인")
    mode.add_argument("--trial", action="store_true", help="임시 ZIP을 검사한 뒤 삭제")
    args = parser.parse_args()
    if args.dry_run:
        files = public_files()
        inspect_sources(files)
        count = sum(name.endswith(".mp4") for name in files)
        print(f"원본과 링크 검사 완료 · 영상 {count}편 포함 자료 {len(files)}개 · ZIP 생성 생략")
        return
    require(TARGET.resolve() == TARGET, "기존 게시용 ZIP의 위치를 확인하세요.")
    old_hash = None
    if TARGET.exists():
        old_hash = file_hash(TARGET)
        previous = check_zip(TARGET)
        print(f"기존 ZIP 검증 완료 · 자료 {len(previous)}개 · SHA-256 {old_hash}")
    if args.check:
        require(old_hash, "검사할 게시용 ZIP이 없습니다.")
        files = public_files()
        if "publish/index.html" not in previous:
            files = {n.removeprefix("publish/"): f for n, f in files.items() if n.startswith("publish/")}
        require(set(previous) == set(files), "묶음에서 필요한 파일이 누락됐거나 알 수 없는 파일이 있습니다.")
        changed = [name for name, value in previous.items()
                   if not files[name].is_file() or file_hash(files[name]) != value]
        require(not changed, "현재 원본과 다른 항목: " + ", ".join(changed))
        print("현재 원본과 일치합니다.")
        return
    files = public_files()

    def snapshot():
        return {n: (s.st_size, s.st_mtime_ns, s.st_ino) for n, p in files.items() for s in [p.stat()]}

    before = snapshot()
    inspect_sources(files)
    with tempfile.NamedTemporaryFile(dir=ROOT, prefix=".publish-", suffix=".part", delete=False) as temp:
        path = Path(temp.name)
    try:
        hashes = write_zip(path, files)
        new_hash = file_hash(path)
        require(snapshot() == before, "검사 도중 자료가 변경되었습니다. 완료 후 다시 실행하세요.")
        print(f"새 ZIP 검증 완료 · 자료 {len(hashes)}개 및 해시 목록 · {path.stat().st_size:,}바이트 · SHA-256 {new_hash}")
        if args.trial:
            print("임시 검사 완료. 게시용 ZIP은 그대로 유지됩니다.")
            return
        if new_hash == old_hash:
            print("동일한 묶음이 이미 있습니다.")
            return
        if old_hash:
            preserve(old_hash)
        else:
            require(not TARGET.exists(), "새 ZIP이 이미 생성됐습니다.")
        require(snapshot() == before, "자료가 변경되었습니다. 다시 실행하세요.")
        os.replace(path, TARGET)
        print("저장 완료:", TARGET.name)
    finally:
        path.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
