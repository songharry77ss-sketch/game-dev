# 이타카로의 귀환 · 에셋 출처와 배포 점검표

2026년 12월 27일 기준으로 `Ithaca/` 안의 원본, 제작 코드, 패키지 기록과 배포 ZIP의 파일 목록을 대조했다. 아래 경로에서 `Scripts/`와 `Resources/`는 `Unity/Assets/` 아래를 가리킨다. 출처 표기와 사용 경로를 확인했으며 상업 배포 조건은 별도 검토가 필요하다.

## 원본 대조

[원본 파일 목록](Asset-SHA256.csv)에 `Art/`와 `Unity/Assets/`의 이미지, 문양, 표면 데이터 14개 경로와 파일 크기, SHA-256을 기록했다. 내용이 서로 다른 원본은 11개다. 이 중 3장은 원화와 Unity에 넣은 삽화가 동일하다. `Tests/Asset-Check.ps1`이 목록의 변경과 추가 매체를 검사하고 화면 삽화 세 쌍도 별도로 대조한다. 압축 검사 시에도 같은 검사를 실행한다.

이 기록으로 검수한 파일과 동일한지 확인할 수 있다. 제작 과정의 입력 자료와 사용 허락은 별도 증빙이 필요하다. 검사 대상은 스크립트에 열거한 확장자에 한정하며 번들 내부나 외부 라이브러리의 콘텐츠, Unity의 직렬화된 객체는 포함하지 않는다. 자료 교체 시 출처와 배포 조건을 확인한 뒤 PowerShell 7로 `./Tests/Asset-Check.ps1 -WriteInventory`를 실행해 새 목록을 남긴다.

## 작품에 사용한 자료

