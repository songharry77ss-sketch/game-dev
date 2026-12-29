# 이타카 프롤로그 · Unity 프로젝트

해변에서 검과 방패로 싸우고, 선원을 구해 배에 오른 뒤 직접 암초 사이를 항해하는 3D 프로토타입입니다. [조작 안내와 테스트](../README.md)를 참고하세요.

## 이 PC에서 Windows 실행 파일 만들기

Unity Hub에 로그인한 상태에서 [Install-Unity-and-Build.cmd](../Install-Unity-and-Build.cmd)를 실행합니다. 이미 에디터가 기본 위치에 있으면 설치를 건너뜁니다. 이 PC에 미리 받은 설치 파일이 있으면 크기와 무결성 값, Unity Technologies SF의 디지털 서명을 확인한 다음 Windows에서 관리자 승인을 요청합니다. 설치 대상은 `C:\Program Files\Unity\Hub\Editor\6000.7.1f1`입니다. 실행 전 Hub에 같은 버전의 다운로드가 일시 정지되어 있다면 중복해 재개하지 마세요.

설치가 끝나면 프로젝트를 가져와 빌드하고 자동 플레이를 실행합니다. 통과하면 상위 폴더의 `Builds\Windows-날짜-시간\Ithaca.exe`로 게임을 시작합니다. 실행 파일은 옆의 데이터 폴더와 함께 보관해야 합니다. 실패한 경우 창에 출력된 임시 폴더의 Editor.log 또는 Player.log를 확인할 수 있습니다. 이 명령은 설정 파일을 변경해 Windows 승인을 건너뛰거나 Steam에 업로드하지 않습니다.

## 에디터로 직접 열기

