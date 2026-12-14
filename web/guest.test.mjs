import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync as read } from "node:fs";
import { JSDOM } from "jsdom";
import { analyze, api } from "./guest.js";
const payload = Object.fromEntries(
  ["product", "metrics", "experiments"].map((name) => [name, JSON.parse(read("../" + name + ".json"))]),
);
test("Учебные расчёты", () => {
  const dau = analyze("Почему упало число активных пользователей?", payload);
  assert.match(dau.answer, /Android/);
  assert.equal(dau.datasets[0].rows.length, 84);
  assert.equal(analyze("Сравни выручку по платформам за неделю", payload).datasets[0].rows.length, 21);
  assert.equal(analyze("Удержание D7", payload).datasets[0].rows.length, 3);
  assert.match(analyze("Какие A\/B-тесты можно внедрять?", payload).answer, /A\/A/);
  assert.match(analyze("Неизвестный запрос", payload).answer, /демо/);
});
test("Калькулятор выборки", async () => {
  const r = await api("power", {
    kind: "binary",
    baseline: 0.1,
    delta: 0.02,
    alpha: 0.05,
    power: 0.8,
    sample: 2500,
  });
  assert.ok(r.required > 3500 && r.required < 4100);
});
test("Собранный сайт работает из подкаталога, расчёт и отчёт без ключа", async (t) => {
  const dom = new JSDOM(read("../index.html", "utf8"), {
    runScripts: "outside-only",
    pretendToBeVisual: true,
    url: "https://demo.invalid/pulse-analytics-demo/#chat",
  });
  const w = dom.window,
    d = w.document;
  t.after(() => w.close());
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  w.scrollTo = () => {};
  w.ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
  Object.defineProperty(w.HTMLElement.prototype, "clientWidth", {
    get() {
      return 320;
    },
  });
  Object.defineProperty(w.HTMLElement.prototype, "clientHeight", {
    get() {
      return parseInt(this.style.height) || 300;
    },
  });
  w.HTMLCanvasElement.prototype.getContext = () => ({
    measureText(s) {
      return { width: s.length * 7 };
    },
  });
  const requests = [];
  w.fetch = async (url) => {
    requests.push(url);
    const name = url.slice(2, -5);
    assert.ok(payload[name]);
    return { ok: true, json: async () => payload[name] };
  };
  const wait = async (check) => {
    for (let i = 0; i < 220; i++) {
      if (check()) return;
      await new Promise((r) => setTimeout(r, 25));
    }
    assert.fail(d.body.textContent.slice(-260));
  };
  const $ = (s) => d.querySelector(s);
  w.eval(read("../assets/src.js", "utf8"));
  await wait(() => $(".prompts button"));
  $(".prompts button").click();
  await wait(() => $(".compose .primary:enabled"));
  $(".compose .primary").click();
  await wait(() => $(".guest-result svg"));
  assert.match($(".guest-result").textContent, /Android/);
  assert.deepEqual(requests.sort(), ["./experiments.json", "./metrics.json", "./product.json"]);
  assert.doesNotMatch(JSON.stringify(w.localStorage), /пользователей/);
});
