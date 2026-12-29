"""Bundle and verify only the selected local press assets."""
from pathlib import Path
from html import escape
import hashlib
import base64
import json
import re
import zipfile

root = Path(__file__).resolve().parent.parent
src = root / 'marketing' / 'gangnam'
files = ['index.html', 'walk.mp4', 'walk-cover.jpg', 'walk.ko.srt',
         'stories.mp4', 'stories-cover.jpg', 'stories.ko.srt', 'studio.mp4', 'studio-cover.jpg',
         'exit11-cover.jpg', 'exit11-short.mp4', 'gangnam-city-trailer.mp4',
         'relay.mp4', 'relay-cover.jpg', 'photo-reel.mp4', 'photo-cover.jpg',
         'leaves.mp4', 'leaves-cover.jpg']
files += ['11m.html','earned-pass.jpg','fortune-guide.jpg']+['cards/'+key+'.jpg' for key in ['manbok','fortune','streamer','yeoul','danbi']]
files += ['images/' + name for name in (
    'after-dark.jpg', 'approach.jpg', 'canopy.jpg', 'evening.jpg',
    'danbi.jpg', 'exit11.jpg', 'flute.jpg', 'g.svg', 'sidewalk.jpg', 'trial.jpg', 'challenge.jpg', 'time-split.jpg',
    'street-beat.jpg', 'first-show.jpg', 'greetings.jpg', 'greetings-night.jpg',
    'bus.jpg', 'companions.jpg', 'twilight.jpg', 'walk-yeoul.jpg', 'walk-manbok.jpg')]
page = (src/'index.html').read_text(encoding='utf-8')
page = page.replace("const type=key.endsWith('.txt')?", "const type=key.endsWith('.srt')?'application/x-subrip;charset=utf-8':key.endsWith('.txt')?")
posts = [('커뮤니티 · 완주 사진 챌린지','time-attack'), ('인스타그램 · 여울의 첫 공연','yeoul'),
         ('인스타그램 · 낮과 밤','time-split'),
         ('유튜브 쇼츠 · 사진 모드','photo-short'),
         ('유튜브 쇼츠 · 5인 릴레이','relay'), ('유튜브 쇼츠 · 강남 상공','youtube-shorts'), ('인스타그램 릴스','instagram-reels'),
         ('틱톡','tiktok'), ('유튜브 예고편','youtube-trailer'), ('커뮤니티','community'),
         ('인스타그램 릴스 · 발끝의 낙엽','leaves'),
         ('인스타그램 스토리 · 여기 봐요!','greeting'),
         ('유튜브 · 11번 출구 사진관','studio'),
         ('인스타그램 · 같이 걷기','companions'),
         ('인스타그램 릴스 · 여울과 같이 걷기','walk'),
         ('유튜브 · 11번 출구에서 11m','stories'),
         ('커뮤니티 · 11m 산책 친구 찾기','match'),
         ('커뮤니티·인스타그램 · 11번 출구에서 도사 찾기','fortune')]
files += ['text/' + path + '.txt' for _,path in posts]

