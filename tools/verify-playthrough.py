"""Bind the local review sheet to the tested game, captured walks and press files.
Run after release, playthrough, timing, press-kit and comparison checks.
"""
from datetime import datetime, timedelta, timezone
from pathlib import Path
import hashlib
import json
import os
import re
from urllib.parse import unquote
import zipfile

os.chdir(Path(__file__).resolve().parents[1])


def check(value, label):
    if not value:
        raise RuntimeError('검사 실패 · ' + str(label))


def sha(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def data(path):
    return Path(path).read_text(encoding='utf8')


game = Path('강남 드라이브.html')
build = sha(game)
output = Path('강남 플레이 검수.md')
now = datetime.now(timezone(timedelta(hours=9))).strftime('%Y년 %m월 %d일 %H시 %M분')
for path in [Path('index.html'), *Path('src').rglob('*'), *Path('public').glob('*')]:
    if path.is_file():
        check(path.stat().st_mtime_ns <= game.stat().st_mtime_ns, path)
check(Path('강남 그래픽 비교.html').stat().st_mtime_ns >= game.stat().st_mtime_ns, '비교 페이지 갱신 필요')
lines = ['# 강남 시티 플레이 검수', '', now + ' 한국 시각에 대조한 PC용 로컬 체험판입니다.',
         '', '[게임 실행](./강남%20드라이브.html) · [첫 시안과 실제 게임](./concepts/index.html) · [그래픽과 동작 비교](./강남%20그래픽%20비교.html) · '
         '[조작법](./RELEASE.md) · [홍보 자료](./marketing/gangnam/index.html)', '',
         '## 다섯 사람과 11m씩 걷기', '',
         'Chrome에서 W로 걷고 E로 대화한 뒤 Q로 동행을 시작했습니다. '
         '수첩과 방향 표시를 보며 길을 찾고, 인물마다 R로 출발점에 돌아갔습니다. '
         '완주, 새로고침 후 수첩 복원, JPG 저장, 초기화 취소와 확정을 검사했습니다. '
         '입력 재현에 고정 시계를 사용했으므로 이 과정은 성능 측정에서 제외했습니다.', '',
         '|인물|첫 대화|산책을 마친 장면 · 대사 포함|', '|---|---|---|']
names = {'래퍼 여울': 'yeoul', '단소 연주자 만복': 'manbok', '골목 라이버': 'streamer',
         '캐스터 단비': 'danbi', '오늘의 도사': 'fortune'}
for quality in ['offline', 'offline-high']:
    folder = Path('tools/five-walks') / quality
    proof = json.loads(data(folder / 'proof.json'))
    check(proof['game'] == build and proof['file'] == sha(folder / 'five.jpg'), folder)
    check(proof['log'] == json.loads(data(folder / 'directions.json')), folder / 'directions.json')
    check(proof['log'][-1].get('turnSeen') and proof['log'][-1].get('still'), '광장 안내와 동행 확인')
    check(len(proof['log']) == 5 and {r['name'] for r in proof['log']} == set(names), '5명')
    for r in proof['log']:
        name = r['name']
        check(r['approach'][-1][2] == name and r['walk'][-1][1] == '산책 완료', name)
        if quality == 'offline-high':
            path = './' + folder.as_posix() + '/' + names[name]
            lines.append(f'|{name}|[대화]({path}-talk.jpg)|[이야기]({path}-story.jpg)|')
guide = json.loads(data(folder / 'guide.json'))
check(guide['game'] == build and guide['stills'] == proof['stills'], '공략 이미지')
check(guide['poster'] == sha(Path('marketing/gangnam/fortune-guide.jpg')), '공략 이미지 교체 필요')
for shot, digest in guide['stills'].items():
    check(sha(folder / (shot + '.jpg')) == digest, shot)
edge = Path('tools/five-walks/offline-edge')
if (edge / 'proof.json').exists():
    extra = json.loads(data(edge / 'proof.json'))
    if extra.get('game') == build and extra.get('edition', '').startswith('Edge '):
        check(extra['file'] == sha(edge / 'five.jpg'), 'Edge JPG')
        check(extra['log'] == json.loads(data(edge / 'directions.json')), 'Edge 기록')
        check(len(extra['log']) == 5 and {r['name'] for r in extra['log']} == set(names), 'Edge 5명')
        check(all(r['walk'][-1][1] == '산책 완료' for r in extra['log']), 'Edge 11m')
        lines += ['', f"Windows {extra['edition']}의 절전 모드에서도 다섯 이야기를 모으고 "
                  '[복원한 수첩](./tools/five-walks/offline-edge/restored.jpg)에서 '
                  '[JPG 저장](./tools/five-walks/offline-edge/five.jpg)과 초기화를 확인했습니다.']
lines += ['', '[화단 옆 길 안내](./tools/five-walks/offline-high/corner.jpg) · '
          '[도사와 동행](./tools/five-walks/offline-high/fortune-walk.jpg) · '
          '[도사 찾기 공략 이미지](./marketing/gangnam/fortune-guide.jpg)', '',
          '[복원한 수첩](./tools/five-walks/offline-high/restored.jpg) · '
          '[고품질 5인 수첩](./tools/five-walks/offline-high/five.jpg) · '
          '[저사양 5인 수첩](./tools/five-walks/offline/five.jpg)', '']
save_cases = []
for folder, reason, source in [('offline-blocked', '단일 HTML · 브라우저의 저장 차단', game),
                               ('web-quota', '로컬 웹 · 저장 용량 초과', Path('dist/index.html'))]:
    root = Path('tools/five-walks', folder)
    if not (root / 'save-check.json').exists():
        continue
    test = json.loads(data(root / 'save-check.json'))
    if test['buildHash'] != sha(source):
        continue
    check(test['storage'] == folder.split('-')[1] and '이번 플레이에만' in test['notice'], folder)
    check(test['dimensions'] == [1080, 1920] and len(test['log']) == 1, folder)
    check(test['log'] == json.loads(data(root / 'directions.json')), folder)
    check(test['log'][0]['walk'][-1][1] == '산책 완료', folder)
    for key in ['warning', 'temporary', 'yeoul-story']:
        check(test['images'][key] == sha(root / (key + '.jpg')), key)
    save_cases.append(f'|{reason}|[임시 기록 안내](./{root.as_posix()}/warning.jpg)|'
                      f'[1080×1920 JPG](./{root.as_posix()}/temporary.jpg)|')
if save_cases:
    lines += ['### 저장을 사용할 수 없을 때', '',
              '브라우저의 저장 오류를 재현했습니다. 여울과 11m를 완주한 뒤 수첩 아래로 스크롤하면 '
              '이번 플레이에만 기록된다는 안내가 보입니다. 사진은 내려받을 수 있고 새로고침하면 기록이 사라집니다.', '',
              '|재현 조건|수첩 화면|저장한 사진|', '|---|---|---|', *save_cases, '']

portable = Path('tools/portable-resume')
if (portable / 'proof.json').exists():
    test = json.loads(data(portable / 'proof.json'))
    if test.get('game') == build:
        check([(r['run'], r['count']) for r in test['runs']] ==
              [('walk', 1), ('reopen', 1), ('cleared', 0)], '브라우저 재시작')
        for key in ['walk', 'story', 'reopen', 'memory', 'cleared']:
            check(test['files'][key] == sha(portable / (key + '.jpg')), key)
        lines += ['### 브라우저를 완전히 닫고 다시 열기', '',
                  '빈 폴더에 실행 HTML만 복사하고 네트워크를 끈 별도 Chrome 프로필에서 '
                  '[여울과 11m](./tools/portable-resume/story.jpg)를 실시간으로 걸었습니다. '
                  'Chrome을 닫고 같은 프로필과 파일 경로로 다시 열어 '
                  '[복원된 대사](./tools/portable-resume/reopen.jpg)와 '
                  '[사진 저장](./tools/portable-resume/memory.jpg)을 확인했습니다. '
                  '기록 삭제를 한 번 취소한 뒤 확정했습니다. 세 번째 실행에서 '
                  '[빈 수첩](./tools/portable-resume/cleared.jpg)을 확인했습니다. '
                  '파일 위치나 브라우저 프로필을 바꾸면 기록이 이어지지 않을 수 있습니다.', '']

for manifest in sorted(Path('tools/exit-light').glob('*/frames.json'),
                       key=lambda p: p.stat().st_mtime_ns, reverse=True):
    record = json.loads(data(manifest))
    if record.get('game') != build:
        continue
    moments = [2, 25, 45, 64, 82, 104, 130]
    directory = manifest.parent
    check(len(set(record['samples'].values())) == 2*len(moments), manifest)
    lines += ['## 같은 동작의 낮과 밤', '',
              '이 실행판에서 P로 산책을 시작했습니다. 각 지점에서 게임 시간을 멈추고 N으로 낮과 밤을 전환했습니다. '
              '1280×720 원본에서 머리카락 윤곽, 신발과 지면의 접촉, 행인의 자세와 보도 반사를 확인할 수 있습니다.', '',
              '|게임 속 경과 시간|' + '|'.join(f'{t/16:.2f}초' for t in moments) + '|',
              '|---|' + '---|'*len(moments)]
    for suffix, period in [('0', '낮'), ('n', '밤')]:
        cells = []
        for frame in moments:
            file = directory / f'{frame}-{suffix}.jpg'
            check(sha(file) == record['samples'][file.name], file)
            cells.append(f'[원본](./{file.as_posix()})')
        lines.append(f'|{period}|' + '|'.join(cells) + '|')
    lines.append('')
    break

lines += ['## 실시간 성능', '', '현재 실행판과 파일 해시가 같은 고품질 측정 결과입니다. '
          '다른 앱의 부하는 통제하지 않았습니다. 브라우저의 그리기 요청 간격을 측정했습니다. '
          'p95는 전체 간격의 95%가 해당 시간 이내였다는 뜻입니다.',
          '', '|조작|평균 FPS|p95|최장 프레임|100ms 초과|', '|---|---:|---:|---:|---:|']


def measurements(folder, pattern):
    for p in sorted(Path('tools', folder).glob(pattern), reverse=True):
        r = json.loads(data(p))
        if r.get('buildSHA256') == build and r.get('quality') == 'high':
            yield p, r


bench = Path('tools/quality-benchmark.json')
stats = json.loads(data(bench))
check(stats.get('buildSHA256') == build and stats['preset'] == 'high', '고품질 벤치마크')
for key, label in [('day', '낮'), ('night', '밤'), ('promenade', '거리 산책')]:
    s = stats[key]
    durations = s['durations']
    check(len(durations) == s['frames'] and s['seconds'] >= 6, label)
    lines.append(f"|[{label} 예열 후 {s['seconds']:.1f}초](./{bench.as_posix()})|{s['fps']:.2f}|"
                 f"{s['p95Ms']:.1f}ms|{max(durations):.1f}ms|{sum(x > 100 for x in durations)}회|")


def report(label, path, run, key):
    check(not run['errors'], path)
    s = run[key]
    lines.append(f"|[{label}](./{path.as_posix()})|{s['fps']:.2f}|{s['p95Ms']:.1f}ms|"
                 f"{s['maxMs']:.1f}ms|{s['over100']}회|")


starts = []
for time, label in [('day', '낮'), ('night', '밤')]:
    eligible = list(measurements('first-walk', 'offline-' + time + '-*.json'))
    runs = [(p, r) for p, r in eligible if r['reducedMotion'] == 'no-preference']
    check(runs, label + ' 첫 산책 측정')
    for i, (path, run) in enumerate(reversed(runs), 1):
        report(f'{label} 첫 11m 동행 · {i}차', path, run, 'walkWithStory')
    for path, run in reversed(eligible):
        check(run['finished'] and not run['errors'] and run['final']['goal'] == '산책 완료', path)
        check(run['initial']['reduced'] == (run['reducedMotion'] == 'reduce'), path)
        mode = 'P로 시작' if run['initial']['reduced'] else '자동 산책'
        summary = run['summary']
        starts.append(f"|[{label} · {mode}](./{path.as_posix()})|{run['initial']['atMs']/1000:.2f}초|"
                      f"{summary['fps']:.2f}|{summary['p95Ms']:.1f}ms|{summary['maxMs']:.1f}ms|"
                      f"{summary['over100']}회|")
for pattern, count in [('long-current-*.json', 1), ('current-*.json', 2)]:
    runs = list(measurements('night-walk', pattern))
    check(runs, pattern)
    for ix, (path, result) in enumerate(reversed(runs)):
        check(len(result['runs']) == count, path)
        for i, r in enumerate(result['runs']):
            label = '밤 42초 연속' if count == 1 else '밤 14초'
            report(f'{label} · {count*ix+i+1}차', path, r, 'summary')

extended = []
for light, period in [('day', '낮'), ('night', '밤')]:
    for i, (path, result) in enumerate(reversed(list(measurements('street-endurance', light+'-*.json'))), 1):
        check(result['viewport'] == {'width': 1920, 'height': 1080} and len(result['runs']) == 1, path)
        run = result['runs'][0]
        check(run['name'] == light+'-start' and run['warmed']['night'] == (light == 'night'), path)
        check(len(run['inputs']) == len(result['route']) == len(run['phases']) == 78, path)
        check(all(p['responded'] for p in run['phases'].values()), path)
        check(len(run['laps']) == 13 and run['summary']['elapsedMs'] >= 182000, path)
        check(len(run['intervalsMs']) == run['summary']['frames'], path)
        check(all(s['size'] == '1920x1080' for s in run['renderSizes']), path)
        report(f'{period} 182초 연속 · {i}차', path, run, 'summary')
        extended.append(f"{period} {i}차 · 첫 구간 {run['laps'][0]['fps']:.2f} FPS / "
                        f"마지막 구간 {run['laps'][-1]['fps']:.2f} FPS")

lines += ['', f"첫 세 행은 {stats['width']}×{stats['height']} 해상도에서 측정했습니다. "
          f"브라우저가 보고한 그래픽 장치는 {stats['gpu']}입니다."]
if extended:
    lines += ['', '182초 측정에서는 1920×1080 해상도를 유지한 채 한 탭에서 14초 동안 걷기, 멈추기와 '
              '산책 카메라 전환을 13번 반복했습니다. 회차별로 키 입력 78건에 따른 이동 속도와 카메라 변화를 확인했습니다.', '']
    lines += ['- ' + row for row in extended]
lines += ['', '### 실행 직후 조작', '',
          '새 Chrome 프로필에서 로딩 안내가 사라질 때까지 걸린 시간과 이후 산책, 대화, 정면 시점 전환, '
          '11m 완주 대사까지의 성능을 나눠 기록했습니다. 동작 줄이기를 켜면 P를 눌러 산책을 시작합니다.', '',
          '|시작 방식|로딩 안내 종료|평균 FPS|p95|최장 프레임|100ms 초과|',
          '|---|---:|---:|---:|---:|---:|', *starts,
          '', '## 배포 자료 대조', '', '15초 세로 영상과 60초 편집본은 위 실행판으로 촬영했습니다. '
          '홍보 묶음에는 앞서 촬영한 버전의 장면도 있습니다.', '',
          '[세로 영상](./marketing/gangnam/walk.mp4) · [편집본](./marketing/gangnam/stories.mp4) · '
          '[산책 친구 찾기](./marketing/gangnam/11m.html) · [소개 문구와 활용안](./marketing/gangnam/launch-plan.md)', '',
          '실행 파일의 SHA-256은 `' + build + '`입니다.', '']
press = Path('marketing/gangnam')
for photo, item in [('day-four', 'greetings'), ('night-split', 'greetings-night')]:
    check(sha(Path('tools/greetings/offline', photo + '.jpg')) ==
          sha(press / 'images' / (item + '.jpg')), photo)
for folder in ['company/reel', 'stories']:
    rec = json.loads(data(Path('tools') / folder / 'recording.json'))
    check(rec['game'] == build, folder)
    hashes = rec.get('hashes') or {'walk.mp4': rec['mp4'], 'walk-cover.jpg': rec['poster']}
    for name, expected in hashes.items():
        check(expected == sha(press / name), name)
for name, label in [('web-preview', '웹 체험판'), ('press-kit', '홍보 자료')]:
    path = Path('release', 'gangnam-city-' + name + '.zip')
    digest = sha(path)
    check(data(str(path) + '.sha256').split() == [digest, path.name], path)
    with zipfile.ZipFile(path) as archive:
        members = archive.namelist()
        check('index.html' in members and len(set(members)) == len(members), path)
        for item in members:
            src = (press if name == 'press-kit' else Path('dist')) / item
            if item == 'RELEASE.md':
                src = Path(item)
            with archive.open(item) as stream:
                check(hashlib.file_digest(stream, 'sha256').hexdigest() == sha(src), src)
    lines += [f'- [{label}](./{path.as_posix()}) {len(members)}개 파일 · [SHA-256](./{path.as_posix()}.sha256)']
ziprun = Path('tools/five-walks/zip')
static = json.loads(data(ziprun / 'static.json'))
check(static['zip'] == sha(Path('release/gangnam-city-web-preview.zip')), '새 ZIP 플레이 필요')
for name in ['directions.json', 'five.jpg', 'restored.jpg']:
    check(sha(ziprun / name) == static[name], name)
lines += ['', '웹 ZIP은 새 폴더에 풀어 이 PC에서만 접속되는 Python 정적 서버로 실행했습니다. '
          f'게임이 요청한 파일 {len(static["files"])}종을 확인하고 다섯 인물과의 산책, 새로고침, 사진 저장, '
          '기록 초기화를 다시 검사했습니다. [웹에서 복원한 수첩](./tools/five-walks/zip/restored.jpg) · '
          '[서버 검사 기록](./tools/five-walks/zip/static.json)']
lines += ['', '## 공개 전 확인', '',
          '현재는 강남역 주변을 재구성한 싱글 플레이 체험판입니다. 인물은 모두 창작했습니다. '
          '터치 화면은 Chrome 에뮬레이션에서 검사했습니다. 실물 휴대전화의 성능과 저장, '
          '공개 서버의 압축과 캐시, 플랫폼별 심사 요건과 에셋 표기는 공개 전에 별도로 확인해야 합니다. '
          '포함된 자료는 로컬 검토용이며 외부 게시나 광고 집행은 하지 않았습니다.', '']
page = '\n'.join(lines)
for source, doc in [(output, page), (Path('README.md'), data('README.md')),
                    (press / 'launch-plan.md', data(press / 'launch-plan.md'))]:
    for href in re.findall(r'\]\((\./[^)]+)\)', doc):
        check((source.parent / unquote(href)).is_file(), href)
output.write_text(page, encoding='utf8')
print('PASS', build[:12], 'five walks x 2, live timings, recordings and both ZIPs')
