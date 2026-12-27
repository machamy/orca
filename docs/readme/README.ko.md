<h1 align="center">
  <a href="https://orca.dev"><img src="../../resources/build/icon.png" alt="Orca" width="64" valign="middle" /></a> Orca
</h1>

<p align="center">
  <a href="https://github.com/stablyai/orca"><img src="https://img.shields.io/github/stars/stablyai/orca?style=flat&amp;label=%E2%98%85&amp;color=08C" alt="GitHub 스타" /></a>
  <a href="https://github.com/stablyai/orca/releases"><img src="../assets/readme-downloads.svg" alt="전체 릴리스 누적 다운로드 수" /></a>
  <img src="https://img.shields.io/badge/license-MIT-08C?style=flat" alt="라이선스: MIT" />
  <a href="https://discord.gg/fzjDKHxv8Q"><img src="https://img.shields.io/badge/Discord-5865F2?logo=discord&logoColor=white" alt="Orca Discord 참여" /></a>
  <a href="https://x.com/orca_build"><img src="https://img.shields.io/badge/X-000000?logo=x&logoColor=white" alt="X에서 Orca 팔로우" /></a>
  <img src="https://img.shields.io/badge/macOS%20%7C%20Windows%20%7C%20Linux-4493F8?style=flat-square" alt="지원 플랫폼: macOS, Windows, Linux" />
</p>

<p align="center">
  <sub><a href="../../README.md">English</a> · <a href="README.zh-CN.md">中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.es.md">Español</a> · <a href="README.fr.md">Français</a> · <a href="README.pt.md">Português</a> · <a href="README.tr.md">Türkçe</a> · <a href="README.ru.md">Русский</a></sub>
</p>

<h2 align="center">ADE 안에서 일하는 봇</h2>

<p align="center">
  오픈 소스. Claude Code나 Codex, 로컬 또는 원격 머신, 쓰던 도구까지 모두 직접 가져오세요. Slack이나 휴대폰에서 요청하고, 확인이 필요할 땐 탭 하나만 열면 됩니다.
</p>

<h3 align="center"><a href="https://orca.dev/download"><ins>Orca 다운로드</ins></a> &nbsp;·&nbsp; <a href="https://orca.dev/bots"><ins>봇 살펴보기 →</ins></a></h3>

<p align="center">
  <img src="../assets/readme-hero.jpg" alt="봇, 에이전트 채팅, diff와 변경된 파일이 보이는 Orca 데스크톱 앱과 그 앞에서 같은 수정을 봇 채팅으로 보여 주는 Orca 모바일 앱" width="960" />
</p>