# The featured portrait and three widescreen rows precede the four short clips.
layout = '''<style id="press-film-layout">
#films .film-note{color:#d5dbe8;font-size:15px;line-height:1.6;text-align:right;max-width:40em;text-wrap:balance}
#films .film-note b{display:block;font-size:14px;color:var(--yellow);margin-bottom:3px}
#films .movies{grid-template-columns:repeat(4,minmax(0,1fr));gap:36px clamp(18px,1.9vw,28px)}
#films .landscape{grid-column:1/-1;display:grid;align-items:center;grid-template-columns:minmax(0,1.8fr) minmax(0,1fr);gap:clamp(24px,4vw,60px);padding-bottom:36px;border-bottom:1px solid #ffffff32}
#films .landscape video{aspect-ratio:16/9;min-width:0}
#films .landscape figcaption{margin:0}
#films .landscape strong{font-size:clamp(22px,2.1vw,30px)}
#films .landscape p{font-size:16px;max-width:28em}
#films .movies video{height:auto;max-height:none;background:#080b10}
#films .portrait{display:flex;flex-direction:column;align-items:stretch;align-self:stretch;gap:0;border:0;padding:0}
#films .portrait video{flex:none;aspect-ratio:9/16}
#films .portrait figcaption{display:flex;flex:1;flex-direction:column}
#films .portrait strong{font-size:clamp(19px,1.5vw,22px);line-height:1.45}
#films .portrait p{font-size:15px;line-height:1.65}
#films .movies p:first-of-type{font-size:14px;color:#aeb8cb;letter-spacing:0;font-variant-numeric:tabular-nums}
#films .portrait p+p{margin:0 0 10px}
#films .movie-title{display:flex;align-items:center;flex-wrap:wrap;gap:4px 10px}
#films .movie-title span{font-size:12px;line-height:1.6;color:var(--ink);background:var(--yellow);font-weight:bold;padding-inline:7px;border-radius:3px}
#films .portrait .files{margin-top:auto;flex-flow:row wrap;gap:0 14px;align-items:center}
#films .files .link{color:#f8f9fb}
#films .files .link:hover,#films .files svg{color:var(--yellow)}
#films .portrait .link{font-size:14px;gap:6px}
.reel-link{display:flex;align-items:center;gap:14px;margin-top:16px;color:var(--blue);font-size:14px;font-weight:bold}
.reel-link img{width:72px;height:auto;border-radius:5px}
.reel-link:hover{text-decoration:underline}
.fortune-guide{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;max-width:300px}
.fortune-guide img{width:100%;aspect-ratio:9/16}
.post-assets{width:min(400px,41vw);flex:none}
.studio-link img,.stories-link img{width:min(40%,148px);aspect-ratio:16/9}
.greeting-note{margin:18px 0 10px;color:var(--muted);font-size:14px}
.greeting-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(10px,1.3vw,16px)}
.greeting-file{grid-template-columns:minmax(0,1fr);max-width:none;gap:8px;margin:0}
.greeting-file img{aspect-ratio:9/16;object-fit:contain}
.greeting-file small{display:block;color:var(--muted);font-size:12px;font-weight:400;letter-spacing:0}
@media(max-width:1260px){
  #films .portrait .link{font-size:13px;gap:5px}
  #films .portrait .files{gap:0 10px}
}
@media(max-width:1129px){
  #films .movies{grid-template-columns:repeat(2,minmax(0,1fr))}
  #films .landscape{grid-template-columns:minmax(0,1.55fr) minmax(0,1fr)}
}
@media(max-width:910px){
  #films .row{flex-direction:column;align-items:flex-start;gap:13px}
  #films .film-note{text-align:left;font-size:14px}
  #films .landscape{display:block;padding-bottom:26px}
  #films .landscape figcaption{margin-top:14px}
  #films .landscape p{max-width:none}
  #films .movies{row-gap:26px}
  .post-assets{width:min(440px,100%)}
}
@media(max-width:640px){
  #films .movies{grid-template-columns:minmax(0,1fr)}
  #films .portrait{display:grid;grid-template-columns:minmax(0,47%) minmax(0,1fr);gap:18px;align-items:center}
  #films .portrait figcaption{margin:0}
  #films .portrait+.portrait{border-top:1px solid #ffffff32;padding-top:26px}
}
@media(max-width:520px){
  #films .portrait{display:block}
  #films .portrait video{width:min(100%,max(270px,44svh));margin-inline:auto}
  #films .portrait figcaption{margin-top:14px}
  #films .portrait .files{gap:0 18px}
  #films .portrait .link{font-size:14px}
}
#films .walk-feature{grid-column:1/-1;display:grid;grid-template-columns:clamp(196px,min(33%,45svh),360px) minmax(0,510px);gap:clamp(20px,5vw,78px);align-items:center;justify-content:center;padding-bottom:36px;border-bottom:1px solid #ffffff32}
#films .walk-feature figcaption{display:block;margin:0;min-width:0}
#films .walk-feature strong{font-size:clamp(23px,3vw,40px);line-height:1.32}
#films .walk-feature p+p{font-size:clamp(15px,1.35vw,18px);margin:16px 0;max-width:27em;text-wrap:pretty}
#films .walk-feature .files{gap:0 18px}
#films .walk-feature .link{font-size:14px}
#films .stories-feature .walk-keys,#films .stories-feature .files{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:12px}
#films .stories-feature .files{row-gap:0;border-top:1px solid #ffffff32;padding-top:6px}
#films .stories-feature .link{justify-content:flex-start}
#films .story-jump{font-size:14px;color:var(--yellow)}
#films .story-jump:hover{text-decoration:underline}
.story-photos{display:grid;grid-template-columns:minmax(0,3.85fr) minmax(0,1fr);gap:14px;align-items:start}
.story-photos .finish-file{grid-template-columns:minmax(0,1fr);min-width:0;max-width:none;margin:0;gap:8px}
.story-photos small{display:block;font-size:12px;font-weight:400;letter-spacing:0;color:var(--muted)}
@media(max-width:440px){
  .story-photos{grid-template-columns:minmax(0,1fr)}
  .story-photos a:last-child{grid-template-columns:45% minmax(0,1fr);align-items:center;gap:16px}
}
.walk-keys{display:flex;flex-wrap:wrap;gap:10px 22px;list-style:none;padding:0;margin:20px 0 14px}
.walk-keys li{display:flex;align-items:center;gap:7px;font-size:14px;color:#e1e6ef}
.walk-keys kbd{display:grid;place-items:center;width:26px;height:26px;border:1px solid #ffffff50;border-radius:6px;font:700 14px/1 Consolas,monospace;color:var(--yellow)}
@media(max-width:980px){
  .walk-keys{display:grid;grid-template-columns:repeat(2,max-content);gap:8px 18px;margin:14px 0 10px}
  #films .walk-feature{padding-bottom:26px}
  #films .walk-feature .files{gap:0 12px}
}
@media(min-width:521px) and (max-height:420px){
  #films .walk-feature{grid-template-columns:clamp(164px,49svh,196px) minmax(0,510px)}
}
@media(max-width:520px){
  #films .walk-feature{display:block}
  #films .walk-feature video{width:min(100%,max(210px,44svh));margin-inline:auto}
  #films .walk-feature figcaption{margin-top:16px}
}
</style>
'''
page = re.sub(r'<style id="press-film-layout">.*?</style>\n?', '', page, flags=re.S)
page = page.replace('</head>', layout+'</head>', 1)
page = page.replace('<p class="intro-copy">게시글을 복사하거나 텍스트 파일로 저장할 수 있습니다.</p>',
                    '<a class="btn" href="11m.html">11m 산책 친구 찾기 ↗</a>',1)
