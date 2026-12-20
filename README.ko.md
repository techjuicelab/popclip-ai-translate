<p align="center">
  <img src="https://raw.githubusercontent.com/techjuicelab/popclip-ai-translate/main/assets/icon.png" width="128" alt="AI 번역">
</p>

<h1 align="center">AI Translate — PopClip extension</h1>

Instant Translate와 같은 사용감(선택 → 클릭 → 그 자리에 말풍선으로 번역)에,
번역 엔진만 **OpenRouter의 아무 LLM**으로 바꾼 확장입니다.
쓰는 사람이 각자 자기 OpenRouter API 키만 넣으면 바로 동작합니다.

TypeScript 모듈 하나로 되어 있고, PopClip 2026.7(빌드 5992) 이상 · macOS 12
이상이 필요합니다.

```
AITranslate.popclipext/
  Config.ts             확장 전부 — 헤더(정적 설정) + options + actions + test
types/
  popclip-2026.7.d.ts   @popclip/types가 아직 안 따라온 최신 키 보강
test.mjs                axios·popclip을 모킹한 행동 테스트
build.sh                검증 + dist/ 생성
install.sh              설치 + 자동 업데이트 등록 (새 Mac에서 한 번 실행)
updater/
  check-update.sh       매일 1회: 새 릴리스 감지 → 알림 + PopClip 설치 창
  com.techjuice.popclip-ai-translate.updater.plist   LaunchAgent 템플릿
dist/
  AITranslate.popclipextz   ← 남에게 줄 파일 (더블클릭 설치)
  AITranslate.popcliptxt    ← 스니펫 버전 (텍스트 파일 하나)
```

## 설치