> [!NOTE]
>
> ### 이건 포크입니다 — [machamy/orca](https://github.com/machamy/orca)
>
> [stablyai/orca](https://github.com/stablyai/orca)의 개인 포크입니다.
> **원본 기능은 그대로 씁니다.** 바로 아래 ["이 포크가 더한 것"](#이-포크가-더한-것)에는
> 주요 기능만 있고, 나머지는 변경 이력에 있습니다.
>
> - **변경 이력**: [`FORK_CHANGELOG.md`](../../FORK_CHANGELOG.md)(한국어 원본) ·
>   [`FORK_CHANGELOG.en.md`](../../FORK_CHANGELOG.en.md)(영어 번역). 단계별 상세와 커밋
>   해시는 이 README가 아니라 변경 이력에만 둡니다.
> - **버전 표기**: `<원본 릴리스>-machamy.<앞>.<뒤>.local.<타임스탬프>.<커밋12자리>` — 예:
>   `1.4.324-machamy.41.0.local.…`. 원본 릴리스는
>   [`FORK_UPSTREAM_RELEASE`](../../FORK_UPSTREAM_RELEASE), `앞.뒤`는
>   [`FORK_VERSION`](../../FORK_VERSION) 값입니다. 포크 기능은 앞을, 원본 따라가기는 뒤를 올립니다.
> - **배포 불가 — 각자 직접 빌드하세요.** 로컬 빌드는 자체 서명(`Orca Local Signing`)이라
>   Apple Developer ID도 공증도 없습니다. 빌드본을 남에게 전달하면 받는 쪽 Gatekeeper가
>   거부합니다(`spctl` rejected). → [이 포크 빌드하기](#이-포크-빌드하기)
> - 이 포크의 문서는 **한국어가 원본**이고 영어판은 번역입니다.

## 이 포크가 더한 것

유니티 프로젝트를 워크트리 여러 개로 동시에 굴릴 때 생기는 혼란을 다룹니다 —
**"지금 보고 있는 에디터가 어느 워크트리인가"**.

<table>
<tr>
<td width="50%" valign="middle">

### 워크트리마다 다른 유니티 색

에디터를 두 개 열어두고 어느 쪽이 어느 워크트리인지 헷갈린 적이 있다면. 생성된 에디터
스크립트가 **플레이 버튼이 있는 툴바**를 워크트리별 색으로 칠하고 **창 제목 앞에 워크트리
이름**을 붙입니다. 색은 20색(1차 10 + 2차 10)에서 형제 워크트리와 겹치지 않게 배정되고,
워크트리 우클릭 → **유니티 툴바 색**에서 프리셋 20색이나 컬러 피커로 직접 고를 수도
있습니다(다른 워크트리가 이미 고른 색은 잠깁니다). **기본 워크트리는 무색**이라 "색이
있으면 사이드 워크트리"로 읽힙니다.

스크립트는 gitignore된 경로에만 쓰고, **쓰기 전에 git에게 무시되는 경로인지 물어본 뒤
아니면 그 리포는 통째로 건너뜁니다** — 추적될 파일은 절대 만들지 않습니다.

</td>
<td width="50%">
  <img src="../assets/fork-unity-toolbar-tint.png" alt="워크트리마다 다른 색으로 물든 툴바를 가진 유니티 에디터 두 개" width="100%" />
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### 사이드바에도 같은 색

Orca 사이드바 행에 그 워크트리의 유니티 색을 그대로 비춥니다. 프로젝트별로 **꺼짐 / 왼쪽
색 바 / 행 배경 색 / 오른쪽 색 칩** 중에 고르고, 리포 ⋯ 메뉴에서 항목에 마우스를
올리면 실제 행에 미리보기가 걸립니다. 기본은 왼쪽 색 바이며, 유니티 프로젝트로 확인된
리포에서만 켜집니다.

</td>
<td width="50%">
  <img src="../assets/fork-sidebar-tint-modes.png" alt="사이드바 워크트리 행의 네 가지 유니티 색 표시 방식" width="100%" />
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### 유니티 워크트리 액션

워크트리 우클릭 한 번에 **유니티 캐시 복사**(기본 체크아웃의 Library를 APFS로 복사 — 수 초,
추가 용량 거의 0) · **유니티에서 열기**(`ProjectVersion.txt`에 적힌 바로 그 에디터
버전으로) · **Rider에서 열기**(유니티가 만든 `.sln`으로. 워크트리에 없으면 기본
체크아웃에서 복사해 옵니다).

캐시 복사는 **켜져 있는 에디터의 Library를 절대 복사하지 않습니다** — lockfile,
프로세스 테이블, 최근 실행 TTL 3중 게이트로 거르고, 복사가 끝난 뒤에 한 번 더 확인합니다.
스테이징 폴더에 받아 원자적 rename으로 완성하므로 중간에 죽어도 반쪽 Library가 남지
않습니다.

</td>
<td width="50%">
  <img src="../assets/fork-unity-worktree-menu.png" alt="유니티 캐시 복사, 유니티에서 열기, Rider에서 열기, 유니티 툴바 색 항목이 있는 워크트리 우클릭 메뉴" width="100%" />
</td>
</tr>
</table>

**그 밖에 이 포크가 더한 것:**

- **`pnpm test:fork`** — 포크 기능에 걸린 테스트만 한 번에 돌리는 회귀 관문. 원본을 병합한
  뒤 포크가 아직 살아 있는지 빠르게 확인합니다. 목록은
  [`config/fork-contract-tests.mjs`](../../config/fork-contract-tests.mjs)에 있고, 병합이
  목록의 파일을 지우면 메타 테스트가 즉시 실패합니다.
- **API 키·토큰으로 쓰는 Claude 계정** — 설정 → AI 계정에 Anthropic API 키나
  `claude setup-token` 토큰도 계정으로 넣습니다. API 키는 쓴 만큼 요금이 나가므로 Orca가
  이런 계정으로 알아서 바꾸는 일은 없습니다.
- **에이전트 채팅의 `!명령`** — 데스크톱이나 폰에서 명령을 그 채팅 폴더에서 실행하고,
  에이전트가 출력을 읽고 답합니다.
- **모델 뱃지** — 에이전트가 지금 쓰는 모델과 추론 강도를 창 구석에 보여 줍니다.
- **마크다운** — 파일을 미리보기로 엽니다. GitHub처럼 보이고, 표의 열 너비를 끌어서
  넓힐 수 있습니다. 원시 HTML이 섞여 미리보기가 막는 .md는 안내의 버튼을 누르면
  GitHub처럼 보여 줍니다. Orca 브라우저로 연 로컬 .md 파일은 편집기에서 열립니다.
- **확장자로 변경 파일 거르기** — 소스 제어의 파일 필터에 `.cs .json`처럼 적습니다.
- **꺼 둔 것** — 공식 Orca 새 버전 자동 확인(설치하면 포크를 덮어쓰기 때문입니다. 설정 →
  일반 → 업데이트에서 켤 수 있습니다)과, 공식 Orca와 함께 쓰게 되는
  `~/.orca/settings.json` 파일.
- **첫 실행 유니티 크래시 회피** — Firebase 플러그인이 매 에디터 로드마다
  `google-services-desktop.json`을 재생성하는데, 그게 시드 직후 첫 임포트 폭풍과 겹치면
  유니티가 죽었습니다("두 번 열어야 되는" 증상). 생성 파일이 소스와 바이트 동일할 때만
  mtime을 맞춰 재생성 자체를 건너뛰게 합니다.

> [!IMPORTANT]
> **검증 범위와 알려진 한계** — 감추지 않고 적어 둡니다.
>
> - 유니티 쪽은 실제 에디터(6000.3.16f1)로 확인했습니다. **"유니티 캐시 복사"와 "Rider에서
>   열기"는 macOS 전용**입니다(복사는 APFS Copy-on-Write에 의존). "유니티에서 열기"와 툴바
>   색은 다른 OS에서도 동작하도록 짜여 있지만 **검증은 macOS에서만** 했습니다.
> - 툴바 색은 유니티 6000.3 이상에서 메인 툴바를 칠하고, 그 이전 에디터에서는 씬 뷰 상단
>   막대로 대체됩니다. 어느 쪽도 실패하면 조용히 기본 색으로 남습니다.

## 이 포크 빌드하기

[설치](#설치)에 있는 배포 채널은 **전부 원본(stablyai/orca)** 이라 이 포크의 변경이 하나도
없습니다. [이 포크가 더한 것](#이-포크가-더한-것)을 쓰려면 Mac에서 직접 빌드하세요.

```bash
git clone https://github.com/machamy/orca.git
cd orca
pnpm install
pnpm build:mac
```

빌드된 앱은 `dist/mac-arm64/Orca.app`(Intel은 `dist/mac`)에 나옵니다. 자기 머신에서 빌드한
앱에는 격리 속성이 붙지 않으므로 Gatekeeper를 건드릴 일이 없습니다.

- **요구사항**: [`package.json`](../../package.json)에 적힌 버전의 Node와 pnpm, 그리고 Rust.
- **Windows·Linux**: `pnpm build:win`과 `pnpm build:linux`에도 포크 코드는 들어가지만,
  패키징과 버전 번호는 원본 것을 씁니다.
- **`build:mac` 실행 중에는 저장소 파일을 건드리지 마세요.** x64와 arm64를 한 번의 파일
  스캔으로 패키징해서, 도중에 파일 크기가 바뀌면 `app.asar` 오프셋이 어긋나 arm64 앱이
  **로그 한 줄 없이** 종료됩니다. x64는 멀쩡해 보여서 오진하기 쉽습니다. 빌드 확인은
  패키징된 바이너리를 직접 실행해 보세요
  (`dist/mac-arm64/Orca.app/Contents/MacOS/Orca`): 출력 없이 exit 1이면 asar가 어긋난
  것이니, 저장소에 아무것도 쓰지 않은 상태로 다시 빌드하면 됩니다.

---

아래부터는 **원본 Orca**의 기능입니다 — 이 포크에서도 전부 그대로 동작합니다.

## 기능

<table>
<tr>
<td width="50%" valign="middle">

### Orca Bots

Slack, Linear, GitHub에서 봇에게 버그 수정을 맡기면, 돌아왔을 때 테스트를 마친 PR이 기다리고 있습니다. 봇은 여러분의 Claude Code나 Codex로 실행됩니다. Orca에서 작업을 열어 리뷰하거나 직접 개입하세요.

[개요](https://orca.dev/bots) · [보안](https://orca.dev/docs/bots/security) · [문서 →](https://orca.dev/docs/bots)

</td>
<td width="50%">
  <a href="https://orca.dev/bots"><picture><source srcset="../assets/readme-features/bots.webp" type="image/webp"><img src="../assets/readme-features/bots.poster.jpg" alt="두 워커로 결제 버그를 고치고 PR을 연결한 뒤 질문에 대한 여러분의 답을 기다리는 Orca의 봇" width="100%" /></picture></a>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### 모바일 Companion

휴대폰에서 에이전트를 모니터링하고 조종하세요 — 에이전트가 완료되면 알림을 받고 어디서든 후속 지시를 보낼 수 있습니다.

[iOS App Store](https://apps.apple.com/us/app/orca-ide/id6766130217) · [Google Play](https://play.google.com/store/apps/details?id=dev.orca.app) · [Android APK](https://orca.dev/download/android) · [문서 →](https://orca.dev/docs/mobile)

</td>
<td width="50%">
  <a href="https://orca.dev/docs/mobile"><picture><source srcset="../assets/feature-wall/mobile-companion-app-showcase.gif" type="image/gif"><img src="../assets/feature-wall/mobile-companion-app-showcase.jpg" alt="Orca 데스크톱과 모바일 companion 앱" width="100%" /></picture></a>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### 병렬 Worktree

하나의 프롬프트를 다섯 에이전트에 동시에 보내세요. 각 에이전트는 격리된 자체 git worktree에서 실행됩니다 — 결과를 비교하고 가장 좋은 것을 머지하세요.

[문서 →](https://orca.dev/docs/model/worktrees)

</td>
<td width="50%">
  <a href="https://orca.dev/docs/model/worktrees"><picture><source srcset="https://orca.dev/whats-new/tab-split.gif" type="image/gif"><img src="https://orca.dev/whats-new/posters/tab-split.jpg" alt="병렬 worktree 오케스트레이션" width="100%" /></picture></a>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### 터미널 분할

WebGL 렌더링, 무한 분할, 재시작 후에도 유지되는 스크롤백을 갖춘 Ghostty급 터미널.

[문서 →](https://orca.dev/docs/terminal)

</td>
<td width="50%">
  <a href="https://orca.dev/docs/terminal"><picture><source srcset="../../resources/onboarding/feature-wall/tile-02.webp" type="image/webp"><img src="../../resources/onboarding/feature-wall/tile-02.poster.jpg" alt="터미널 분할" width="100%" /></picture></a>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### 디자인 모드

실제 Chromium 창에서 UI 요소를 클릭하면 해당 HTML, CSS, 잘라낸 스크린샷이 에이전트 프롬프트로 바로 전송됩니다.

[문서 →](https://orca.dev/docs/browser/design-mode)

</td>
<td width="50%">
  <a href="https://orca.dev/docs/browser/design-mode"><picture><source srcset="https://orca.dev/whats-new/orca-design-mode.gif" type="image/gif"><img src="../../resources/onboarding/feature-wall/tile-05.poster.jpg" alt="내장 브라우저와 디자인 모드" width="100%" /></picture></a>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### GitHub &amp; Linear 네이티브

PR, issue, 프로젝트 보드를 앱 안에서 탐색하세요 — 어떤 작업에서든 worktree를 열고 컨텍스트 전환 없이 리뷰할 수 있습니다.

[문서 →](https://orca.dev/docs/review/linear)

</td>
<td width="50%">
  <a href="https://orca.dev/docs/review/linear"><picture><source srcset="../../resources/onboarding/feature-wall/tile-03.webp" type="image/webp"><img src="../../resources/onboarding/feature-wall/tile-03.poster.jpg" alt="Orca의 GitHub 및 Linear 작업 워크플로" width="100%" /></picture></a>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### SSH Worktree

강력한 원격 머신에서 에이전트를 실행하세요. 파일 편집, git, 터미널을 모두 지원하며 자동 재연결과 포트 포워딩도 포함됩니다.

[문서 →](https://orca.dev/docs/ssh)

</td>
<td width="50%">
  <a href="https://orca.dev/docs/ssh"><picture><source srcset="../../resources/onboarding/feature-wall/tile-06.webp" type="image/webp"><img src="../../resources/onboarding/feature-wall/tile-06.poster.jpg" alt="SSH를 통한 원격 worktree" width="100%" /></picture></a>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### AI Diff 주석

diff의 어느 줄에든 코멘트를 남기고 에이전트에게 바로 보내세요 — Orca를 떠나지 않고 리뷰하고 수정하고 커밋할 수 있습니다.

[문서 →](https://orca.dev/docs/review/annotate-ai-diff)

</td>
<td width="50%">
  <a href="https://orca.dev/docs/review/annotate-ai-diff"><picture><source srcset="https://orca.dev/whats-new/annotate-ai-diff.gif" type="image/gif"><img src="../../resources/onboarding/feature-wall/tile-08.poster.jpg" alt="AI가 생성한 diff에 주석 달기" width="100%" /></picture></a>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### 에이전트로 파일 드래그

어디서나 자동 저장되는 VS Code 에디터 — 파일이나 이미지를 에이전트 프롬프트로 바로 드래그하세요.

[문서 →](https://orca.dev/docs/editing/file-explorer)

</td>
<td width="50%">
  <a href="https://orca.dev/docs/editing/file-explorer"><picture><source srcset="../../resources/onboarding/feature-wall/tile-07.gif" type="image/gif"><img src="../../resources/onboarding/feature-wall/tile-07.poster.jpg" alt="파일과 이미지를 에이전트 프롬프트로 드래그" width="100%" /></picture></a>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### Orca CLI

에이전트도 Orca를 조작할 수 있습니다 — `orca worktree create`, `snapshot`, `click`, `fill`로 모든 워크플로를 스크립팅하세요.

[문서 →](https://orca.dev/docs/cli/overview)

</td>
<td width="50%">
  <a href="https://orca.dev/docs/cli/overview"><picture><source srcset="../../resources/onboarding/feature-wall/tile-09.webp" type="image/webp"><img src="../../resources/onboarding/feature-wall/tile-09.poster.jpg" alt="CLI에서 Orca 스크립팅" width="100%" /></picture></a>
</td>
</tr>
</table>

**그 밖에 기본으로 제공되는 기능:**

- **[봇 일정 및 트리거](https://orca.dev/docs/bots#put-it-on-a-schedule)** — 평일마다 9시에, 또는 PR이 열리거나 체크가 실패하거나 webhook이 호출될 때 봇을 실행하세요.
- **[Markdown으로 된 봇 메모리](https://orca.dev/docs/bots/security#what-you-can-review)** — 봇의 소울과 메모리는 직접 읽고 편집할 수 있는 일반 Markdown 파일(`SOUL.md`, `MEMORY.md`)입니다.
- **[빠른 열기](https://orca.dev/docs/model/quick-open)** — 작업 흐름을 벗어나지 않고 worktree, 파일, 에이전트, 커맨드, 리포지토리 컨텍스트를 검색하세요.
- **[계정 전환 및 사용량 추적](https://orca.dev/docs/agents/usage-tracking)** — Claude와 Codex의 사용량과 rate limit 초기화 시점을 확인하고, 다시 로그인하지 않고 계정을 바로 전환하세요.
- **[풍부한 리포지토리 미리보기](https://orca.dev/docs/editing/markdown)** — Markdown, 이미지, PDF, 리포지토리 문서를 워크스페이스에서 미리 볼 수 있습니다.
- **[Computer Use](https://orca.dev/docs/cli/computer-use)** — 워크플로에 실제 상호작용이 필요할 때 에이전트가 데스크톱 앱과 화면에 보이는 UI를 직접 조작하게 하세요.
- **[알림과 읽지 않음 상태](https://orca.dev/docs/notifications)** — 에이전트가 완료되거나 주의가 필요할 때 알림을 받고, 스레드를 읽지 않음으로 표시해 나중에 다시 확인하세요.
- **그리고 훨씬 더 많은 기능** — 새로운 기능이 매일 출시되므로 이 목록은 늘 한 발 늦습니다. 진짜 기능은 [체인지로그](https://github.com/stablyai/orca/releases)에서 확인하세요.

---

## 지원 에이전트

**모든 CLI 에이전트**와 함께 작동합니다 — 터미널에서 실행되는 에이전트라면 Orca에서도 실행됩니다.

<p>
  <a href="https://docs.anthropic.com/claude/docs/claude-code"><kbd><img src="../assets/claude-logo.svg" alt="Claude Code logo" width="16" valign="middle" /> Claude Code</kbd></a> &nbsp;
  <a href="https://github.com/openai/codex"><kbd><img src="https://www.google.com/s2/favicons?domain=openai.com&sz=64" alt="Codex logo" width="16" valign="middle" /> Codex</kbd></a> &nbsp;
  <a href="https://x.ai/cli"><kbd><img src="https://www.google.com/s2/favicons?domain=x.ai&sz=64" alt="Grok logo" width="16" valign="middle" /> Grok</kbd></a> &nbsp;
  <a href="https://cursor.com/cli"><kbd><img src="https://www.google.com/s2/favicons?domain=cursor.com&sz=64" alt="Cursor logo" width="16" valign="middle" /> Cursor</kbd></a> &nbsp;
  <a href="https://docs.github.com/en/copilot/how-tos/set-up/install-copilot-cli"><kbd><img src="https://www.google.com/s2/favicons?domain=github.com&sz=64" alt="GitHub Copilot logo" width="16" valign="middle" /> GitHub Copilot</kbd></a> &nbsp;
  <a href="https://dev.meta.ai/docs/muse-code"><kbd><img src="../../src/shared/agent-icons/muse.png" alt="Muse logo" width="16" valign="middle" /> Muse</kbd></a> &nbsp;
  <a href="https://deepseek-harness.github.io/deepseek-harness/"><kbd><img src="../../src/shared/agent-icons/dsh.png" alt="DeepSeek Harness logo" width="16" valign="middle" /> DeepSeek Harness</kbd></a> &nbsp;
  <a href="https://zcode.z.ai/en/docs"><kbd><img src="../../src/shared/agent-icons/zcode.png" alt="ZCode logo" width="16" valign="middle" /> ZCode</kbd></a> &nbsp;
  <a href="https://opencode.ai/docs/cli/"><kbd><img src="https://www.google.com/s2/favicons?domain=opencode.ai&sz=64" alt="OpenCode logo" width="16" valign="middle" /> OpenCode</kbd></a> &nbsp;
  <a href="https://mimo.xiaomi.com/coder"><kbd><img src="https://www.google.com/s2/favicons?domain=mimo.xiaomi.com&sz=64" alt="MiMo Code logo" width="16" valign="middle" /> MiMo Code</kbd></a> &nbsp;
  <a href="https://agent.minimax.io/download"><kbd><img src="../../src/shared/agent-icons/minimax-code.png" alt="MiniMax Code logo" width="16" valign="middle" /> MiniMax Code</kbd></a> &nbsp;
  <a href="https://ampcode.com/manual#install"><kbd><img src="https://www.google.com/s2/favicons?domain=ampcode.com&sz=64" alt="Amp logo" width="16" valign="middle" /> Amp</kbd></a> &nbsp;
  <a href="https://openclaude.gitlawb.com/"><kbd><img src="../../resources/openclaude-logo.png" alt="OpenClaude logo" width="16" valign="middle" /> OpenClaude</kbd></a> &nbsp;
  <a href="https://antigravity.google/docs/getting-started?tab=cli"><kbd><img src="https://www.google.com/s2/favicons?domain=antigravity.google&sz=64" alt="Antigravity logo" width="16" valign="middle" /> Antigravity</kbd></a> &nbsp;
  <a href="https://pi.dev"><kbd><img src="https://pi.dev/favicon.svg" alt="Pi logo" width="16" valign="middle" /> Pi</kbd></a> &nbsp;
  <a href="https://omp.sh"><kbd><img src="https://omp.sh/favicon.svg" alt="oh-my-pi logo" width="16" valign="middle" /> oh-my-pi</kbd></a> &nbsp;
  <a href="https://hermes-agent.nousresearch.com/docs/"><kbd><img src="https://www.google.com/s2/favicons?domain=nousresearch.com&sz=64" alt="Hermes Agent logo" width="16" valign="middle" /> Hermes Agent</kbd></a> &nbsp;
  <a href="https://devin.ai/cli"><kbd><img src="https://www.google.com/s2/favicons?domain=devin.ai&sz=64" alt="Devin logo" width="16" valign="middle" /> Devin</kbd></a> &nbsp;
  <a href="https://goose-docs.ai/docs/quickstart/"><kbd><img src="https://www.google.com/s2/favicons?domain=goose-docs.ai&sz=64" alt="Goose logo" width="16" valign="middle" /> Goose</kbd></a> &nbsp;
  <a href="https://docs.augmentcode.com/cli/overview"><kbd><img src="https://www.google.com/s2/favicons?domain=augmentcode.com&sz=64" alt="Auggie logo" width="16" valign="middle" /> Auggie</kbd></a> &nbsp;
  <a href="https://github.com/autohandai/code-cli"><kbd><img src="https://www.google.com/s2/favicons?domain=autohand.ai&sz=64" alt="Autohand Code logo" width="16" valign="middle" /> Autohand Code</kbd></a> &nbsp;
  <a href="https://github.com/charmbracelet/crush"><kbd><img src="https://www.google.com/s2/favicons?domain=charm.sh&sz=64" alt="Charm logo" width="16" valign="middle" /> Charm</kbd></a> &nbsp;
  <a href="https://docs.cline.bot/cline-cli/overview"><kbd><img src="https://www.google.com/s2/favicons?domain=cline.bot&sz=64" alt="Cline logo" width="16" valign="middle" /> Cline</kbd></a> &nbsp;
  <a href="https://www.codebuff.com/docs/help/quick-start"><kbd><img src="https://www.google.com/s2/favicons?domain=codebuff.com&sz=64" alt="Codebuff logo" width="16" valign="middle" /> Codebuff</kbd></a> &nbsp;
  <a href="https://freebuff.com/cli"><kbd><img src="https://www.google.com/s2/favicons?domain=freebuff.com&sz=64" alt="Freebuff logo" width="16" valign="middle" /> Freebuff</kbd></a> &nbsp;
  <a href="https://commandcode.ai/docs/quickstart"><kbd><img src="https://www.google.com/s2/favicons?domain=commandcode.ai&sz=64" alt="Command Code logo" width="16" valign="middle" /> Command Code</kbd></a> &nbsp;
  <a href="https://docs.continue.dev/cli/quickstart"><kbd><img src="https://www.google.com/s2/favicons?domain=continue.dev&sz=64" alt="Continue logo" width="16" valign="middle" /> Continue</kbd></a> &nbsp;
  <a href="https://docs.factory.ai/cli/getting-started/quickstart"><kbd><img src="../assets/droid-logo.svg" alt="Droid logo" width="16" valign="middle" /> Droid</kbd></a> &nbsp;
  <a href="https://kilo.ai/docs/cli"><kbd><img src="https://raw.githubusercontent.com/Kilo-Org/kilocode/main/packages/kilo-vscode/assets/icons/kilo-light.svg" alt="Kilocode logo" width="16" valign="middle" /> Kilocode</kbd></a> &nbsp;
  <a href="https://www.kimi.com/code/docs/en/kimi-code-cli/getting-started.html"><kbd><img src="https://www.google.com/s2/favicons?domain=moonshot.cn&sz=64" alt="Kimi logo" width="16" valign="middle" /> Kimi</kbd></a> &nbsp;
  <a href="https://kiro.dev/docs/cli/"><kbd><img src="https://www.google.com/s2/favicons?domain=kiro.dev&sz=64" alt="Kiro logo" width="16" valign="middle" /> Kiro</kbd></a> &nbsp;
  <a href="https://github.com/mistralai/mistral-vibe"><kbd><img src="https://www.google.com/s2/favicons?domain=mistral.ai&sz=64" alt="Mistral Vibe logo" width="16" valign="middle" /> Mistral Vibe</kbd></a> &nbsp;
  <a href="https://docs.qoder.com/cli/overview"><kbd><img src="../../src/shared/agent-icons/qoder.png" alt="Qoder logo" width="16" valign="middle" /> Qoder</kbd></a> &nbsp;
  <a href="https://github.com/QwenLM/qwen-code"><kbd><img src="https://www.google.com/s2/favicons?domain=qwenlm.github.io&sz=64" alt="Qwen Code logo" width="16" valign="middle" /> Qwen Code</kbd></a> &nbsp;
  <a href="https://support.atlassian.com/rovo/docs/install-and-run-rovo-dev-cli-on-your-device/"><kbd><img src="https://www.google.com/s2/favicons?domain=atlassian.com&sz=64" alt="Rovo Dev logo" width="16" valign="middle" /> Rovo Dev</kbd></a> &nbsp;
  <kbd>+ any CLI agent</kbd>
</p>

---

## 설치

### 데스크톱 — macOS, Windows, Linux

- **[orca.dev에서 다운로드](https://orca.dev/download)**
- 또는 빌드를 직접 받기: [macOS Apple Silicon](https://github.com/stablyai/orca/releases/latest/download/orca-macos-arm64.dmg) · [macOS Intel](https://github.com/stablyai/orca/releases/latest/download/orca-macos-x64.dmg) · [Windows (.exe)](https://github.com/stablyai/orca/releases/latest/download/orca-windows-setup.exe) · [Linux AppImage](https://github.com/stablyai/orca/releases/latest/download/orca-linux.AppImage) · [전체 빌드](https://github.com/stablyai/orca/releases/latest)

_또는 패키지 매니저로 설치:_

```bash
# macOS (Homebrew)
# 항상 전체 이름을 사용하세요. 그냥 `orca`는 관련 없는 Plotly cask입니다.
brew install --cask stablyai/orca/orca
# 기존 설치 업그레이드
brew upgrade --cask stablyai/orca/orca

# Arch Linux (AUR) — or stably-orca-git to build from source
yay -S stably-orca-bin
```

### 모바일 Companion — iOS, Android

데스크톱 앱과 페어링해 휴대폰에서 에이전트를 모니터링하고 조종하세요.

- **iOS:** [App Store에서 다운로드](https://apps.apple.com/us/app/orca-ide/id6766130217)
- **Android:** [Google Play](https://play.google.com/store/apps/details?id=dev.orca.app) · [APK 다운로드](https://orca.dev/download/android) · [설치 가이드](https://orca.dev/docs/android-apk)

---

## 커뮤니티와 지원

- **Discord:** **[Discord](https://discord.gg/fzjDKHxv8Q)** 커뮤니티에 참여하세요.
- **Twitter / X:** 업데이트와 공지는 **[@orca_build](https://x.com/orca_build)** 를 팔로우하세요.
- **WeChat:** [Orca 커뮤니티 WeChat 그룹에 참여하세요](https://orca.dev/wechat). 그룹 정원이 찼다면 24시간 후에 다시 확인해 주세요.
- **피드백과 아이디어:** 우리는 빠르게 출시합니다. 필요한 기능이 있나요? [새 기능을 요청](https://github.com/stablyai/orca/issues)하세요.
- **개인정보 보호:** Orca가 수집하는 익명 사용 데이터와 수집 거부 방법은 [개인정보 및 텔레메트리 문서](https://orca.dev/docs/telemetry)를 참고하세요.
- **응원하기:** 이 리포지토리에 [Star](https://github.com/stablyai/orca)를 눌러 매일 공개되는 릴리스 소식을 확인해 주세요.

---

## 개발

기여하거나 로컬에서 실행하고 싶으신가요? [CONTRIBUTING.md](../../.github/CONTRIBUTING.md) 가이드를 확인하세요.

<a href="https://github.com/stablyai/orca/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=stablyai/orca" alt="Orca 기여자" />
</a>

<p align="center">
  <img src="../assets/star-history.png" alt="stablyai/orca GitHub Star 히스토리 차트" width="880" />
</p>

## 서명된 빌드

Windows 코드 서명은 [SignPath.io](https://signpath.io)가 후원·제공하며, 인증서는 [SignPath Foundation](https://signpath.org)에서 제공합니다.

## 라이선스

Orca는 [MIT 라이선스](../../LICENSE)에 따라 자유롭게 사용할 수 있는 오픈 소스입니다.