# The hero's trailer button still plays the trailer.
page = page.replace('<a href="#films" class="btn" id="watch">',
                    '<a href="#trailer" class="btn" id="watch">', 1)

start = page.index('      <div class="row">', page.index('id="films"'))
end = page.index('  </section>', start)
figures = re.findall(r'        <figure\b.*?</figure>', page[start:end], flags=re.S)
cards = {re.search(r'<video\b[^>]*\bid="([^"]+)"', figure)[1]: figure for figure in figures}
order = ('walk', 'stories', 'studio', 'trailer', 'leaves', 'photo-short', 'relay', 'short')
assert len(cards)==len(figures) and not set(cards).difference(order)
cards['trailer'] = cards['trailer'].replace('<figure>', '<figure class="landscape">', 1)
for key in cards:
    cards[key] = cards[key].replace('<span>최신</span>', '')
cards['walk'] = '''        <figure class="portrait walk-feature">
          <video id="walk" controls playsinline preload="metadata" poster="walk-cover.jpg" src="walk.mp4" aria-label="여울과 같이 걷기"></video>
          <figcaption>
            <div class="movie-title"><strong>여울과 같이 걷기</strong></div>
            <p>15초 · 1080 × 1920 · 24fps · 무음</p>
            <p>11번 출구 앞에서 여울에게 말을 걸고 처음으로 나란히 걷습니다. 강남대로에 밤이 내릴 때까지 두 사람의 발걸음을 따라가 보세요.</p>
            <ol class="walk-keys" aria-label="게임 조작 순서">
              <li><kbd>W</kbd>다가가기</li><li><kbd>E</kbd>대화하기</li>
              <li><kbd>Q</kbd>같이 걷기</li><li><kbd>C</kbd>정면 시점</li><li><kbd>N</kbd>밤으로</li>
            </ol>
            <div class="files">
              <a class="link" href="walk.mp4" aria-label="여울과 같이 걷기 세로 영상 MP4" download><svg aria-hidden="true"><use href="#save"/></svg>세로 영상 MP4</a>
              <a class="link" href="walk-cover.jpg" aria-label="여울과 같이 걷기 표지 JPG 저장" download><svg aria-hidden="true"><use href="#save"/></svg>표지 JPG</a>
              <a class="link" href="text/walk.txt" aria-label="여울과 같이 걷기 릴스 문구 TXT 저장" download><svg aria-hidden="true"><use href="#save"/></svg>릴스 문구 TXT</a>
              <a class="link" href="walk.ko.srt" aria-label="여울과 같이 걷기 한국어 자막 SRT 저장" download><svg aria-hidden="true"><use href="#save"/></svg>한국어 자막 SRT</a>
            </div>
          </figcaption>
        </figure>'''
