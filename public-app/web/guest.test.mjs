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
test("Денежные показатели в USD без пересчёта", () => {
  const product = {
    ...payload.product,
    rows: payload.product.rows.map((r) => ({ ...r, arpu: 4, arppu: 4, revenue: 4, ltv30: 4 })),
  };
  for (const q of ["Выручка на пользователя", "ARPPU", "Выручка", "LTV 30"]) {
    const result = analyze(q, { ...payload, product });
    assert.ok(result.answer.includes("4 $"), q);
    assert.equal(result.datasets[0].chart.unit, "$");
    assert.equal(result.datasets[0].rows[0].value, 4);
  }
  assert.ok(payload.experiments.some((e) => e.primary_metric === "revenue_per_user_usd"));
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
for (const family of [true, false])
  test(family ? "Диалог по приглашению" : "Публичный Qwen с графиком без ввода ключа", async (t) => {
    const dom = new JSDOM(read("../index.html", "utf8"), {
      runScripts: "outside-only",
      pretendToBeVisual: true,
      url:
        "https://demo.invalid/pulse-analytics-demo/#chat" + (family ? "?invite=" + "f".repeat(64) : ""),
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
    let sent;
    w.fetch = async (url, options) => {
      if (
        url ===
        "https://pulse-qwen-family.goodlygrass5.chatgpt.site/api/" + (family ? "chat" : "public")
      ) {
        sent = options;
        return {
          ok: true,
          json: async () => ({
            answer: family ? "Овощное рагу <script>bad()</script>" : "Ответ сервера про Android",
          }),
        };
      }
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
    if (family) {
      await wait(() => d.body.textContent.includes("Овощное рагу"));
      assert.equal(w.location.hash, "#chat");
      assert.equal(sent.headers["X-Family"], "f".repeat(64));
      assert.equal(JSON.parse(sent.body).context, "");
      assert.equal(sent.headers.Authorization, undefined);
      assert.ok(!JSON.stringify(w.localStorage).includes("f".repeat(64)));
      assert.ok(!d.querySelector(".guest-result script"));
    } else {
      await wait(() => $(".guest-result svg"));
      assert.match($(".guest-result").textContent, /Ответ сервера про Android/);
      assert.ok(JSON.parse(sent.body).context.includes("Android"));
      assert.equal(sent.headers["X-Family"], undefined);
      assert.equal(sent.headers.Authorization, undefined);
    }
    assert.deepEqual(requests.sort(), ["./experiments.json", "./metrics.json", "./product.json"]);
    assert.doesNotMatch(JSON.stringify(w.localStorage), /пользователей/);
  });