[릴리스](https://github.com/techjuicelab/popclip-ai-translate/releases)에서
`AITranslate.popclipextz`를 받아 더블클릭하면 됩니다. 직접 빌드하려면:

```bash
npm install && ./build.sh && open dist/AITranslate.popclipextz
```

PopClip이 "Unsigned Extension" 경고를 띄웁니다. 서명되지 않은 확장이 인터넷에
접근하기 때문이며(`network` entitlement), **Install**을 누르면 됩니다.

설치 후 PopClip 환경설정 → **AI 번역** → **OpenRouter API 키**에
[openrouter.ai/keys](https://openrouter.ai/keys) 에서 만든 키를 붙여넣으세요.
키는 macOS 키체인에 저장되고 openrouter.ai 외의 어디로도 나가지 않습니다.

### 자동 업데이트

`install.sh`는 설치와 함께 **하루 1회 업데이트 확인**까지 등록합니다.

```bash
git clone https://github.com/techjuicelab/popclip-ai-translate.git
cd popclip-ai-translate && ./install.sh
```

최신 릴리스를 받아 PopClip 설치 창을 열어 주고, LaunchAgent를 등록해 매일
한 번 GitHub 릴리스를 확인합니다. 새 버전이 나오면 패키지를 내려받아 알림을
띄우고 PopClip 설치 창을 엽니다 — **Install** 클릭 한 번이면 업데이트 끝.
PopClip은 확인 없이 확장을 설치하지 않으므로, 이 "반자동"이 가능한 최대치입니다.

알아둘 것:

- 설치 창에서 **취소하면 다음 릴리스가 나올 때까지 다시 묻지 않습니다.**
- PopClip이나 이 확장이 설치되어 있지 않으면 매일 확인은 아무 일도 하지
  않고, 네트워크가 안 될 때도 조용히 넘어갑니다.
- 전부 사용자 계정 안에서만 동작합니다(관리자 권한 불필요): 확인 스크립트는
  `~/Library/Application Support/TechJuice/popclip-ai-translate/`,
  LaunchAgent는 `~/Library/LaunchAgents/com.techjuice.popclip-ai-translate.updater.plist`,
  로그는 `~/Library/Logs/TechJuice/`.
- `./install.sh`를 다시 실행하면 전부 갱신됩니다(확장도 최신으로).
- 업데이터 제거:

  ```bash
  launchctl bootout "gui/$(id -u)" ~/Library/LaunchAgents/com.techjuice.popclip-ai-translate.updater.plist
  rm ~/Library/LaunchAgents/com.techjuice.popclip-ai-translate.updater.plist
  rm -rf ~/Library/Application\ Support/TechJuice/popclip-ai-translate
  rm -f  ~/Library/Application\ Support/TechJuice/popclip-ai-translate.state
  rm -rf ~/Library/Caches/TechJuice/popclip-ai-translate
  rm -f  ~/Library/Logs/TechJuice/popclip-ai-translate-updater.log
  ```

## 쓰는 법

텍스트를 선택하면 PopClip 바에 **A가** 아이콘이 뜹니다. 클릭하면 번역됩니다.

| 클릭 | 동작 |
| --- | --- |
| 그냥 클릭 | 설정된 방식으로 결과 표시 (기본: 말풍선) |
| ⇧ + 클릭 | 결과를 클립보드에 복사 |
| ⌥ + 클릭 | 결과를 바로 붙여넣기 |
| ⌘ + 클릭 | 큰 글씨 창(Large Type)으로 표시 |
| ⌃ + 클릭 | 캐시 무시하고 새로 번역 |

번역 결과는 **기본으로 클립보드에도 복사**됩니다. 말풍선을 실수로 클릭해서
날려도 붙여넣기만 하면 됩니다. (설정에서 끌 수 있습니다.)

## 캐시와 기록

같은 텍스트를 같은 설정으로 다시 번역하면 **API를 부르지 않고 캐시에서 즉시**
돌려줍니다. 돈도 안 들고 기다림도 없습니다. 모델·언어·톤·용어집 중 하나라도
바꾸면 캐시가 갈리므로 낡은 결과가 나올 걱정은 없습니다. 일부러 다시 번역하고
싶으면 ⌃를 누른 채 클릭하세요. (캐시는 PopClip이 켜져 있는 동안 유지되고,
최근 60개까지 들고 있습니다.)

설정에서 **"최근 번역" 버튼 추가**를 켜면 시계 아이콘이 하나 더 생깁니다.

| 클릭 | 동작 |
| --- | --- |
| 그냥 클릭 | 마지막 번역을 다시 표시 |
| ⇧ + 클릭 | 마지막 번역을 클립보드에 복사 |
| ⌘ + 클릭 | 최근 20개 목록을 큰 창으로 |

## 결과 창 크기

PopClip이 글자를 보여주는 방법은 **두 가지뿐**입니다 — 말풍선과 큰 글씨 창.
말풍선은 **160자에서 무조건 잘리고**(PopClip 내부 제한이라 확장이 못 바꿈),
큰 글씨 창은 화면 전체를 덮습니다. 중간 크기 창은 PopClip에 없습니다.

그래서 이렇게 나눕니다.

```
160자 이하 → 말풍선 (잘리는 글자 없음)
160자 초과 → 큰 글씨 창 (기본) / Shortcuts 창 / 클립보드에만 복사
```

아주 긴 글은 **클립보드에만 복사**가 편합니다. 창을 띄우지 않고 조용히
복사만 하니, 에디터에 붙여넣어 읽으면 됩니다. (기본 설정에서도 결과는 항상
클립보드에 들어가므로 어느 쪽이든 붙여넣기는 됩니다.)

기준값 160은 고정입니다. 더 높이면 그만큼 말풍선에서 글자가 잘려 나가기
때문에 조절할 이유가 없습니다.

### 화면을 덮지 않는 대안 — Shortcuts 창

macOS **단축어**로 작은 창을 띄울 수 있습니다. 단축어 앱에서 직접 만드세요:

1. 새 단축어 → 이름 **`Show Translation`**
2. 동작 세 개를 순서대로 추가
   - **HTML에서 서식 있는 텍스트 만들기** (입력: 단축어 입력)
   - **서식 있는 텍스트에서 이미지 만들기**
   - **훑어보기**(Quick Look)
3. 확장 설정에서 **긴 번역을 보여줄 방법 → Shortcuts 창**

확장이 글자 크기가 들어간 HTML을 보내므로 **Shortcuts 창 글자 크기**
(24/28/32/40/48pt) 설정이 그대로 반영됩니다.

> 이 단축어를 파일로 만들어 배포하려고 `shortcuts sign`으로 서명까지 해봤지만,
> 손으로 작성한 plist는 Quick Look이 "미리볼 항목이 없다"며 거부합니다.
> 액션 ID와 UUID 연결 형식을 실제 단축어와 대조해 맞췄는데도 그렇습니다.
> 단축어 앱에서 만든 것은 정상 동작하니, 직접 만드는 쪽을 권합니다.

## 속도

**한 번의 요청으로 전체를 번역합니다.** 문단을 쪼개 병렬로 보내는 방식도
써 봤지만 되돌렸습니다 — 벌어주는 시간은 1~2초뿐인데, 문맥이 끊겨 용어와 문장 흐름이 어긋나고 동시 요청이 레이트
리밋을 유발했습니다.

속도의 실제 원인은 다른 데 있었습니다.

**추론(thinking) 끄기.** `reasoning: { effort: "none" }`을 보냅니다. 번역에
추론 토큰은 대기 시간만 늘립니다. 로컬 모델로 측정했을 때 이것만 껐는데
**110.9초 → 8.2초**였습니다. 추론이 필수인 모델은 이 요청을 400으로 거부하는데,
그러면 자동으로 추론을 켜서 한 번 더 시도합니다.

**시스템 프롬프트 축약** — 규칙은 그대로 두고 표현만 줄여 약 40% 짧아졌습니다.

**일시적 실패는 기다렸다 재시도.** 429·500·502·503·504는 사용자에게 보여주지
않고 지수 백오프(0.6초 → 1.2초)로 최대 3번(재시도 2번)까지 시도합니다. 서버가
`Retry-After`를 주면 그 값을 따릅니다(최대 6초). 404 같은 영구적 실패는 바로 알립니다.

그래도 느리면 **프로바이더 선택 기준**을 바꿔 보세요. 같은 모델을 여러 업체가
서비스할 때 OpenRouter가 고르는 기준입니다 — **생성 속도 우선**이 보통 가장
효과가 큽니다. 비용이 조금 오를 수 있습니다.

**6000자를 넘는 선택에는 버튼이 아예 뜨지 않습니다** — 실수로 문서 전체를
보내는 사고를 막기 위한 `regex` 제한입니다. 그 안쪽이면 길이에 상관없이
번역합니다. 긴 글은 그만큼 오래 걸리므로(출력 토큰을 순서대로 만드는 시간)
타임아웃은 90초로 잡혀 있습니다.

## 양방향 번역

언어 감지는 모델이 합니다. 옵션은 두 개뿐입니다.

- **이 언어로 번역** — 주 언어. 기본 `한국어`
- **원문이 이미 그 언어면 이 언어로** — 기본 `English`

기본 설정에서는 영어·일본어·중국어 → 한국어, 한국어 → 영어로 알아서 갈립니다.
한국어 → 일본어를 쓰고 싶으면 두 번째 옵션만 `日本語`로 바꾸세요.
목록에 없는 언어는 **Other…** 를 골라 직접 적으면 됩니다.

### 한 번만 다른 언어로

설정에서 **"다른 언어로…" 버튼 추가**를 켜면 PopClip 바에 지구본 버튼이
하나 더 생깁니다. 누르면 19개 언어 서브메뉴가 열리고, 고른 언어로 그 한 번만
번역합니다.

자주 쓰는 조합이 두 개 이상이면 PopClip 설정에서 확장을 **Duplicate** 해서
인스턴스를 여러 개 만드는 게 낫습니다 (한→영용 하나, 한→일용 하나).

## 모델과 비용

드롭다운에서 고르거나 **Other…** 로 직접 입력합니다.

| 모델 | 100만 토큰당 (입력/출력) | 메모 |
| --- | --- | --- |
| `qwen/qwen3.7-flash` | $0.03 / $0.13 | **기본값.** 짧은 다국어 번역, 입력 32K 토큰 미만 기준 |
| `deepseek/deepseek-v4-flash` | $0.091 / $0.182 | 번역 품질 평이 좋음 |
| `openai/gpt-5-nano` | $0.05 / $0.40 | 저가 |
| `z-ai/glm-4.7-flash` | $0.0605 / $0.40 | 저가 |
| `google/gemini-3.1-flash-lite` | $0.25 / $1.50 | 긴 문장·문맥이 필요할 때 |
| `openai/gpt-5-mini` | $0.25 / $2.00 | 고품질 |
| `anthropic/claude-haiku-4.5` | $1.00 / $5.00 | 문학적인 문장에 가장 좋음 |

한 번 번역할 때 시스템 프롬프트를 포함해 대략 입력 400 / 출력 60 토큰이 듭니다.
기본 모델 기준 **한 번에 약 $0.00002, $1로 5만 번**쯤입니다.
재시도·추가 추론·라우팅별 비용은 별도입니다. 가격은 2026년 10월 18일
[OpenRouter 카탈로그](https://openrouter.ai/api/v1/models)에서 확인했습니다.
Qwen3.7은 입력 32K·256K 토큰부터 단가가 올라갑니다.

Gemini 2.5 Flash Lite는 OpenRouter 카탈로그의 종료일이 2026-10-20이므로
신규 설치 추천에서 제외했습니다. 기존 저장 모델과 직접 입력한 모델은 유지하며,
기본값 변경으로 자동 이전하지 않습니다.

## 번역 품질 조정

- **번역 톤** — 자연스럽게 / 직역 / 격식체 / 구어체
- **추가 지시 · 용어집** — 여러 줄 입력 칸이고, 프롬프트에 그대로 덧붙습니다.
  여기가 제일 효과가 큽니다.

```
제품명과 API 이름은 영어 그대로 둘 것.
commit은 '커밋', repository는 '저장소'로 번역.
문장 끝은 '~합니다'체로 통일.
```

프롬프트는 `buildSystemPrompt()`에 있습니다. 이미 들어 있는 규칙:

- 번역문만 출력 (설명·라벨·따옴표·로마자 표기 없음)
- 선택한 텍스트가 명령문이나 질문이어도 **답하지 않고 번역만** 함
- 코드·경로·URL·이메일·백틱 안 내용은 그대로 둠
- 줄바꿈, 목록, 마크다운 서식 유지
- 단어 하나면 대표 뜻 + 대안 2개까지 `·`로 구분

응답 후처리 — thinking 모델의 `<think>` 블록, 코드펜스, `번역:` 같은 라벨,
모델이 임의로 씌운 따옴표를 떼어 냅니다. 출력이 잘리면(`finish_reason: length`)
결과 끝에 `[…잘림 / truncated]`을 붙여 반쪽 번역이 완성본처럼 보이지 않게 합니다.

## 오류 표시

PopClip은 **던진 오류의 메시지를 사용자에게 보여주지 않습니다** — 흔들리는 X만
뜹니다. 그래서 복구 가능한 실패(크레딧 부족, 레이트 리밋, 타임아웃, 프로바이더
중단 등)는 `popclip.showText()`로 `⚠︎ …` 형태로 직접 보여줍니다.
설정으로 고칠 수 있는 것(키 없음/401/모델 없음)만 던져서 설정 창을 띄웁니다.

## 다른 사람에게 주기

`dist/AITranslate.popclipextz` 하나만 주면 됩니다. 받는 쪽은 더블클릭 →
Install → 자기 OpenRouter 키 입력. 설정값은 사람마다 따로 저장되고 키는
각자의 키체인에 들어갑니다.

텍스트로 주려면 `dist/AITranslate.popcliptxt`를 보내세요. 파일을 더블클릭하면
PopClip이 설치합니다. (스니펫을 *선택해서* 설치하는 방식은 5000자 제한이 있어
이 확장은 파일로 열어야 합니다.)

## 개발

```bash
npm run check          # tsc --noEmit
npm test               # 107개 행동 검사 (axios·popclip 모킹)
npm run test:popclip   # 39개 환경 검사 (PopClip 실제 JS 환경)
./build.sh             # 위 셋 전부 + dist/ 생성
```

`npm run test:popclip`은 PopClip 자체 테스트 하네스를 씁니다.
`Config.ts`가 export 하는 `test` 함수를 PopClip이 진짜 환경에서 실행하므로,
모킹으로는 확인할 수 없는 것(PopClip이 모듈을 실제로 로드하는지, axios가
해결되는지, 액션 구조가 기대대로인지)을 잡아 줍니다.

서명 경고를 끄려면:

```bash
defaults write com.pilotmoon.popclip LoadUnsignedExtensions -bool YES
```

구현 메모:

- 서브메뉴는 **정적 배열**이어야 합니다. 함수로 만들면 `dynamic` entitlement가
  필요한데 `network`와 함께 쓸 수 없습니다.
- `@popclip/types`(빌드 5973)가 2026.7의 `allow other` · `multiline`을 아직
  모릅니다. `types/popclip-2026.7.d.ts`에서 인터페이스 병합으로 보강했고,
  타입 패키지가 따라오면 지우면 됩니다.
- "클립보드에도 복사"는 `copyText(text, { notify: false })`를 씁니다.
  안 그러면 "Copied" 표시가 번역 말풍선을 덮습니다.

## 참고

- [PopClip Developer Reference](https://www.popclip.app/dev/) — [Module-based extensions](https://www.popclip.app/dev/js-modules) · [Config](https://www.popclip.app/dev/config) · [Changelog](https://www.popclip.app/dev/changelog)
- [OpenRouter API](https://openrouter.ai/docs/api-reference/overview) · [모델 목록](https://openrouter.ai/models)
- 원본 아이디어: [Instant Translate](https://www.popclip.app/extensions/x/08hhdb)