cards['stories'] = '''        <figure class="landscape stories-feature">
          <video id="stories" controls playsinline preload="metadata" poster="stories-cover.jpg" src="stories.mp4" aria-label="11번 출구에서 11m"></video>
          <figcaption>
            <div class="movie-title"><strong>11번 출구에서 11m</strong><span>최신</span></div>
            <p>60초 · 1920 × 1080 · 24fps · 게임 효과음</p>
            <p>여울과 만복을 차례로 만나 인도를 11m씩 걷습니다. 두 사람이 들려준 이야기를 수첩에서 확인하고 낮과 밤이 담긴 대사 사진을 저장합니다.</p>
            <ol class="walk-keys" aria-label="동행과 사진 조작 순서">
              <li><kbd>E</kbd>가까이서 대화</li><li><kbd>Q</kbd>같이 걷기</li>
              <li><kbd>C</kbd>정면 시점</li><li><kbd>K</kbd>대사 사진</li>
            </ol>
            <div class="files">
              <a class="link" href="stories.mp4" aria-label="11번 출구에서 11m 가로 영상 MP4 저장" download><svg aria-hidden="true"><use href="#save"/></svg>가로 영상 MP4</a>
              <a class="link" href="stories-cover.jpg" aria-label="11번 출구에서 11m 표지 JPG 저장" download><svg aria-hidden="true"><use href="#save"/></svg>표지 JPG</a>
              <a class="link" href="text/stories.txt" aria-label="11번 출구에서 11m 유튜브 문구 TXT 저장" download><svg aria-hidden="true"><use href="#save"/></svg>유튜브 문구 TXT</a>
              <a class="link" href="stories.ko.srt" aria-label="11번 출구에서 11m 한국어 자막 SRT 저장" download><svg aria-hidden="true"><use href="#save"/></svg>한국어 자막 SRT</a>
            </div>
            <a class="link story-jump" href="#stories-post" onclick="document.getElementById('stories-post').open=true">대사 사진 2장과 게시글 보기 <span aria-hidden="true">↓</span></a>
          </figcaption>
        </figure>'''
cards['studio'] = '''        <figure class="landscape">
          <video id="studio" controls playsinline preload="metadata" poster="studio-cover.jpg" src="studio.mp4" aria-label="11번 출구 사진관"></video>
          <figcaption>
            <div class="movie-title"><strong>11번 출구 사진관</strong></div>
            <p>24초 · 1920 × 1080 · 24fps · 무음</p>
            <p>산책 중 Q로 인사를 건네고 카메라를 엽니다. ‘산책 네 컷’에서 낮과 밤을 골라 사진을 저장합니다.</p>
            <div class="files">
              <a class="link" href="studio.mp4" aria-label="11번 출구 사진관 가로 영상 MP4" download><svg aria-hidden="true"><use href="#save"/></svg>가로 영상 MP4</a>
              <a class="link" href="studio-cover.jpg" aria-label="11번 출구 사진관 표지 JPG 저장" download><svg aria-hidden="true"><use href="#save"/></svg>표지 JPG</a>
            </div>
          </figcaption>
        </figure>'''
page = page[:start] + '''      <div class="row">
        <div><p lang="en">VIDEO</p><h2 id="movie-heading">체험판 영상</h2></div>
        <p class="film-note"><b>가로 3편 · 세로 5편</b>‘11번 출구에서 11m’는 동행 대사와 게임 효과음을 담았습니다. ‘여울과 같이 걷기’는 동행 정면 시점을 같은 체험판에서 세로로 촬영한 무음 영상입니다. ‘11번 출구 사진관’은 산책 네 컷을 추가한 버전에서 촬영했습니다. 나머지 다섯 편은 이전 빌드에서 녹화했습니다.</p>
      </div>
      <div class="movies">
''' + '\n'.join(cards[key] for key in order) + '''
      </div>
    </div>
''' + page[end:]

