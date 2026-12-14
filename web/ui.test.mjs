import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { build } from "esbuild";
import {
  describeStep,
  intervalScales,
  intervalGeometry,
  isFinal,
  togglePin,
  readPrefs,
  retentionStyle,
} from "./analysis.js";

function luminance(hex) {
  const rgb = hex
    .slice(1)
    .match(/../g)
    .map((n) => parseInt(n, 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}
test("Подписи на шкале удержания от 0 до 100% читаемы, ноль и пропуск различаются", () => {
  let prev = 1;
  for (const n of [null, ...Array.from({ length: 1001 }, (_, i) => i / 1000)]) {
    const style = retentionStyle(n);
    const a = luminance(style.color),
      b = luminance(style.background);
    assert.ok(
      (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5,
      "Недостаточный контраст для " + n,
    );
    if (n !== null) {
      assert.ok(b <= prev);
      prev = b;
    }
  }
  assert.notDeepEqual(retentionStyle(0), retentionStyle(null));
});
const sample = {
  name: "Регистрация",
  hypothesis: "Пример",
  primary_metric: "conversion",
  experiment_id: "test",
  alpha: 0.05,
  verdict: "valid_win",
  metric_type: "binary",
  effect: {
    control_mean: 0.2,
    treatment_mean: 0.25,
    ci_low: 0.01,
    ci_high: 0.09,
    abs_diff: 0.05,
    p_value_holm: 0.015,
    rel_diff: 0.25,
  },
  groups: { control: 100, treatment: 99 },
  daily: [],
  distribution: { labels: [], control: [], treatment: [] },
  design: { kind: "binary", baseline: 0.2, delta: 0.05, alpha: 0.05, sample: 99, sd: 1 },
  checks: [],
  plan: { power: 0.8 },
  start_date: "2026-12-01",
  end_date: "2026-12-14",
};
test("Интервалы симметричны, каждому типу метрики соответствует своя шкала", () => {
  const scales = intervalScales([
    sample,
    { metric_type: "continuous", effect: { abs_diff: -2, ci_low: -4, ci_high: 0 } },
  ]);
  assert.ok(scales.binary < 1 && scales.continuous > 4);
  const g = intervalGeometry(sample.effect, scales.binary);
  assert.ok(g.left > 50 && g.left < g.point && g.point < g.left + g.width && g.left + g.width < 100);
  assert.equal(intervalGeometry({ ci_low: -1, ci_high: 1, abs_diff: 0 }, 2).point, 50);
  assert.equal(intervalGeometry({ ci_low: null, ci_high: 1, abs_diff: 0 }, 2), null);
  assert.equal(isFinal(sample), true);
  for (const verdict of ["invalid", "underpowered", "in_progress"])
    assert.equal(isFinal({ ...sample, verdict }), false);
  assert.equal(isFinal({ ...sample, experiment_id: "exp_aa_sanity" }), false);
});
test("Статусы шагов и раскрытие SQL", () => {
  const step = { label: "SQL · SELECT 1", status: "В работе" };
  assert.equal(describeStep(step, "running").kind, "waiting");
  assert.equal(describeStep(step, "error").kind, "failed");
  assert.equal(describeStep(step, "archive").kind, "unknown");
  assert.equal(describeStep({ ...step, status: "Ошибка — нет строк" }, "done").kind, "failed");
  assert.equal(describeStep({ ...step, status: "Выполнено" }, "done").detail, "SELECT 1");
});
test("Закрепление, открепление и повреждённые настройки", () => {
  assert.deepEqual(togglePin(["old"], "new"), ["new", "old"]);
  assert.deepEqual(togglePin(["old"], "old"), []);
  assert.deepEqual(
    readPrefs(
      {
        getItem() {
          throw Error();
        },
      },
      "k",
      [],
    ),
    [],
  );
  assert.deepEqual(
    readPrefs(
      {
        getItem() {
          return "false";
        },
      },
      "k",
      [],
    ),
    [],
  );
});

// Isolated component tests. No live server, browser, external assets or API credentials.
test("Панель, график, контекст, история и A/B на фиктивных данных", async (t) => {
  const result = await build({
    entryPoints: ["src.jsx"],
    bundle: true,
    write: false,
    outdir: "test-bundle",
    minify: true,
    charset: "utf8",
  });
  const dom = new JSDOM('<!DOCTYPE html><div id="root"></div>', {
    runScripts: "outside-only",
    pretendToBeVisual: true,
    url: "https://unit.invalid/",
  });
  const w = dom.window,
    d = w.document;
  t.after(() => w.close());
  let narrow = false;
  w.matchMedia = (q) => ({
    matches: narrow && q.includes("max-width"),
    addEventListener() {},
    removeEventListener() {},
  });
  w.scrollTo = () => {};
  w.ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
  Object.defineProperty(w.HTMLElement.prototype, "clientWidth", {
    get() {
      return 612;
    },
  });
  Object.defineProperty(w.HTMLElement.prototype, "clientHeight", {
    get() {
      return parseInt(this.style.height) || 300;
    },
  });
  w.HTMLCanvasElement.prototype.getContext = () => ({
    measureText(str) {
      return { width: 7 * String(str).length };
    },
  });
  w.HTMLDialogElement.prototype.show = function () {
    this.open = true;
  };
  w.HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
    this.dataset.modal = "true";
  };
  w.HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  const errors = [];
  w.addEventListener("error", (e) => errors.push(e.message));
  const dates = Array.from({ length: 10 }, (_, i) => "2026-11-" + String(i + 1).padStart(2, "0"));
  let metrics = {
    rows: dates.flatMap((date, i) =>
      ["all", "android", "ios", "web"].flatMap((platform, j) =>
        ["dau", "revenue", "conversion_rate"].map((metric) => ({
          date,
          platform,
          metric,
          value: metric === "conversion_rate" ? 0.15 : (j === 0 ? 6 : 2) * (i + 10),
        })),
      ),
    ),
    end: dates.at(-1),
    cohorts: dates.map((date) => ({
      date,
      platform: "android",
      n: 100,
      d1: 32,
      d3: 20,
      d7: 0,
      d14: 0,
      d30: 0,
    })),
  };
  const rid = "2026-12-10_10-05-03_123",
    action = { label: "SQL · SELECT 1", time: "10:30:05", status: "Выполнено" };
  const fixtures = {
    metrics,
    status: { job: {}, model: "Qwen", configured: true },
    reports: [{ id: rid, state: "Готово", question: "Отчёт про DAU" }],
    ["reports/" + rid]: { graphs: [], datasets: [], actions: [action], answer_html: "<p>Ответ</p>" },
    experiments: [sample],
    product: { dates, rows: [], events: [] },
    power: { power: 0.8, required: 100 },
  };
  const sent = [];
  w.fetch = async (url, options) => {
    const path = url.slice(5);
    if (path === "ask") {
      const body = JSON.parse(options.body);
      sent.push(body);
      fixtures.status.job = { id: rid, state: "done", question: body.question, actions: [action] };
      return { ok: true, json: async () => ({ id: rid }) };
    }
    if (!Object.hasOwn(fixtures, path)) throw Error(path);
    return { ok: true, json: async () => structuredClone(fixtures[path]) };
  };
  const $ = (css) => d.querySelector(css);
  const btn = (label) => [...d.querySelectorAll("button")].find((b) => b.textContent.includes(label));
  const wait = async (check) => {
    for (let i = 0; i < 160; i++) {
      if (errors.length) assert.fail(errors[0]);
      if (check()) return;
      await new Promise((r) => setTimeout(r, 16));
    }
    assert.fail("Не найдено " + check + " · " + d.body.textContent.slice(-470));
  };
  const click = async (node) => {
    assert.ok(node);
    node.click();
    await new Promise((r) => setTimeout(r, 18));
  };
  w.eval(result.outputFiles.find((o) => o.path.endsWith(".js")).text);
  await wait(() => $(".trend-panel svg") && $(".audience [role=img] svg"));
  await click(btn("7 дней"));
  assert.equal($(".retention th[scope=row]").textContent, "10.11");
  assert.equal($(".retention tbody tr td[title]").textContent, "—");
  assert.ok($(".retention td[title='32 из 100']"));
  await click(btn("Конверсия"));
  assert.equal($(".active .steady").textContent, "0%");
  assert.equal($(".active .steady svg"), null);
  await click(btn("Выручка"));
  await wait(() => btn("Выручка").getAttribute("aria-pressed") === "true");
  const plot = $(".trend-panel [role=img] svg");
  for (const kind of ["mousedown", "mouseup", "click"])
    plot.dispatchEvent(new w.MouseEvent(kind, { bubbles: true, clientX: 310, clientY: 155 }));
  await wait(() => $("dialog[open] textarea"));
  assert.match($("textarea").value, /Выручка.*2026-11-07/);
  await click($('[aria-label="Закрыть панель"]'));
  const picker = $(".ask-point select");
  assert.equal(picker.options.length, 8);
  picker.value = "0";
  picker.dispatchEvent(new w.Event("change", { bubbles: true }));
  await wait(() => $("dialog[open] textarea"));
  assert.match($("textarea").value, /Выручка.*2026-11-04.*Android.*iOS.*Web/);
  assert.equal(sent.length, 0);
  await click($('[aria-label="Развернуть чат"]'));
  assert.ok($(".wide"));
  assert.ok($('dialog[data-modal="true"]'));
  assert.ok($('[aria-label="Свернуть чат"]'));
  await click($('[aria-label="Закрыть панель"]'));
  assert.equal($("dialog"), null);
  assert.equal(btn("Выручка").getAttribute("aria-pressed"), "true");
  await click(btn("Спросить агента"));
  assert.match($("textarea").value, /Выручка/);
  await click($('[aria-label="Отправить"]'));
  await wait(() => $(".run-head")?.textContent.includes("Идёт анализ"));
  await click($('[aria-label="Закрыть панель"]'));
  await wait(() => btn("Ответ готов"));
  await click(btn("Ответ готов"));
  await wait(() => $(".mini-report iframe"));
  assert.match($(".steps").textContent, /SELECT 1/);
  assert.equal(sent.length, 1);
  await click(btn("Весь отчёт"));
  await wait(() => $(".report .run-head"));
  await click($(".run-head"));
  assert.match($(".report .steps").textContent, /SELECT 1/);
  await click($(".recent-row .pin"));
  assert.deepEqual(JSON.parse(w.localStorage.getItem("pulse.pins")), [rid]);
  await click(btn("A/B-тесты"));
  await wait(() => $(".whisker"));
  assert.match($(".ci-cell").textContent, /5 п. п./);
  await click(btn("Регистрация"));
  assert.ok($(".trialname"));
  narrow = true;
  await click(btn("Разобрать с Qwen"));
  assert.ok($('dialog[data-modal="true"]'));
  assert.match($("textarea").value, /check_ab_test.*test/);
  $("textarea").dispatchEvent(
    new w.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
  );
  await wait(() => !$("dialog"));
  assert.ok($(".trialname"));
  await click(btn("Удержание"));
  await click(btn("По платформам"));
  await wait(() => $(".retention [role=img] svg"));
  await click(btn("Метрики"));
  await wait(() => $(".studio .stage"));
  await click(btn("Графики"));
  await wait(() => $(".charttypes"));
  await click(btn("Настройки"));
  assert.ok($(".key-panel"));
  await click(btn("Чат с аналитиком"));
  await wait(() => $(".chat textarea"));
  assert.match($(".chat textarea").value, /check_ab_test/);
  await click($(".agent-head [aria-label='Новый чат']"));
  assert.equal($(".chat textarea").value, "");
  assert.ok($(".prompts"));
  assert.equal(sent.length, 1);
  assert.deepEqual(errors, []);
});