1. Unity Hub에서 **Add → Add project from disk**를 선택하고 이 README와 `Assets`, `Packages`, `ProjectSettings`가 함께 있는 **Ithaca/Unity** 폴더를 엽니다.
2. 기준 에디터는 [Unity 6.7 LTS 6000.7.1f1](https://unity.com/releases/editor/whats-new/6000.7.1f1)입니다. 같은 6.7 LTS 계열의 최신 패치를 사용할 때는 최초 업그레이드 전에 프로젝트 사본을 남겨 두세요. 패키지 해석과 스크립트 컴파일이 끝날 때까지 기다립니다.
3. Console에 **Prologue 씬 준비 완료**가 뜨면 상단 **Play**를 누르고 **Game** 탭을 클릭합니다. 편집 중 Hierarchy가 비어 있는 것이 정상입니다. 실행할 때 `Assets/Scripts/Prologue.cs`가 카메라와 인물, 해변, 조작 안내를 생성합니다.
4. Play를 한 번 더 눌러 종료합니다. 이후에는 `Assets/Scenes/Prologue.unity`를 열고 Play를 누르면 됩니다.

## 처음 열 때 생성되는 항목

| 위치 | 역할 |
|---|---|
| `Assets/Scenes/Prologue.unity` | 게임 오브젝트가 없는 시작 씬입니다. 선형 안개 설정을 저장해 빌드에서 해당 셰이더 변형을 유지합니다. |
| `Assets/Settings/IthacaRenderer.asset` | URP 기본 3D 렌더러입니다. |
| `Assets/Settings/IthacaURP.asset` | Graphics 기본 파이프라인입니다. 균형 모드에서 HDR, MSAA 2배, 주광원 그림자 해상도 1024를 사용합니다. |
| `Assets/Resources/IthacaLit.mat`과 `IthacaUnlit.mat` | 런타임에서 이름으로 찾는 두 셰이더를 빌드에 포함합니다. |
| **File → Build Profiles → Scene List** | 첫 번째 활성 씬으로 Prologue가 등록됩니다. |

`Assets/Editor/IthacaBootstrap.cs`는 처음 여는 이 프로젝트에서만 기본값을 설정합니다. 기존 씬이나 빌드 목록이 있으면 덮어쓰지 않습니다. Unity가 처음 만든 에셋과 `.meta` 파일, 나머지 프로젝트 설정, `Packages/packages-lock.json`은 실제 에디터 검증 후 함께 버전 관리하세요.

## 실행이 멈췄을 때

- **씬이 만들어지지 않는 경우** 먼저 Console의 컴파일 오류와 Package Manager 경고를 확인합니다. 기존 작업이 없는 새 프로젝트라면 Play를 끄고 **Tools → Ithaca → Prepare Prologue**를 실행합니다. 작업 중인 씬이 있다면 저장한 뒤 원본 프로젝트의 별도 사본에서 초기 설정을 진행합니다.
- **입력이 되지 않는 경우** Game 탭에 포커스를 주고 **Edit → Project Settings → Player → Other Settings → Active Input Handling**이 **Input System Package (New)**인지 봅니다. 설정을 바꿨다면 에디터를 재시작합니다.
- **물체가 분홍색으로 보이는 경우** Graphics에서 기본 파이프라인이 `IthacaURP`인지, Quality의 현재 단계가 다른 파이프라인으로 덮어쓰고 있지 않은지 확인합니다. Resources의 두 머티리얼이 각각 URP Lit와 Unlit를 참조해야 합니다.
- **빌드에서 씬이 빠진 경우** Build Profiles의 현재 프로필이 전역 Scene List를 재정의하는지 확인합니다. 목록에 `Prologue.unity`를 추가하고 첫 번째 씬으로 활성화합니다.

## Windows와 Mac 빌드

기본 창 크기는 1600×900입니다. 각 운영체제에서 **File → Build Profiles**로 해당 플랫폼을 선택하고 **Build and Run**으로 시험합니다. Windows x86-64와 macOS Apple Silicon 빌드는 서로 다른 출력 폴더에 저장합니다. 실제 Mac에서 Metal 화면, 키보드와 패드, 한국어 글꼴, 장시간 구동 성능을 따로 확인합니다. Steam 등록과 macOS 배포용 서명·공증은 이 초기 설정에서 실행되지 않습니다.

## 버전과 검증 기준

장비 재질은 `Regalia.shader`에서 부위별 색상과 광택에 `Tactile.png`의 청동, 모직물, 피부, 가죽 무늬를 더합니다. `AegeanSky.shader`는 지평선에 `Ilion.png`를 투영합니다. 가까운 해안과 선박은 메시와 실시간 수면 셰이더로 그립니다. `PrologueSignals.cs`는 전투 방향과 체력 잔상, `ImpactField.cs`는 지면과 무기 접촉 효과를 담당합니다.

빌드된 게임으로 전투 영상을 다시 만들려면 PowerShell 7에서 `./Tests/Reel.ps1 -Player ./Windows/Ithaca.exe`를 실행합니다. 초당 60회 입력을 처리하고 둘 중 한 프레임을 저장한 뒤 ffmpeg로 인코딩합니다. 공격음과 파도 음원은 게임 안에서 같은 타이밍으로 합성됩니다. 이 녹화 모드는 성능 측정에 사용하지 않습니다.

이 프로젝트는 [URP 17.7.0](https://docs.unity3d.com/Packages/com.unity.render-pipelines.universal@17.7/api/UnityEngine.Rendering.Universal.UniversalRenderPipelineAsset.html), [Input System 6.7.0](https://docs.unity3d.com/Packages/com.unity.inputsystem@6.7/manual/Installation.html), [uGUI 2.7.0](https://docs.unity3d.com/Packages/com.unity.ugui@2.7/manual/index.html)을 지정합니다. Unity 6.7부터 [Input System은 에디터에 맞춰 배포되는 핵심 패키지](https://docs.unity.com/en-us/engine/6000.7/manual/packages-list/packages-all/pack-core/com-unity-inputsystem)입니다. 패키지를 이전 1.x 버전으로 바꾸지 마세요.

Mac에서의 Metal 렌더링과 배포용 빌드는 별도로 검증해야 합니다. [셰이더 포함 방식](https://docs.unity.com/en-us/engine/6000.7/script-reference/unityengine/shader/find)과 [빌드 씬 등록](https://docs.unity.com/en-us/engine/6000.7/script-reference/unityeditor/editorbuildsettings/scenes)은 Unity 문서를 따릅니다.

## 개발용 명령

- **Tools → Ithaca → Verify project**는 시작 씬과 URP, 셰이더, 텍스처, 전투, 항로를 검사합니다.
- **Tools → Ithaca → Build Windows x64**는 검사를 마치고 `Ithaca/Builds/Windows-날짜-시간`에 빌드합니다. 별도 명령줄에서는 Unity 에디터의 `-batchmode -quit -projectPath "프로젝트 절대 경로" -executeMethod IthacaBuild.Windows`를 사용합니다.
- 빌드한 Windows 플레이어를 `-ithacaSmoke` 인수로 시작하면 저장된 게임 입력 대신 테스트용 이동과 검격을 같은 게임 로직에 전달합니다. 이야기를 끝까지 진행한 뒤 스스로 종료합니다. 로그의 `Ithaca TEST`에서 임시 캡처 폴더를 찾을 수 있습니다. `Ithaca PASS`는 전투 구간의 평균 FPS와 95백분위 프레임 시간을 남깁니다. 화면 저장 직후 프레임과 첫 로딩은 집계에서 제외됩니다. 게임패드나 실제 키보드 하드웨어를 검사하지는 않습니다.