start=page.index('    <details open>',page.index('id="posts"'))
end=page.index('  </section>',start)
items=[]
for i,(name,path) in enumerate(posts,1):
    copy=escape((src/'text'/(path+'.txt')).read_text(encoding='utf-8').strip(),quote=False)
    assert 'https://www.openstreetmap.org/copyright' in copy, path
    image = '''<a class="finish-file" href="images/challenge.jpg" download>
            <img src="images/challenge.jpg" width="1920" height="1080" alt="게임에서 저장한 강남대로 타임 어택 1분 26초 67 완주 사진">
            완주 사진 저장 · 1920 × 1080
          </a>''' if path=='time-attack' else ''
    if path=='time-split':
        image = '''<a class="finish-file split-file" href="images/time-split.jpg" download>
            <img src="images/time-split.jpg" width="1920" height="1080" alt="강남역 11번 출구를 지나는 만복과 여울은 햇빛 속에, 단비는 밤거리 불빛 속에 보이는 게임 사진">
            낮과 밤 사진 저장 · 1920 × 1080
          </a>'''
    if path=='yeoul':
        image = '''<div class="photo-pair">
          <a class="finish-file quote-file" href="images/street-beat.jpg" download>
            <img src="images/street-beat.jpg" width="1440" height="810" alt="낮의 강남역에서 횡단보도 신호음 얘기를 하는 여울">
            낮 사진 저장 · 1440 × 810
          </a>
          <a class="finish-file quote-file" href="images/first-show.jpg" download>
            <img src="images/first-show.jpg" width="1080" height="1920" alt="밤의 강남역에서 첫 공연을 앞두고 속마음을 꺼내는 여울">
            밤 사진 저장 · 1080 × 1920
          </a>
        </div>'''
    if path=='greeting':
        image = '''<p class="greeting-note">게임에서 바로 저장한 산책 네 컷 · 9:16</p>
        <div class="greeting-pair">
          <a class="finish-file greeting-file" href="images/greetings.jpg" download>
            <img src="images/greetings.jpg" width="1080" height="1920" alt="햇살 아래 11번 출구에서 손을 흔드는 만복과 여울, 단비의 인사 네 컷">
            <span>낮 네 컷 저장<small>1080 × 1920 · JPG</small></span>
          </a>
          <a class="finish-file greeting-file" href="images/greetings-night.jpg" download>
            <img src="images/greetings-night.jpg" width="1080" height="1920" alt="왼쪽은 낮, 오른쪽은 밤의 강남역에서 손을 흔드는 만복과 여울, 단비의 인사 네 컷">
            <span>낮과 밤 저장<small>1080 × 1920 · JPG</small></span>
          </a>
        </div>'''
    if path=='companions':
        image = '''<a class="finish-file companion-file" href="images/bus.jpg" download>
            <img src="images/bus.jpg" width="1920" height="1080" alt="파란 버스와 주황색 택시가 지나는 11번 출구 앞의 만복, 여울, 단비">
            1장 · 11번 출구 앞에서 만난 세 사람
          </a>
          <a class="finish-file companion-file" href="images/companions.jpg" download>
            <img src="images/companions.jpg" width="1920" height="1080" alt="강남대로의 노란 점자블록 양쪽에서 나란히 걷는 여울과 주인공의 뒷모습">
            2장 · 여울과 같이 걷기
          </a>
          <a class="finish-file companion-file" href="images/twilight.jpg" download>
            <img src="images/twilight.jpg" width="1920" height="1080" alt="서로를 바라보는 주인공과 여울을 한 화면에서 낮과 밤으로 나눈 게임 속 여행 사진">
            3장 · 낮과 밤 사이
          </a>'''
    if path=='walk':
        image = '''<a class="reel-link walk-link" href="#walk">
            <img src="walk-cover.jpg" width="1080" height="1920" alt="">
            <span>여울과 같이 걷기 영상 보기 · 15초</span>
          </a>'''
    if path=='stories':
        image = '''<a class="reel-link stories-link" href="#stories">
            <img src="stories-cover.jpg" width="1920" height="1080" alt="">
            <span>11번 출구에서 11m 영상 보기 · 60초</span>
          </a>
          <p class="greeting-note">게임에서 저장한 낮과 밤 대사 사진 · JPG</p>
          <div class="story-photos">
            <a class="finish-file" href="images/walk-yeoul.jpg" download>
              <img src="images/walk-yeoul.jpg" width="1920" height="1080" alt="여울과 11m를 함께 걸은 뒤 대사를 담은 강남역의 낮과 밤 가로 사진">
              <span>여울 사진 저장<small>1920 × 1080</small></span>
            </a>
            <a class="finish-file" href="images/walk-manbok.jpg" download>
              <img src="images/walk-manbok.jpg" width="682" height="1477" alt="만복과 11m를 함께 걸은 뒤 대사를 담은 강남역의 낮과 밤 세로 사진">
              <span>만복 사진 저장<small>682 × 1477</small></span>
            </a>
          </div>'''
    if path=='stories':
        image += '''<a class="reel-link" href="earned-pass.jpg" download>
            <img src="earned-pass.jpg" width="1080" height="1920" alt="강남역에서 11m를 걸으며 얻은 만복과 여울의 산책 이야기">
            <span>두 사람과 걸은 수첩 저장 · 1080 × 1920 JPG</span>
          </a>'''
    if path=='studio':
        image = '''<a class="reel-link studio-link" href="#studio">
            <img src="studio-cover.jpg" width="1920" height="1080" alt="">
            <span>11번 출구 사진관 영상 보기 · 24초</span>
          </a>'''
    if path=='leaves':
        image = '''<a class="reel-link" href="#leaves">
            <img src="leaves-cover.jpg" width="1080" height="1920" alt="">
            발끝의 낙엽 영상 보기 · 12초
          </a>'''
    if path=='match':
        image = '''<a class="reel-link" href="11m.html"><img src="cards/yeoul.jpg" width="1080" height="1920" alt="">산책 친구 찾기 열기 · 세 가지 질문</a>
        <div class="files">'''+''.join(f'<a class="link" href="cards/{key}.jpg" download>{label} JPG</a>'
        for key,label in [('manbok','만복'),('fortune','도사'),('streamer','라이버'),('yeoul','여울'),('danbi','단비')])+'''</div>'''
    if path=='fortune':
        image = '''<a class="reel-link fortune-guide" href="fortune-guide.jpg" download>
            <img src="fortune-guide.jpg" width="1080" height="1920" alt="강남역 11번 출구에서 화단 옆 고리를 지나 오늘의 도사와 11m를 걷는 게임 공략">
            <span>도사 찾기 공략 저장 · 1080 × 1920 JPG</span>
          </a>'''
    assets = ' class="post-assets"' if path in ('greeting','studio','companions','walk','stories','match','fortune') else ''
    target = ' id="stories-post"' if path=='stories' else ''
    items.append(f'''    <details{' open' if i==1 else ''}{target}>
      <summary><span class="kicker">{i:02}</span>{name}<svg aria-hidden="true"><use href="#plus"/></svg></summary>
      <div class="content">
        <p class="post" tabindex="0" aria-label="{name} 게시글">{copy}</p>
        <div{assets}><div class="controls">
          <button class="btn copy" aria-label="{name} 게시글 복사"><svg aria-hidden="true"><use href="#copy"/></svg>게시글 복사</button>
          <a class="link text-link" aria-label="{name} 텍스트 파일 저장" href="text/{path}.txt" download><svg aria-hidden="true"><use href="#save"/></svg>TXT 저장</a>
        </div>{image}</div>
      </div>
    </details>
''')
page=page[:start]+''.join(items)+page[end:]
cache={name:base64.b64encode((src/name).read_bytes()).decode('ascii')
       for name in files if name.endswith(('.txt','.jpg','.srt'))}
