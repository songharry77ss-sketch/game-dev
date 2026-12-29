# 네 게임 개발실

강남 시티, 에테르 섬, 이타카로의 귀환, MIRA를 함께 편집할 수 있는 개발 저장소입니다. 강남 시티는 저장소 루트에 있고 나머지 게임은 각각 독립된 하위 폴더에 있습니다.

## 새 컴퓨터에서 처음 열기

[Git](https://git-scm.com/downloads)과 [Node.js 24](https://nodejs.org/)를 준비하고 원하는 상위 폴더에서 다음 명령을 실행하세요. 인터넷 연결이 필요합니다.

```sh
git clone https://github.com/songharry77ss-sketch/game-dev.git
cd game-dev
node setup.mjs
```

Windows에서는 복제한 폴더 안에서 **개발 준비.cmd**를 더블클릭해도 됩니다. 설치와 네 게임의 웹 빌드가 끝나면 Codex에서 **game-dev 폴더 전체**를 열어 주세요.

| 게임 | 수정할 폴더 | 준비가 끝나면 열 파일 |
|---|---|---|
| 강남 시티 | [src](../src), [public](../public) | 강남 드라이브.html |
| 에테르 섬 | [Aether](../Aether) | Aether/에테르 섬.html |
| 이타카로의 귀환 | [Ithaca/Arena](../Ithaca/Arena), [Ithaca/Unity](../Ithaca/Unity) | Ithaca/Troy-3D.html |
| 유리 너머의 미라 | [Glassroom](../Glassroom) | Glassroom/MIRA.html |

[새 PC에서 이어하기](../새%20PC에서%20이어하기.md)에 Unity 에디터 버전, 미라의 Windows 데스크톱 앱 빌드, 에테르 섬의 로컬 AI 설치, 두 컴퓨터 사이의 변경 사항 동기화 방법을 정리했습니다.

공개 소스에는 플레이 기록, 사용자 프로필, 작업용 영상, 이전 배포 묶음, AI 모델과 게임 실행 파일을 포함하지 않습니다. 사용한 지도, 글꼴, 패키지와 에셋의 표시 및 이용 조건은 각 프로젝트의 고지 문서를 확인하세요.
