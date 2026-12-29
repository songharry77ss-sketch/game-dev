# 새 PC에서 이어하기

## 처음 한 번

- Git과 Node.js 24를 설치하세요. 원래 개발 PC는 Windows x64, Node.js 24.20.0과 npm 11.21.1을 사용했습니다.
- 터미널에서 아래 명령을 차례로 실행합니다. 두 번째 컴퓨터에서 소스 변경을 올리려면 저장소에 쓰기 권한이 있는 계정으로 GitHub에 로그인하세요.

```sh
git clone https://github.com/songharry77ss-sketch/game-dev.git
cd game-dev
node setup.mjs
```

Windows에서 이미 저장소를 복제했으면 game-dev 안의 **개발 준비.cmd**만 실행해도 됩니다. 이 스크립트는 루트, Aether, Ithaca에서 npm ci를 실행하고 네 게임을 빌드합니다. 재실행하면 설치한 패키지와 생성된 HTML이 갱신됩니다. 게임을 고칠 때는 각 폴더의 소스를 편집하세요.

Codex에서는 **game-dev 폴더 전체**를 열고 아래 문장에서 게임과 작업을 바꿔 요청하세요.

> 새 PC에서 이어서 개발할 거야. 루트의 ‘새 PC에서 이어하기.md’와 Glassroom/tools/개발.md를 읽고, 미라의 현재 걷기와 대기 동작을 확인해 줘. 다른 게임은 그대로 두고 미라만 작업해 줘.

## 무엇을 열면 되나요?

다음 명령은 각 항목의 작업 폴더에서 실행합니다. Windows PowerShell에서 npm 실행이 차단되면 npm.cmd를 쓰세요.

### 강남 시티

- 저장소 루트가 강남 시티의 프로젝트입니다. [README.md](README.md), [RELEASE.md](RELEASE.md), src, public, server.mjs, tests, tools를 확인합니다.
- `npm run dev`로 개발하고 `npm test`로 검사합니다. `npm run portable`은 dist와 강남 드라이브.html을 만듭니다.
- [지도 및 에셋 고지](public/notices.txt)를 유지하세요. 이미 변환한 public/seoul.json을 사용하므로 일반 개발에 원본 지도는 필요 없습니다. 다시 만들 때는 tools/prepare.py에 적힌 출처에서 원본을 받아 tools/gangnam.json에 두고 Python과 Shapely 2를 사용합니다.

### 에테르 섬

- [Aether/이어하기.md](Aether/이어하기.md), [AI 주민 안내](Aether/AI%20주민%20안내.md), src, public, tests, tools가 주요 작업 대상입니다.
- Aether에서 `npm run dev`, `npm test`, `npm run build`를 사용하세요. 빌드는 dist와 에테르 섬.html을 만듭니다. HTML만 열어도 기본 주민 시뮬레이션을 사용할 수 있습니다.
- Windows x64에서 로컬 AI를 쓰려면 **Aether 폴더에서** `node tools/setup-local-ai.mjs`를 실행하세요. 원본 배포처에서 [Gemma 모델](https://huggingface.co/unsloth/gemma-4-E2B-it-GGUF)과 [llama.cpp](https://github.com/ggml-org/llama.cpp/releases/tag/b13747)를 약 3.1GB 내려받아 SHA-256을 검사합니다. 끝나면 **AI 주민과 시작.cmd**를 엽니다. 신뢰하는 개인 네트워크에서 사용하세요.
- 선택 사항으로 [Qwen](https://huggingface.co/unsloth/Qwen3.5-2B-GGUF)을 쓰려면 `node tools/setup-local-ai.mjs qwen`으로 약 1.3GB를 추가로 받고 환경 변수 AETHER_MODEL을 qwen으로 설정합니다.
- 기존 섬의 플레이 기록은 원래 기기에서 설정 → 파일로 저장한 JSON을 새 기기에서 불러옵니다. [기기를 바꿀 때](Aether/기기를%20바꿀%20때.md)를 참고하세요.

### 이타카로의 귀환

- Unity판을 수정하려면 Unity Hub에서 **Ithaca/Unity**를 로컬 프로젝트로 추가하고 에디터 **6000.7.1f1**을 사용하세요. Assets와 .meta, Packages, ProjectSettings를 함께 보관하세요. 첫 실행에서 패키지를 내려받고 Library를 생성합니다.
- [Unity 설명서](Ithaca/Unity/README.md)와 [제작 방향](Ithaca/Design/Plan.md)을 확인하세요. 시작점은 Unity/Assets/Scripts/Prologue.cs입니다.
- 웹판은 Ithaca에서 Arena를 수정합니다. `npm test`와 `npm run build`로 Troy-3D.html을 만들고 확인합니다. 초기 2D판은 `node Preview/pack.mjs`로 Ithaca.html을 만듭니다.

### MIRA · 유리 너머의 미라

- [개발 안내](Glassroom/tools/개발.md)와 [데스크톱 설명서](Glassroom/desktop/README.md)를 확인하세요. Glassroom 안의 src, assets, art, desktop/src가 작업 대상입니다.
- Glassroom에서 `node tools/build.mjs`를 실행하면 걷기, 잡기, 던지기와 여러 대기 동작을 담은 MIRA.html이 갱신됩니다. Edge가 있는 Windows에서는 `node tools/life.mjs`로 행동을 검사할 수 있습니다.
- Windows x64에서 투명한 캐릭터 창을 쓰려면 WebView2와 .NET Framework가 필요합니다. **Glassroom/desktop**에서 PowerShell로 `./src/build.ps1`을 실행해 MIRA Desktop.exe와 DLL을 만드세요. 처음 빌드할 때 NuGet에서 SDK를 받습니다. 상위 폴더에 MIRA.html이 있어야 합니다. 앱 종료는 Esc 또는 ×입니다. Mac에서는 웹 버전을 사용하세요.

## 컴퓨터를 바꿀 때마다

1. 새로 작업할 컴퓨터에서 편집을 시작하기 전에 `git status`로 남은 작업을 확인한 다음 `git pull --ff-only`를 실행합니다. 의존성이 바뀌었거나 실행용 HTML을 갱신하려면 `node setup.mjs`를 다시 실행하세요.
2. 작업 후 `git status`로 확인하고 `git add` 뒤에 수정한 파일 경로를 지정하세요. `git diff --cached --stat`으로 올릴 목록을 검토한 뒤 `git commit -m "미라 걷기 개선"`처럼 이번 작업을 설명하고 `git push`로 올립니다.
3. 같은 파일을 두 컴퓨터에서 동시에 고치지 않는 편이 좋습니다. 충돌이 나면 강제 푸시하지 말고 변경 내용을 먼저 확인하세요.

**공개 저장소입니다.** 개인 파일, 비밀 키, 게임 저장 기록, 원본 지도, 브라우저 프로필, AI 실행 파일과 모델은 올리지 마세요. Codex 대화와 PC별 프로그램 설정은 복제되지 않습니다. 과거 빌드, 홍보물과 촬영용 자료는 별도 보관한 로컬 이전본에 있습니다. 기존 문서에 이런 자료로 연결되는 링크가 일부 남아 있습니다.