| 항목 | 프로젝트에서 확인한 근거 |
|---|---|
| 원화 4장 | `Design/Plan.md`에 ImageGen 제작으로 기록됐다. `Preview/pack.mjs`가 `Art/`의 `Shore.png`, `Signal.png`, `Wreck.png`, `Voyage.png`를 초기 2D판에 넣는다. `Scripts/Prologue.cs`가 읽는 `Resources/Stills/`의 세 장은 `Signal.png`를 제외한 동명 원본과 SHA-256이 일치한다. |
| 배경과 재질 5장 | `Resources/`의 `TroySky.png`, `Ilion.png`, `Tactile.png`, `Coast/Cliff.png`, `Coast/Strand.png`를 `Scripts/TroyView.cs`, `Scripts/BeachStage.cs`와 웹의 `Arena/pack.mjs`에서 사용한다. 위 원화 포함 고유 PNG 9장 모두 C2PA 메타데이터에 OpenAI, gpt-image, trainedAlgorithmicMedia가 표시된다. 서명과 입력 자료 이력은 검증하지 않았다. |
| 문양과 서사 | `Design/Plan.md`는 `Art/FleetMark.svg`를 Claude Code로 작성했고 초기 대사는 프로젝트용으로 썼다고 기록한다. 문양은 두 웹판에 포함된다. `Design/References.md`는 게임 설계 참고 기록이다. |
| 3D 형상과 동작 | `Scripts/Crew*.cs`, `BeachStage.cs`, `ChannelRun.cs`, `GalleyRowers.cs`, `RescueRig.cs`와 `MooringCable.cs`에서 인물과 장비, 해안과 선박을 코드로 만든다. `Tests/ForgeWarriors.ps1`과 `Tests/CoastExport.ps1`이 웹용 `Arena/warriorData.mjs`와 `coast-data.mjs`를 만든다. |
| 인물 표면 | 2026년 12월 27일 프로젝트 안에서 `Tests/MarinerSurface.cs`의 수학 함수로 피부 굴곡과 혈색, 수염 자국을 계산했다. 512×512 선형 RGBA 데이터 `Resources/Mariner.bytes`를 `Scripts/TroyView.cs`가 읽어 `Resources/Regalia.shader`에 전달한다. 사진이나 외부 인물 모델은 이 데이터에 쓰이지 않았다. |
| 홍보 영상과 스틸 | `Press/Stills/`에 게임 카메라의 1920×1080 PNG 여섯 장과 JPG 두 장을 담았다. `Press/Studio/Export.cjs`는 실제 게임 화면, 문양, 제목으로 두 장의 표지를 만든다. `Tests/Signal-Short.ps1`은 3D 장면 다섯 구간을 모아 15초 세로 영상으로, `Tests/Beach-Short.ps1`은 전투를 10초 세로 영상으로 편집한다. `Tests/Voyage.ps1`은 게임 속 삽화 장면을 포함해 전투부터 첫 항해까지 기록한다. 영상에는 합성 효과음만 사용한다. 홍보물은 별도 압축으로 보관하고 외부에 게시하지 않았다. |
| 쳐내기 시연 | `Tests/RecordShield.ps1`로 Windows판 숙련 난도에서 60Hz로 녹화했다. `Tests/Parry-Short.ps1`은 첫 교전을 절반 속도로 4초간 보여 준 다음 두 파수병 전투를 실제 속도로 6초간 재생한다. 자막으로 속도를 표시했다. 화면과 효과음의 출처는 같은 실행본이다. 스틸 07·08은 두 번째 쳐내기와 반격이 기록된 구간의 원본 프레임이다. |
| 일곱 물길 시연 | `Tests/Helm-Short.ps1`은 `PrologueFilm.cs`로 자동 조타를 녹화한 항해 구간에서 다몬의 구조가 0회인 연속 900프레임과 같은 구간의 게임 효과음을 사용한다. 세로로 잘라 `Tests/Helm-Short.ass`의 한국어 안내를 입히고 정상 속도로 재생한다. 배에 올라 키를 잡는 인물은 해변에서 사용한 선장 모델에서 무기만 제외한 것이다. |
| 소리와 영상 | `Design/Plan.md`의 무음 기록은 초기 시안에 해당한다. `Scripts/BladeAudio.cs`와 `Arena/foley.mjs`는 타격음·발소리·파도를 합성한다. Windows판은 밧줄과 노 젓기, 선체에 암초가 닿는 소리도 합성한다. `Audio/`와 `Unity/Assets/`에서 별도 녹음·음악 파일은 발견하지 못했다. `Tests/Reel.ps1`과 `Tests/RecordJourney.ps1`은 실행 중인 게임의 카메라와 이벤트에 맞춰 화면과 소리를 기록한다. 구조 직후에는 게임이 표시하는 원화 `Wreck.png`가 포함된다. |
| 글꼴 | `Scripts/Prologue.cs`와 `PrologueMenu.cs`는 맑은 고딕, Apple SD Gothic Neo, Noto Sans CJK KR, Georgia 등 운영체제 글꼴을 요청한다. `Arena/arena.css`와 `Preview/style.css`도 설치 글꼴을 지정한다. 검토한 ZIP 세 개의 파일 목록에는 별도 글꼴 파일이 없다. |

## 홍보 자료 추가 기록

- `Tests/Parry-Loop.ps1`은 숙련 난도 촬영에서 두 번째 파수병의 공격과 반격을 추려 `Press/Ithaca-Parry.gif`로 만든다. 60Hz 촬영의 198~371번 사이에서 매 세 번째 프레임을 남겨 원속도 20 FPS, 2.9초로 반복한다. 소리와 추가 배경은 없다.
- 스틸 09·10은 키보드와 마우스를 가상으로 입력한 Windows 실행 화면이다. 전투 조작과 반격 안내를 포함한다. 홍보용 사진 10장 중 01~08만 화면 안내가 없다.

## 코드와 라이선스 기록

