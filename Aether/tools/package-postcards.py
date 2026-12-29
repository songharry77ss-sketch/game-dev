"""Make a stand-alone Korean community poll from actual in-game PNG exports."""
from pathlib import Path
from base64 import b64encode
from hashlib import sha256
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
from struct import unpack
from tempfile import NamedTemporaryFile
import argparse
import json
import os
import re

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'studio' / 'turns' / 'carry' / '20261226234139'
OUTPUT = ROOT / '나래의 기도 - 엽서와 투표.zip'


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def collect():
    stats = json.loads((SOURCE / 'comparison.json').read_text(encoding='utf-8-sig'))
    raw = (SOURCE / '게시문.txt').read_text(encoding='utf-8-sig')
    alt = (SOURCE / '대체텍스트.txt').read_text(encoding='utf-8-sig')
    question, answer = [s.strip() for s in re.split(r'^\[.+?\]\s*$', raw, flags=re.M) if s.strip()]
    require('식량 35개' in question and '172개' in question and '137개' not in question, 'Question')
    require(stats['grant']['at'] == stats['trial']['at'] == stats['start']['at'], 'Time mismatch')
    files = {'01 투표.txt': question.encode(), '02 결과.txt': answer.encode()}
    for index, key in enumerate(('grant', 'trial'), 1):
        info = stats[key]
        require(info['name'] == '나래' and info['answers'] == 1, 'Wrong source')
        require(info['words'] in answer and info['words'] in alt and info['words'] not in question, 'Dialogue')
        require(str(int(info['food']))+'개' in answer, 'Food')
        require('신앙은 '+str(round(info['faith']-stats['start']['faith']))+' 올랐어요' in answer, 'Faith')
        name = key+'.png'
        data = (SOURCE / name).read_bytes()
        require(unpack('>II', data[16:24]) == (1080, 1350) and data.startswith(b'\x89PNG\r\n\x1a\n'), name)
        image = str(index)+'-'+name
        files[image] = data
        alt = alt.replace(name, image)
    files['대체텍스트.txt'] = alt.encode()
    return files


def check(path, files):
    with ZipFile(path) as z:
        require(z.namelist() == list(files), 'File list')
        for name, data in files.items():
            require(z.read(name) == data, name)


def launcher_data(path, files):
    # A file: page may navigate away instead of honoring download for
    # another local path. Give it a single local bundle for Blob links.
    raw = path.read_bytes()
    bounds = {}
    with ZipFile(path) as z:
        for key, name in [('grant','1-grant.png'), ('trial','2-trial.png')]:
            info = z.getinfo(name)
            start = info.header_offset + len(info.FileHeader())
            end = start + info.file_size
            require(raw[start:end] == files[name], 'Postcard must be stored without recompression')
            bounds[key] = [start, end]
    return b'loadPostcards("' + b64encode(raw) + b'",' + json.dumps(bounds).encode() + b')\n'


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    files = collect()
    require(OUTPUT.resolve() == OUTPUT, 'Invalid destination')
    if not args.check:
        with NamedTemporaryFile(dir=ROOT, prefix='.poll-', suffix='.part', delete=False) as fp:
            temp = Path(fp.name)
        try:
            with ZipFile(temp,'w') as z:
                for name,data in files.items():
                    f = ZipInfo(name,(2026,12,27,0,0,0))
                    f.create_system = 3
                    f.external_attr = 0o100644 << 16
                    z.writestr(f,data,compress_type=ZIP_DEFLATED if name.endswith('.txt') else 0)
            check(temp,files)
            if OUTPUT.exists():
                check(OUTPUT,files)
            else:
                os.rename(temp,OUTPUT)
        finally:
            temp.unlink(missing_ok=True)
    check(OUTPUT, files)
    script = SOURCE / 'postcards.js'
    data = launcher_data(OUTPUT, files)
    if not args.check and not script.exists():
        script.write_bytes(data)
    require(script.read_bytes() == data, 'Unexpected local download bundle')
    print(OUTPUT.name, len(files), OUTPUT.stat().st_size, sha256(OUTPUT.read_bytes()).hexdigest())
