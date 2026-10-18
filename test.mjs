// Behavioural suite for the PopClip extension.
//
//   node test.mjs
//
// Config.ts is transpiled with sucrase — the same transpiler PopClip uses —
// and then loaded with axios, popclip and pasteboard mocked, so the whole
// action can be driven end to end without a network or a running PopClip.
//
// The complementary suite is `npm run test:popclip`, which runs the exported
// `test` function inside PopClip's real JavaScript environment.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { transform } from "sucrase";

const ROOT = dirname(fileURLToPath(import.meta.url));
const TARGET = process.argv[2] || join(ROOT, "AITranslate.popclipext/Config.ts");
console.log(`--- ${TARGET.replace(ROOT + "/", "")} ---`);

const { code } = transform(readFileSync(TARGET, "utf8"), {
  transforms: ["typescript", "imports"],
});

const load = new Function(
  "require", "module", "exports", "popclip", "pasteboard", "sleep", code);

/**
 * One loaded copy of the module. Its cache and history live as long as the
 * session does, which is how PopClip runs it.
 */
function instantiate({
  modifiers = {}, reply, replies, throws, failFirstWith, failTimes = 1,
} = {}) {
  const calls = {
    showText: [], copyText: [], pasteText: [], openUrl: [], request: null, requests: [],
  };
  const pasteboard = { text: "" };
  const queue = replies ?? (reply === undefined ? [] : [reply]);
  let served = 0;
  let failed = 0;
  const slept = [];

  const popclip = {
    modifiers: { shift: false, control: false, option: false, command: false, ...modifiers },
    showText: (t, o) => calls.showText.push([t, o]),
    copyText: (t, o) => calls.copyText.push([t, o]),
    pasteText: (t) => calls.pasteText.push(t),
    openUrl: (u, o) => calls.openUrl.push([u, o]),
    settingsRequiredError: (message) => {
      const error = new Error(message);
      error.opensSettings = true;
      return error;
    },
  };

  const axios = {
    post: async (url, body, config) => {
      calls.request = { url, body, config };
      calls.requests.push({ url, body, config });
      if (throws) throw throws;
      if (failFirstWith && failed < failTimes) { failed += 1; throw failFirstWith; }
      return { status: 200, data: queue[Math.min(served++, queue.length - 1)] };
    },
  };

  const fakeRequire = (name) => {
    if (name === "axios") return { default: axios, ...axios };
    throw new Error(`unexpected require(${name})`);
  };

  // Real waits would only make the suite slow; the delays are recorded instead.
  const sleep = (ms) => { slept.push(ms); return Promise.resolve(); };

  const mod = { exports: {} };
  load(fakeRequire, mod, mod.exports, popclip, pasteboard, sleep);

  /** Drives one action: 0 = translate, 1 = language menu, 2 = recent. */
  const act = ({ input = "", options = {}, index = 0, language, modifiers: mods } = {}) => {
    Object.assign(popclip.modifiers,
      { shift: false, control: false, option: false, command: false }, mods ?? {});
    const actions = mod.exports.actions;
    const action = language
      ? actions[1].submenu.find((entry) => entry.title.startsWith(language))
      : actions[index];
    return Promise.resolve()
      .then(() => action.code({ text: input }, options))
      .then(() => ({ ok: true }))
      .catch((error) => ({ ok: false, error }));
  };

  return { module: mod.exports, calls, pasteboard, act, slept };
}

/** Single-shot: fresh module, one action call. */
function run({ input, options = {}, language, index, ...rest }) {
  const env = instantiate(rest);
  return env
    .act({ input, options, language, index, modifiers: rest.modifiers })
    .then((result) => ({ ...result, ...env }));
}

const ok = (reply) => ({
  choices: [{ message: { content: reply }, finish_reason: "stop" }],
});

function httpError(status, message) {
  const error = new Error(`Request failed with status code ${status}`);
  error.response = { status, data: { error: { message } } };
  return error;
}

const BASE = {
  apikey: "sk-or-v1-test",
  model: "qwen/qwen3.7-flash",
  targetlang: "Korean",
  secondlang: "English",
  tone: "natural",
  display: "auto",
  glossary: "",
  routing: "default",
  longmode: "large",
  shortcutname: "Show Translation",
  fontsize: "28",
  alsocopy: false,
  showmenu: false,
  showrecent: false,
};

