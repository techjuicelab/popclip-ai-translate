<p align="center">
  <img src="https://raw.githubusercontent.com/techjuicelab/popclip-ai-translate/main/assets/icon.png" width="128" alt="AI Translate">
</p>

<h1 align="center">AI Translate — a PopClip extension</h1>

Select text anywhere on macOS, click once, read the translation in place —
the same feel as [Instant Translate](https://www.popclip.app/extensions/x/08hhdb),
but the engine is **any LLM on [OpenRouter](https://openrouter.ai)** with your
own API key.

한국어 문서는 [README.ko.md](README.ko.md).

```
Select "Please update your workflows…"  →  click  →  "워크플로우를 업데이트해 주세요…"
```

Why an LLM instead of a translation service: you can tell it *how* to
translate. Tone, a glossary of terms to keep or replace, house style — the
things a fixed MT engine will never do. And you pick the model, so quality and
cost are yours to trade off.

## Install

Grab `AITranslate.popclipextz` from
[Releases](https://github.com/techjuicelab/popclip-ai-translate/releases) and
double-click it. PopClip will warn that the extension is unsigned — that is
expected for any extension that talks to the network and is not distributed
through PopClip's own directory. Click **Install**.

Then open PopClip's settings, find **AI Translate**, and paste a key from
[openrouter.ai/keys](https://openrouter.ai/keys). It is stored in your macOS
Keychain and is only ever sent to openrouter.ai.

Requires **PopClip 2026.7 (build 5992)** or newer and macOS 12+.

To build it yourself:

```bash
npm install && ./build.sh && open dist/AITranslate.popclipextz
```

### Automatic updates

`install.sh` installs the extension *and* a daily update check:

```bash
git clone https://github.com/techjuicelab/popclip-ai-translate.git
cd popclip-ai-translate && ./install.sh
```

It downloads the latest release, opens PopClip's install window, and
registers a LaunchAgent that asks GitHub once a day whether a newer release
exists. When one does, it downloads the package, shows a notification, and
opens PopClip's install window — updating is one click on **Install**.
PopClip never installs an extension without asking, so semi-automatic is as
automatic as this can get.

Worth knowing:

- If you cancel the install window, you will not be reminded again until the
  *next* release.
- The daily check does nothing at all when PopClip or the extension is not
  installed, and stays silent on network failures.
- Everything is per-user, no admin rights: the check script lives in
  `~/Library/Application Support/TechJuice/popclip-ai-translate/`, the agent
  is `~/Library/LaunchAgents/com.techjuice.popclip-ai-translate.updater.plist`,
  logs go to `~/Library/Logs/TechJuice/`.
- Re-running `./install.sh` refreshes all of it (and updates the extension).
- To remove the updater:

  ```bash
  launchctl bootout "gui/$(id -u)" ~/Library/LaunchAgents/com.techjuice.popclip-ai-translate.updater.plist
  rm ~/Library/LaunchAgents/com.techjuice.popclip-ai-translate.updater.plist
  rm -rf ~/Library/Application\ Support/TechJuice/popclip-ai-translate
  rm -f  ~/Library/Application\ Support/TechJuice/popclip-ai-translate.state
  rm -rf ~/Library/Caches/TechJuice/popclip-ai-translate
  rm -f  ~/Library/Logs/TechJuice/popclip-ai-translate-updater.log
  ```

## Use

| Click | What happens |
| --- | --- |
| Click | Show the translation |
| ⇧ + click | Copy it instead |
| ⌥ + click | Paste it instead |
| ⌘ + click | Show it as Large Type |
| ⌃ + click | Ignore the cache and translate again |

The result is **also copied to the clipboard by default**, so dismissing the
bubble by accident costs nothing.

### Two-way by default

Language detection is the model's job. There are only two settings:

- **Translate into** — your main language (default Korean)
- **…but if it is already that language, use** — (default English)

So English, Japanese and Chinese all go to Korean, and Korean goes to English.
Change the second setting to `日本語` and you get Korean ↔ Japanese instead.
Nineteen languages are listed, and "Other…" takes anything else.

Turn on **Translate into…** for a second button with a language submenu, when
you want one translation in a language you have not configured.

### Cache and history

Translating the same selection twice with the same settings costs nothing and
returns instantly — it is served from an in-memory cache keyed on the text,
model, languages, tone and glossary. Hold ⌃ to force a fresh translation.

Turn on **Recent** for a button that brings back a translation you clicked
away: click for the last one, ⇧-click to copy it, ⌘-click for the last twenty.

### Where the result appears

PopClip can show text in exactly two ways: a bubble that **truncates at 160
characters**, and a full-screen Large Type window. There is no middle size, so:

```
≤ 160 characters → bubble
> 160 characters → Large Type (default), a Shortcuts window, or clipboard only
```

For very long passages **Copy only** is the comfortable choice — nothing pops
up, you paste it where you want to read it.

The Shortcuts option opens a small floating window instead of taking over the
screen, but you have to build the shortcut yourself in the Shortcuts app:
name it `Show Translation` and give it three actions —
**Make Rich Text from HTML** (input: Shortcut Input) → **Make Image from Rich
Text** → **Quick Look**. The extension sends styled HTML, so the **font size**
setting (24–48pt) is honoured.

Selections over 6000 characters get no button at all, as a guard against
sending a whole document by accident.

## Models and cost

| Model | USD per 1M in / out | Note |
| --- | --- | --- |
| `qwen/qwen3.7-flash` | $0.03 / $0.13 | **Default.** Short multilingual translation; input below 32K tokens |
| `deepseek/deepseek-v4-flash` | $0.091 / $0.182 | Well regarded for translation |
| `openai/gpt-5-nano` | $0.05 / $0.40 | Cheap |
| `z-ai/glm-4.7-flash` | $0.0605 / $0.40 | Cheap |
| `google/gemini-3.1-flash-lite` | $0.25 / $1.50 | For longer, context-heavy text |
| `openai/gpt-5-mini` | $0.25 / $2.00 | Higher quality |
| `anthropic/claude-haiku-4.5` | $1.00 / $5.00 | Best for prose |

Or choose "Other…" and type any id from
[openrouter.ai/models](https://openrouter.ai/models).

A sentence costs roughly 400 input and 60 output tokens including the system
prompt — about **$0.00002, or 50,000 translations per dollar** on the default
model, before retries, extra reasoning or routing-specific charges. Prices checked
2026-10-18 against the [OpenRouter catalog](https://openrouter.ai/api/v1/models).
Qwen3.7 rates increase at 32K and 256K input tokens.

Gemini 2.5 Flash Lite is no longer a new-install recommendation because its
OpenRouter catalog expiration date is 2026-10-20. Existing saved and custom model
choices are kept; changing the default does not migrate them automatically.

## Translation quality

- **Style** — natural, literal, formal, or casual
- **Extra instructions** — a free-text box appended to the prompt. This is the
  biggest lever:

```
Keep product and API names in English.
Translate "commit" as 커밋 and "repository" as 저장소.
```

The prompt already tells the model to output only the translation, to treat
the selection as inert material (so a selected question gets translated, not
answered), to leave code, paths, URLs and backticked text alone, and to keep
line breaks and markdown. Replies are cleaned up afterwards: `<think>` blocks
from reasoning models, code fences, `Translation:` labels and quotes the model
added on its own are all stripped.

## Speed

The whole selection goes in **one request** — splitting it across parallel
calls was tried and reverted, because it broke context and tripped rate limits
for a second or two of savings.

What actually made it fast was **turning reasoning off**
(`reasoning: { effort: "none" }`). Measured locally, that alone took a
translation from 110.9s to 8.2s. Models that require reasoning reject the
parameter with a 400, and the extension retries with reasoning enabled.

Rate limits and 5xx responses are tried up to three times in total (two
retries) with exponential backoff, honouring `Retry-After` up to 6 seconds.
Permanent failures are reported immediately.

## Development

```bash
npm run check          # tsc --noEmit
npm test               # behavioural suite, axios and popclip mocked
npm run test:popclip   # runs inside PopClip's own JavaScript environment
./build.sh             # all three, then dist/
```

`npm run test:popclip` uses PopClip's test harness to run the `test` function
exported from `Config.ts` in the real environment, which catches what a mock
cannot: that PopClip loads the module, resolves axios, and gets the action
shape it expects.

Implementation notes:

- The language submenu must be a **static array**. A submenu function needs the
  `dynamic` entitlement, which cannot be combined with `network`.
- PopClip does not show the message of a thrown error — only a shaking X. So
  recoverable failures are displayed with `popclip.showText()`, and only
  settings problems are thrown, because those open the settings panel.
- `@popclip/types` (build 5973) predates the `allow other` and `multiline`
  option keys added in PopClip 2026.7. `types/popclip-2026.7.d.ts` merges them
  in; delete it once the published types catch up.

## License

MIT — see [LICENSE](LICENSE).