marker='<script type="application/json" id="pressFiles">'
first=page.index(marker)+len(marker)
last=page.index('</script>',first)
page=page[:first]+json.dumps(cache,separators=(',',':'))+page[last:]
for ref in re.findall(r'(?:src|href|poster)="([^"]+)"',page):
    if not ref.startswith(('#','data:')):
        assert ref in files, ref
for name in files:
    assert (src/name).is_file() and (src/name).stat().st_size>0, name
(src/'index.html').write_text(page,encoding='utf-8')

out = root / 'release' / 'gangnam-city-press-kit.zip'
temp = out.with_suffix('.zip.tmp')
with zipfile.ZipFile(temp,'w',zipfile.ZIP_STORED) as archive:
    for f in files:
        asset=src/f
        assert asset.resolve().is_relative_to(src.resolve()) and asset.stat().st_size>0
        archive.write(asset, f)
with zipfile.ZipFile(temp) as archive:
    assert archive.namelist()==files
    assert archive.testzip() is None
    for f in files:
        assert archive.read(f)==(src/f).read_bytes()
with temp.open('rb') as data:
    digest=hashlib.file_digest(data,'sha256').hexdigest()
temp.replace(out)
out.with_suffix('.zip.sha256').write_text(digest+'  '+out.name+'\n',encoding='ascii')
print(out.name,len(files),'files',out.stat().st_size,'bytes',digest)