let failures = 0;
function check(name, condition, detail) {
  if (!condition) failures += 1;
  console.log((condition ? "  ok  " : "FAIL  ") + name);
  if (!condition) console.log(`        ${detail}`);
}

/** The message the user actually sees, whatever route it took. */
const shown = (r) => (r.calls.showText[0] ? r.calls.showText[0][0] : "");

(async () => {
  // 1. Module shape.
  {
    const { module: m } = instantiate();
    check("exports actions and options",
      Array.isArray(m.actions) && Array.isArray(m.options), Object.keys(m).join());
    check("exports three actions", m.actions.length === 3, String(m.actions.length));
    check("recent button is gated on its option",
      m.actions[2].requirements.includes("option-showrecent=1"),
      JSON.stringify(m.actions[2].requirements));
    const alsocopy = m.options.find((o) => o.identifier === "alsocopy");
    check("clipboard copy is on by default", alsocopy.defaultValue === true,
      String(alsocopy.defaultValue));
    check("language menu is gated on the option",
      m.actions[1].requirements.includes("option-showmenu=1"),
      JSON.stringify(m.actions[1].requirements));
    check("language menu lists 19 languages",
      m.actions[1].submenu.length === 19, String(m.actions[1].submenu.length));
    check("titles are localized to en/ko/ja",
      ["en", "ko", "ja"].every((k) => typeof m.actions[0].title[k] === "string"),
      JSON.stringify(m.actions[0].title));
  }

  // 2. Happy path.
  {
    const r = await run({
      input: "The sample text to translate",
      options: BASE,
      reply: ok("번역할 예시 텍스트"),
    });
    check("short result → preview bubble",
      r.ok && r.calls.showText.length === 1 &&
      shown(r) === "번역할 예시 텍스트" && r.calls.showText[0][1].preview === true,
      String(r.error || JSON.stringify(r.calls.showText)));
  }

  // 3. Request shape.
  {
    const r = await run({
      input: "hello",
      options: { ...BASE, glossary: "Keep 'PopClip' in English." },
      reply: ok("안녕하세요"),
    });
    const { body, config } = r.calls.request;
    check("posts to OpenRouter chat completions",
      r.calls.request.url === "https://openrouter.ai/api/v1/chat/completions",
      r.calls.request.url);
    check("sends bearer auth",
      config.headers.Authorization === "Bearer sk-or-v1-test",
      config.headers.Authorization);
    check("sends the OpenRouter title header",
      config.headers["X-OpenRouter-Title"] === "AI Translate for PopClip",
      JSON.stringify(config.headers));
    check("sends the chosen model",
      body.model === "qwen/qwen3.7-flash", body.model);
    check("pins temperature low for translation", body.temperature === 0.2,
      String(body.temperature));
    check("system prompt names both directions",
      body.messages[0].content.includes("into Korean") &&
      body.messages[0].content.includes("into English"),
      body.messages[0].content);
    check("glossary is appended",
      body.messages[0].content.includes("Keep 'PopClip' in English."), "missing");
    check("selection is wrapped in <text> tags",
      body.messages[1].content === "<text>\nhello\n</text>",
      JSON.stringify(body.messages[1].content));
    check("max_tokens has a floor", body.max_tokens === 400, String(body.max_tokens));
  }

  // 4. Free-typed model id (the "Other…" choice).
  {
    const r = await run({
      input: "hi", options: { ...BASE, model: "mistralai/mistral-nemo" }, reply: ok("안녕"),
    });
    check("custom model id is passed through",
      r.calls.request.body.model === "mistralai/mistral-nemo",
      r.calls.request.body.model);
  }
  {
    const r = await run({ input: "hi", options: { ...BASE, model: "  " }, reply: ok("안녕") });
    check("blank model falls back to the default",
      r.calls.request.body.model === "qwen/qwen3.7-flash",
      r.calls.request.body.model);
  }

  // Changing recommendations never rewrites a saved or custom model selection.
  for (const model of ["google/gemini-2.5-flash-lite", "qwen/qwen3.7-flash", "custom/private-model"]) {
    const selected = { ...BASE, model };
    const r = await run({ input: "hello", options: selected, reply: ok("안녕") });
    check(`saved model ${model} is preserved`,
      r.calls.request.body.model === model && selected.model === model,
      r.calls.request.body.model);
  }

  // 5. Submenu forces a one-off target language.
  {
    const r = await run({
      input: "안녕하세요", options: BASE, language: "日本語", reply: ok("こんにちは"),
    });
    const prompt = r.calls.request.body.messages[0].content;
    check("submenu forces its own language", prompt.includes("into Japanese"),
      prompt.split("\n")[2]);
    check("submenu drops the two-way fallback",
      !prompt.includes("already in Korean") && !prompt.includes("into English"), prompt);
    check("submenu still shows the result", shown(r) === "こんにちは",
      JSON.stringify(r.calls.showText));
  }
  {
    const r = await run({
      input: "hello", options: BASE, language: "한국어", reply: ok("안녕하세요"),
    });
    check("submenu honours the other settings",
      r.calls.request.body.model === "qwen/qwen3.7-flash" &&
      r.calls.request.body.messages[0].content.includes("into Korean"),
      r.calls.request.body.model);
  }

  // 6. Presentation.
  {
    const r = await run({ input: "x", options: BASE, reply: ok("가".repeat(150)) });
    check("anything the bubble can show whole stays a bubble",
      r.ok && r.calls.showText[0][1].preview === true,
      JSON.stringify(r.calls.showText[0][1]));
  }
  {
    // 160 is where PopClip starts hiding characters, and there is no setting
    // to raise it — that would only mean silently truncated translations.
    const r = await run({ input: "x", options: BASE, reply: ok("가".repeat(161)) });
    check("one character past the bubble's limit leaves the bubble",
      r.ok && r.calls.showText[0][1].style === "large", JSON.stringify(r.calls));
  }
  {
    const r = await run({
      input: "x", options: { ...BASE, longmode: "shortcut" }, reply: ok("가".repeat(200)),
    });
    check("longmode=shortcut sends it to the Shortcuts window instead",
      r.calls.openUrl.length === 1 && r.calls.showText.length === 0,
      JSON.stringify(r.calls));
  }

  // 6a. The Shortcuts escape hatch from the 160-character bubble.
  {
    const r = await run({
      input: "x",
      options: { ...BASE, longmode: "shortcut" },
      reply: ok("가".repeat(400)),
    });
    const url = r.calls.openUrl[0]?.[0] ?? "";
    check("a long translation goes to the shortcut, not full screen",
      r.calls.showText.length === 0 && url.startsWith("shortcuts://x-callback-url/run-shortcut"),
      url.slice(0, 60) || JSON.stringify(r.calls));
    const payload = decodeURIComponent(url.split("&text=")[1] ?? "");
    check("the shortcut gets the name and the full text",
      url.includes(`name=${encodeURIComponent("Show Translation")}`) &&
      url.includes("&input=text&text=") &&
      payload.includes("가".repeat(400)),
      url.slice(0, 90));
    check("the payload is HTML carrying the font size",
      payload.startsWith("<div ") && payload.includes("font-size:28px"),
      payload.slice(0, 80));
  }
  {
    const r = await run({
      input: "x",
      options: { ...BASE, longmode: "shortcut", fontsize: "40" },
      reply: ok("가".repeat(400)),
    });
    check("the font size setting reaches the window",
      decodeURIComponent(r.calls.openUrl[0][0].split("&text=")[1]).includes("font-size:40px"),
      r.calls.openUrl[0][0].slice(0, 90));
  }
  {
    const r = await run({
      input: "x",
      options: { ...BASE, longmode: "shortcut" },
      reply: ok(`<b>${"가".repeat(200)}</b> & more\n두 번째 줄`),
    });
    const payload = decodeURIComponent(r.calls.openUrl[0][0].split("&text=")[1]);
    check("html in the translation is escaped, not rendered",
      payload.includes("&lt;b&gt;") && payload.includes("&amp;") &&
      payload.includes("<br>두 번째 줄"),
      payload.slice(0, 120));
  }
  {
    const r = await run({
      input: "x",
      options: { ...BASE, longmode: "shortcut" },
      reply: ok("가".repeat(100)),
    });
    check("a short translation still uses the bubble",
      r.calls.showText[0][1].preview === true && r.calls.openUrl.length === 0,
      JSON.stringify(r.calls.showText[0][1]));
  }
  {
    const r = await run({
      input: "x",
      options: { ...BASE, display: "shortcut", shortcutName: "Anything" },
      reply: ok("짧아도"),
    });
    check("display=shortcut always uses the shortcut",
      r.calls.openUrl.length === 1 && r.calls.showText.length === 0,
      JSON.stringify(r.calls));
  }
  {
    const r = await run({
      input: "x",
      options: { ...BASE, longmode: "shortcut", shortcutname: "  " },
      reply: ok("가".repeat(400)),
    });
    check("a blank shortcut name falls back to the default",
      r.calls.openUrl[0][0].includes(encodeURIComponent("Show Translation")),
      r.calls.openUrl[0][0].slice(0, 70));
  }
  {
    // Percent-encoding roughly triples Korean text, so a huge translation
    // would make an unusable URL.
    const r = await run({
      input: "x",
      options: { ...BASE, longmode: "shortcut" },
      reply: ok("가".repeat(7000)),
    });
    check("an oversized URL falls back to Large Type",
      r.calls.openUrl.length === 0 && r.calls.showText[0][1].style === "large",
      JSON.stringify(r.calls.showText[0]?.[1]));
  }
  for (const [modifier, expected] of [["shift", "copyText"], ["option", "pasteText"]]) {
    const r = await run({
      input: "x", options: BASE, modifiers: { [modifier]: true }, reply: ok("결과"),
    });
    check(`${modifier} modifier → ${expected}`,
      r.ok && r.calls[expected].length === 1 && r.calls.showText.length === 0,
      JSON.stringify(r.calls));
  }
  {
    const r = await run({
      input: "x", options: BASE, modifiers: { command: true }, reply: ok("결과"),
    });
    check("command modifier → large type", r.calls.showText[0][1].style === "large",
      JSON.stringify(r.calls.showText));
  }
  for (const [display, expected] of [["copy", "copyText"], ["paste", "pasteText"]]) {
    const r = await run({ input: "x", options: { ...BASE, display }, reply: ok("결과") });
    check(`display=${display} → ${expected}`, r.ok && r.calls[expected].length === 1,
      JSON.stringify(r.calls));
  }
  {
    const r = await run({
      input: "x", options: { ...BASE, alsocopy: true }, reply: ok("결과"),
    });
    check("alsocopy copies without the Copied indicator",
      r.calls.copyText.length === 1 && r.calls.copyText[0][1].notify === false &&
      r.calls.showText.length === 1, JSON.stringify(r.calls));
  }
  {
    const r = await run({
      input: "x", options: { ...BASE, alsocopy: true, display: "copy" }, reply: ok("결과"),
    });
    check("alsocopy does not double-copy", r.calls.copyText.length === 1,
      JSON.stringify(r.calls.copyText));
  }

  // 6b. Provider routing.
  {
    const r = await run({ input: "x", options: BASE, reply: ok("결과") });
    check("default routing sends no provider block",
      r.calls.request.body.provider === undefined,
      JSON.stringify(r.calls.request.body.provider));
  }
  for (const routing of ["latency", "price"]) {
    const r = await run({
      input: "x", options: { ...BASE, routing }, reply: ok("결과"),
    });
    check(`routing=${routing} sorts providers`,
      r.calls.request.body.provider?.sort === routing &&
      r.calls.request.body.provider?.allow_fallbacks === true,
      JSON.stringify(r.calls.request.body.provider));
  }

  // 6b2. Reasoning is off by default — thinking tokens are pure latency here.
  {
    const r = await run({ input: "x", options: BASE, reply: ok("결과") });
    check("asks the model not to think",
      r.calls.request.body.reasoning?.effort === "none",
      JSON.stringify(r.calls.request.body.reasoning));
  }
  {
    // A model with mandatory reasoning rejects effort:"none" with a 400.
    const env = instantiate({
      replies: [ok("생각하고 옴")],
      failFirstWith: httpError(400, "reasoning not supported"),
    });
    const r = await env.act({ input: "hello", options: BASE });
    const sent = env.calls.requests.map((q) => q.body.reasoning);
    check("a 400 retries once without the reasoning field",
      r.ok && env.calls.requests.length === 2 &&
      sent[0]?.effort === "none" && sent[1] === undefined &&
      env.calls.showText[0][0] === "생각하고 옴",
      r.ok ? JSON.stringify(sent) : r.error.message);
  }
  {
    const r = await run({
      input: "x", options: BASE, throws: httpError(400, "bad"), reply: ok("x"),
    });
    check("a 400 that repeats is reported to the user",
      r.ok && shown(r).includes("잘못된 요청"), r.ok ? shown(r) : r.error.message);
  }

  // 6b2b. Rate limits and transient server errors are waited out, not reported.
  for (const status of [429, 500, 502, 503, 504]) {
    const env = instantiate({
      replies: [ok("결국 성공")],
      failFirstWith: httpError(status, "transient"),
    });
    const r = await env.act({ input: "hello", options: BASE });
    check(`a ${status} is retried rather than shown`,
      r.ok && env.calls.requests.length === 2 &&
      env.calls.showText[0]?.[0] === "결국 성공",
      r.ok ? JSON.stringify(env.calls.showText) : r.error.message);
  }
  {
    const env = instantiate({
      replies: [ok("x")],
      failFirstWith: httpError(429, "still limited"),
      failTimes: 99,
    });
    const r = await env.act({ input: "hello", options: BASE });
    check("a rate limit that will not clear gives up after three tries",
      r.ok && env.calls.requests.length === 3 &&
      env.calls.showText[0][0].includes("요청을 제한"),
      `${env.calls.requests.length} requests, ${JSON.stringify(env.calls.showText)}`);
    check("the retries back off instead of hammering",
      env.slept.length === 2 && env.slept[1] > env.slept[0],
      JSON.stringify(env.slept));
  }
  {
    const limited = httpError(429, "slow down");
    limited.response.headers = { "retry-after": "2" };
    const env = instantiate({ replies: [ok("결국 성공")], failFirstWith: limited });
    await env.act({ input: "hello", options: BASE });
    check("a Retry-After header sets the wait",
      env.slept[0] === 2000, JSON.stringify(env.slept));
  }
  {
    const env = instantiate({
      replies: [ok("x")], failFirstWith: httpError(404, "no such model"), failTimes: 99,
    });
    const r = await env.act({ input: "hello", options: BASE });
    check("a permanent failure is not retried",
      !r.ok && env.calls.requests.length === 1,
      `${env.calls.requests.length} requests`);
  }

  // 6b3. The whole selection goes in one request, so the model sees the
  //       passage as a whole and nothing is split across calls.
  {
    const passage = "This is a sentence about translation. ".repeat(14);  // 518 chars
    const env = instantiate({ replies: [ok("한 번에 번역")] });
    await env.act({ input: passage, options: BASE });
    check("a long passage is still a single request",
      env.calls.requests.length === 1, `${env.calls.requests.length} requests`);
    check("the request carries the whole selection",
      env.calls.requests[0].body.messages[1].content === `<text>\n${passage.trim()}\n</text>`,
      env.calls.requests[0].body.messages[1].content.slice(0, 60));
    check("nothing is sent as partial context",
      !env.calls.requests[0].body.messages[0].content.includes("<before>"),
      "prompt mentions <before>");
  }

  // 6c. Cache — the same selection must not be paid for twice.
  {
    const env = instantiate({ replies: [ok("첫 번역"), ok("두 번째 호출")] });
    await env.act({ input: "hello", options: BASE });
    await env.act({ input: "hello", options: BASE });
    check("second identical translation is served from cache",
      env.calls.requests.length === 1, `${env.calls.requests.length} requests`);
    check("cached result is shown again",
      env.calls.showText.length === 2 &&
      env.calls.showText[1][0] === "첫 번역",
      JSON.stringify(env.calls.showText));
  }
  {
    const env = instantiate({ replies: [ok("첫 번역"), ok("다시 번역")] });
    await env.act({ input: "hello", options: BASE });
    await env.act({ input: "hello", options: BASE, modifiers: { control: true } });
    check("⌃ forces a fresh translation",
      env.calls.requests.length === 2 &&
      env.calls.showText[1][0] === "다시 번역",
      `${env.calls.requests.length} requests, ${JSON.stringify(env.calls.showText)}`);
  }
  for (const [changed, name] of [
    [{ targetlang: "Japanese" }, "target language"],
    [{ model: "google/gemini-3.1-flash-lite" }, "model"],
    [{ tone: "formal" }, "tone"],
    [{ glossary: "keep names" }, "glossary"],
  ]) {
    const env = instantiate({ replies: [ok("A"), ok("B")] });
    await env.act({ input: "hello", options: BASE });
    await env.act({ input: "hello", options: { ...BASE, ...changed } });
    check(`changing the ${name} misses the cache`,
      env.calls.requests.length === 2, `${env.calls.requests.length} requests`);
  }
  {
    const env = instantiate({ replies: [ok("A"), ok("B")] });
    await env.act({ input: "hello", options: BASE });
    await env.act({ input: "hello", options: BASE, language: "日本語" });
    check("the language submenu misses the cache",
      env.calls.requests.length === 2, `${env.calls.requests.length} requests`);
  }
  {
    const env = instantiate({ replies: [ok("A")] });
    await env.act({ input: "hello", options: BASE });
    await env.act({ input: "hello", options: BASE, modifiers: { shift: true } });
    check("a cache hit still honours the modifier keys",
      env.calls.requests.length === 1 && env.calls.copyText.length === 1,
      JSON.stringify(env.calls));
  }

  // 6d. Recent — brings back what was clicked away.
  {
    const env = instantiate({ replies: [ok("첫 번역"), ok("둘째 번역")] });
    await env.act({ input: "one", options: BASE });
    await env.act({ input: "two", options: BASE });
    env.calls.showText.length = 0;

    await env.act({ index: 2, input: "anything", options: BASE });
    check("recent replays the last translation",
      env.calls.showText[0]?.[0] === "둘째 번역", JSON.stringify(env.calls.showText));

    await env.act({ index: 2, input: "anything", options: BASE, modifiers: { shift: true } });
    check("⇧ copies the last translation",
      env.calls.copyText.at(-1)?.[0] === "둘째 번역", JSON.stringify(env.calls.copyText));

    await env.act({ index: 2, input: "anything", options: BASE, modifiers: { command: true } });
    const listed = env.calls.showText.at(-1);
    check("⌘ shows the whole list in Large Type",
      listed[1]?.style === "large" &&
      listed[0].includes("1. two") && listed[0].includes("2. one"),
      JSON.stringify(listed));
    check("recent needs no extra API calls",
      env.calls.requests.length === 2, `${env.calls.requests.length} requests`);
  }
  {
    const env = instantiate({ replies: [ok("x")] });
    await env.act({ index: 2, input: "anything", options: BASE });
    check("recent says so when there is no history",
      env.calls.showText[0][0].includes("없습니다"), JSON.stringify(env.calls.showText));
  }
  {
    const env = instantiate({ replies: [ok("A"), ok("B")] });
    await env.act({ input: "same", options: BASE });
    await env.act({ input: "same", options: BASE });
    await env.act({ index: 2, input: "x", options: BASE, modifiers: { command: true } });
    const listed = env.calls.showText.at(-1)[0];
    check("history does not duplicate a repeated selection",
      listed.includes("1. same") && !listed.includes("2. same"), listed);
  }

  // 7. Output tidying.
  for (const [raw, want, name] of [
    ["```\n안녕하세요\n```", "안녕하세요", "code fence stripped"],
    ["<think>hmm</think>\n안녕하세요", "안녕하세요", "reasoning block stripped"],
    ["<text>안녕하세요</text>", "안녕하세요", "echoed tags stripped"],
    ["“안녕하세요”", "안녕하세요", "added quotes stripped"],
    ["번역: 안녕하세요", "안녕하세요", "translation label stripped"],
    ["Translation: Hello", "Hello", "english label stripped"],
  ]) {
    const r = await run({ input: "hi", options: BASE, reply: ok(raw) });
    check(name, r.ok && shown(r) === want, String(r.error || shown(r)));
  }
  {
    const r = await run({ input: '"hello"', options: BASE, reply: ok('"안녕하세요"') });
    check("quoted source keeps its quotes", shown(r) === '"안녕하세요"', shown(r));
  }
  {
    const r = await run({
      input: "hi", options: BASE,
      reply: { choices: [{ message: { content: "안녕" }, finish_reason: "length" }] },
    });
    check("truncation is marked in the result", shown(r).includes("잘림"), shown(r));
  }
  {
    const r = await run({
      input: "hi", options: BASE,
      reply: { choices: [{ message: { content: [{ text: "안" }, { text: "녕" }] } }] },
    });
    check("array content parts are joined", shown(r) === "안녕", shown(r));
  }

  // 8. Recoverable failures are SHOWN, not just thrown — a thrown error gives
  //    the user nothing but a shaking X.
  for (const [args, needle, name] of [
    [{ throws: httpError(402, "credits") }, "크레딧", "402 is shown"],
    [{ throws: httpError(429, "slow") }, "요청을 제한", "429 is shown"],
    [{ throws: httpError(500, "boom") }, "OpenRouter 오류 500", "500 is shown"],
    [{ throws: httpError(400, "bad request") }, "잘못된 요청", "400 is shown"],
    [{ throws: new Error("timeout of 45000ms exceeded") }, "시간 초과", "timeout is shown"],
    [{ throws: new Error("Network Error") }, "네트워크 오류", "network failure is shown"],
    [{ reply: { error: { message: "bad model" } } }, "bad model", "body error is shown"],
    [{ reply: { choices: [{ error: { message: "provider gone" } }] } }, "provider gone",
      "per-choice error is shown"],
    [{ reply: { choices: [{ finish_reason: "content_filter" }] } }, "content filter",
      "content filter is shown"],
    [{ reply: ok("") }, "빈 응답", "empty completion is shown"],
  ]) {
    const r = await run({ input: "x", options: BASE, ...args });
    check(name, r.ok && shown(r).startsWith("⚠︎") && shown(r).includes(needle),
      r.ok ? `shown: ${shown(r) || "(nothing)"}` : `threw: ${r.error.message}`);
  }
  {
    const r = await run({ input: "가".repeat(6001), options: BASE, reply: ok("x") });
    check("over-length selection is shown, not thrown",
      r.ok && shown(r).includes("너무 깁니다"), r.ok ? shown(r) : r.error.message);
  }
  {
    // A long article now goes through; only an obviously accidental whole-file
    // selection is refused.
    const r = await run({ input: "가".repeat(5000), options: BASE, reply: ok("긴 번역") });
    check("a 5000-character selection is translated",
      r.ok && r.calls.requests.length === 1, r.ok ? "" : r.error.message);
  }
  {
    const r = await run({
      input: "x", options: { ...BASE, longmode: "copy" }, reply: ok("가".repeat(2000)),
    });
    check("longmode=copy puts a long translation on the clipboard",
      r.ok && r.calls.copyText.length === 1 && r.calls.showText.length === 0 &&
      r.calls.openUrl.length === 0,
      JSON.stringify(r.calls));
  }
  {
    const r = await run({
      input: "x",
      options: { ...BASE, longmode: "copy", alsocopy: true },
      reply: ok("가".repeat(2000)),
    });
    check("copy-only does not copy twice",
      r.calls.copyText.length === 1, JSON.stringify(r.calls.copyText.map((c) => c[1])));
  }
  {
    const r = await run({ input: "   ", options: BASE, reply: ok("x") });
    check("blank selection does nothing at all",
      r.ok && r.calls.request === null && r.calls.showText.length === 0,
      JSON.stringify(r.calls));
  }

  // 9. Settings problems throw instead, so PopClip opens the settings panel.
  for (const [args, name] of [
    [{ options: { ...BASE, apikey: "" } }, "missing key opens settings"],
    [{ options: { ...BASE, apikey: undefined } }, "unset key opens settings"],
    [{ options: BASE, throws: httpError(401, "x") }, "401 opens settings"],
    [{ options: BASE, throws: httpError(404, "x") }, "404 opens settings"],
  ]) {
    const r = await run({ input: "x", reply: ok("x"), ...args });
    check(name, !r.ok && r.error.opensSettings === true,
      r.ok ? `shown instead: ${shown(r)}` : `plain error: ${r.error.message}`);
  }
  {
    const r = await run({ input: "x", options: BASE, throws: httpError(429, "x") });
    check("rate limiting does not open settings",
      r.ok && !r.calls.showText[0][1], "429 wrongly opened settings");
  }

  console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
})();