- **연속 베기 안내** — `Press/Studio/Chain-Card.cjs`는 `Design/Reach.png`, `Design/Guide/Chain.png`, `Design/Finisher.png`와 기존 함대 문양을 사용해 1080×1350 이미지를 만든다. 모두 Windows 실행본의 일반 난도에서 가상 마우스로 0.1초 간격으로 세 번 검격을 입력한 장면이다. 가운데 칸은 게임의 입력 표시를 확대했다.

- **화면 안내와 가이드** — `Design/Guide`에 Windows 실행본에서 키보드, 마우스와 게임패드의 가상 입력으로 촬영한 1920×1080 화면 16장을 두었다. 사진에는 실제 uGUI가 표시되며 타이틀의 배경은 기존 원화다. 다몬에게 한 번 답한 화면과 배를 등지고 돌아선 화면도 포함한다. 실행용 ZIP에는 이 사진과 오프라인 `Play-Guide.html`을 함께 담는다. 홍보용 스틸 09·10은 이 중 첫 전투와 두 번째 쳐내기 장면이다. `Press/Studio/Parry-Card.cjs`는 원본 스틸 07·08과 문양으로 1080×1350 반격 가이드를 렌더링한다.

- **Unity** — `Unity/ProjectSettings/ProjectVersion.txt`에 6000.7.1f1, `Unity/Packages/manifest.json`에 URP 17.7.0, Input System 6.7.0, uGUI 2.7.0이 지정됐다. 세 패키지의 `Unity/Library/PackageCache/` 내 `LICENSE.md`에는 Unity Companion License가 표시된다. URP의 `Third Party Notices.md`와 렌더링 코어의 `THIRD PARTY NOTICES.md`는 별도다.
- **웹** — `package.json`에 Three.js 0.188.0, 번들 도구 Rolldown, 테스트 도구 Playwright가 명시돼 있다. `Arena/pack.mjs`가 Three.js의 LICENSE를 삽입하며 현재 `Troy-3D.html`에서 MIT 본문과 저작자 표기를 확인했다.
- **배포 범위** — `Tests/Package.ps1`은 Windows 플레이어와 원본 ZIP을 분리한다. 원본 ZIP에는 `Art/`, `Design/`, 웹판과 소스가 들어간다. 프로젝트 자체의 별도 배포 라이선스는 확인하지 못했다.
- **패키지 고지** — [Unity 패키지 고지 모음](Unity-Package-Notices.txt)은 Windows ZIP의 실행 파일 옆에도 들어간다. `Tests/Package-Notices.ps1`로 프로젝트의 패키지 버전과 로컬 원본을 대조했다. Collections, Input System, Profiling Core, Render Pipelines Core, Universal, Universal Config, Shader Graph, uGUI 8개 패키지의 라이선스와 이 중 2개 패키지의 별도 고지를 모았다. 기본 제공 Burst 2.0.0과 Unity 내장 모듈의 캐시 최상위에는 같은 형식의 별도 고지 파일이 없었다. 이들 구성 요소와 엔진 런타임은 별도 검토 대상이다.

## 정식 배포 전 확인

- [ ] 생성 이미지·문양·대사별 입력 자료, 제작자, 제작일, 이용 조건과 승인 근거를 보관한다. 외부 번역·영화 자료·외주 작업의 사용 여부를 확인하고 최종본의 AI 사용 내역을 Steam 콘텐츠 설문과 대조한다.
- [ ] `Unity/Packages/packages-lock.json`을 기준으로 실제 포함 패키지와 `Windows/`의 UnityPlayer, Mono, DirectStorage, D3D12, Visual C++ 런타임별 재배포 조건과 필요한 고지를 확인한다. 최종 ZIP 안에서 고지를 다시 확인한다.
- [ ] 소스·원화·테스트 영상의 공개 범위를 정하고 판매용 빌드와 분리한다. Windows와 macOS에서 한글 대체 글꼴을 확인하고, 글꼴이나 음원을 추가 동봉할 경우 라이선스 기록도 갱신한다.
