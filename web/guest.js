// Guest mode works on aggregate data in memory. No local API or shared history.
const PL = { android: "Android", ios: "iOS", web: "Web" };
const fmt = (n) => (n == null ? "—" : n.toLocaleString("ru-RU", { maximumFractionDigits: 2 }));
const days = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 86400000);
const short = (s) => s.slice(8) + "." + s.slice(5, 7);
const specs = [
  ["likes_user", "Лайки на DAU", /лайк\w*.*на dau|лайков на dau|likes_user/iu, ""],
  ["sessions_user", "Сессии на DAU", /сесси[ияй]* на dau|sessions_user/iu, ""],
  ["arppu", "ARPPU", /arppu/, "$"],
  ["arpu", "ARPU", /arpu|выручк[аиу] на пользователя/, "$"],
  ["conversion_rate", "Конверсия в сделку", /конверси|conversion/, "%"],
  ["revenue", "Выручка", /выруч|доход|комисси|revenue/, "$"],
  ["registrations", "Регистрации", /регистрац|новых пользовател|registrations/, ""],
  ["stickiness", "Stickiness", /stickiness|липкост/, "%"],
  ["churn", "Отток за неделю", /отток|churn/, "%"],
  ["mau", "MAU", /\bmau\b/, ""],
  ["wau", "WAU", /\bwau\b/, ""],
  ["ltv30", "LTV 30", /ltv/, "$"],
  ["traders", "Трейдеры", /трейдер|traders/, ""],
  ["trades", "Сделки", /сделк|сделок|trades/, ""],
  ["likes", "Лайки", /лайк|likes/, ""],
  ["posts", "Публикации", /пост[ыоа]|публикац|posts/, ""],
  ["sessions", "Сессии", /сесси|sessions/, ""],
  [
    "dau",
    "DAU",
    /\bdau\b|аудитори|пользовател|активн|посетител|анома|произошло|падени|упал|снизил|вчера|людей|человек|обзор|платформ|андроид|android|ios|web/,
    "",
  ],
];
const summaries = {
  valid_win: "Рост подтверждён",
  valid_loss: "Значимое снижение",
  invalid: "Нарушено распределение групп. Вывод ненадёжен",
  underpowered: "Мало данных",
  in_progress: "Тест продолжается",
  valid_no_effect: "Значимого эффекта не выявлено",
  guardrail_violation: "Пострадала защитная метрика. Внедрение рискованно",
};
export function analyze(question, { metrics, product, experiments }, previous = "") {
  const q = question.toLowerCase().replaceAll("ё", "е");
  const actions = [],
    datasets = [],
    sections = [];
  function add(title, lines, rows, chart) {
    const step = actions.push({
      label: title,
      time: new Date().toLocaleTimeString("ru-RU"),
      status: "Выполнено",
    });
    sections.push([title, ...lines].join("\n"));
    if (chart && rows.length) datasets.push({ step, rows, columns: Object.keys(rows[0]), chart });
  }
  const ts = [...q.matchAll(/\d{4}-\d\d-\d\d/g)].map((m) => m[0]);
  const last = product.dates.at(-1);
  let end = ts.at(-1) || last;
  const dm = q.match(/(?:^|\s)(\d{1,2})[./](\d\d)(?:\s|$)/);
  if (!ts.length && dm)
    end = product.dates.find((d) => short(d) === dm[1].padStart(2, "0") + "." + dm[2]) || "";
  const limit = Math.max(
    1,
    Math.min(
      150,
      Number(q.match(/(\d+)\s*(?:дн|день)/)?.[1]) || (/недел/.test(q) && !ts.length ? 7 : 28),
    ),
  );
  const start =
    ts.length > 1 ? ts[0] : product.dates[Math.max(0, product.dates.indexOf(end) - limit + 1)];
  const ab = /[аa]\s*[/\\-]\s*[bв]|тест|эксперимент|exp_/.test(q);
  const ret = /удержан|retention|возвращ|вернул|\bd(?:1|3|7|14|30)\b/.test(q);
  const specific = Object.keys(PL).filter(
    (p) =>
      q.includes(p) || (p === "android" && q.includes("андроид")) || (p === "web" && q.includes("веб")),
  );
  const pls = specific.length ? specific : Object.keys(PL);
  if (ab) {
    const named = experiments.filter(
      (e) => q.includes(e.experiment_id) || q.includes(e.name.toLowerCase()),
    );
    const tests = named.length ? named : experiments;
    add(
      "Эксперименты · " + tests.length,
      tests.map(
        (t) =>
          t.name +
          " — " +
          (t.experiment_id === "exp_aa_sanity"
            ? "A/A-проверка без изменения продукта. Не внедрять по этому результату"
            : summaries[t.verdict] || t.verdict) +
          ". " +
          (t.experiment_id === "exp_aa_sanity" ? "" : t.reason),
      ),
    );
  }
  if (!product.dates.includes(end) || !product.dates.includes(start) || start > end) {
    add("Проверьте даты", ["Учебные данные доступны с " + product.dates[0] + " по " + last + "."]);
  } else {
    if (ret) {
      const horizons = [1, 3, 7, 14, 30].filter((d) => new RegExp("\\bd" + d + "\\b").test(q));
      const rows = [],
        lines = [];
      for (const d of horizons.length ? horizons : [1, 3, 7]) {
        const point = [];
        for (const p of pls) {
          const cohort = metrics.cohorts.filter(
            (r) => r.platform === p && r.date >= start && days(end, r.date) >= d,
          );
          const sum = (key) => cohort.reduce((a, c) => a + c[key], 0);
          if (!sum("n")) continue;
          const rate = (100 * sum("d" + d)) / sum("n");
          point.push(PL[p] + " " + fmt(rate) + "%");
          rows.push({ day: "D" + d, platform: PL[p], rate });
        }
        lines.push("D" + d + " · " + (point.join(", ") || "нет полного окна наблюдения"));
      }
      add(
        "Удержание · " + short(start) + " – " + short(end),
        [...lines, "Учтены регистрации с полным окном. Возврат ровно в указанный день."],
        rows,
        {
          title: "Удержание по платформам",
          kind: "bar",
          x: "day",
          y: "rate",
          series: "platform",
          unit: "%",
        },
      );
    }
    const intent = specs.filter(([k, , re]) => q.includes(k) || re.test(q));
    let chosen = ab ? [] : ret ? intent.filter(([k]) => k === "dau" && q.includes("dau")) : intent;
    if (
      !ab &&
      !ret &&
      (!chosen.length || /^(а |и )/.test(q)) &&
      previous &&
      !/выруч|dau|arpu|конверси/.test(q)
    ) {
      const lastSpec = specs.find(
        ([k, , re]) => previous.toLowerCase().includes(k) || re.test(previous.toLowerCase()),
      );
      if (lastSpec) chosen = [lastSpec];
    }
    if (chosen.length > 1) {
      const keys = new Set(chosen.map(([k]) => k));
      chosen = chosen.filter(([k]) => {
        if (k === "dau") return /dau|аудитори|активных пользоват/.test(q) && !q.includes("на dau");
        if (k === "trades") return !keys.has("conversion_rate");
        if (k === "revenue") return !keys.has("arpu");
        return !keys.has(k + "_user");
      });
    }
    for (const [k, name, , unit] of chosen.slice(0, 3)) {
      const data = product.rows.filter((r) => r.date >= start && r.date <= end && Number.isFinite(r[k]));
      const dates = data.filter((r) => r.platform === "all").map((r) => r.date);
      const day = dates.at(-1);
      if (!day) {
        add(name, ["На выбранные даты нет завершённых наблюдений. Попробуйте более ранний период."]);
        continue;
      }
      const suffix = unit === "$" ? " $" : unit;
      const val = (n) => n * (unit === "%" ? 100 : 1);
      const by = (p, date) => product.rows.find((r) => r.date === date && r.platform === p)?.[k];
      const yesterday = product.dates[product.dates.indexOf(day) - 1];
      const notes = [];
      for (const p of [...(pls.length === 3 ? ["all"] : []), ...pls]) {
        const now = by(p, day),
          prev = by(p, yesterday);
        if (now == null) continue;
        const change = prev > 0 ? (now / prev - 1) * 100 : null;
        notes.push(
          (PL[p] || "Всего") +
            " — " +
            fmt(val(now)) +
            suffix +
            (change == null
              ? ""
              : " (" + (change > 0 ? "+" : "") + fmt(change) + "% к " + short(yesterday) + ")"),
        );
      }
      if (k === "dau" && pls.length === 3) {
        const diff = (p) => by(p, day) - by(p, yesterday);
        const p = pls.slice().sort((a, b) => Math.abs(diff(b)) - Math.abs(diff(a)))[0];
        if (Number.isFinite(diff(p)) && diff(p) !== 0)
          notes.push(
            "Самое большое изменение за день на " +
              PL[p] +
              " (" +
              (diff(p) > 0 ? "+" : "") +
              fmt(diff(p)) +
              "). Сначала проверьте полноту сбора событий. Причина по этим числам не установлена.",
          );
      }
      const rows = data
        .filter((r) => pls.includes(r.platform))
        .map((r) => ({ date: r.date, platform: PL[r.platform], value: val(r[k]) }));
      if (dates.length > 1 && pls.length === 3)
        notes.push(
          "За период " +
            short(dates[0]) +
            " – " +
            short(day) +
            " диапазон по продукту от " +
            fmt(val(Math.min(...dates.map((d) => by("all", d))))) +
            suffix +
            " до " +
            fmt(val(Math.max(...dates.map((d) => by("all", d))))) +
            suffix +
            ".",
        );
      add(name + " · " + short(day), notes, rows, {
        title: name + " по платформам",
        x: "date",
        y: "value",
        series: "platform",
        unit,
        kind: dates.length === 1 ? "bar" : "line",
      });
    }
  }
  if (!sections.length)
    add("Чем я могу помочь?", [
      "Это демо на учебных данных. Спросите «Почему упал DAU?», «Какая выручка на Android?» или «Сравни удержание D7». ",
    ]);
  return { answer: sections.join("\n\n"), datasets, graphs: [], actions };
}

const cache = new Map(),
  reports = new Map();
let job = {};
async function load(name) {
  if (!cache.has(name))
    cache.set(
      name,
      fetch("./" + name + ".json")
        .then((r) => {
          if (!r.ok) throw Error("Не удалось загрузить учебные данные");
          return r.json();
        })
        .catch((e) => {
          cache.delete(name);
          throw e;
        }),
    );
  return cache.get(name);
}
const html = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\n", "<br>");
const invite =
  typeof window === "undefined" ? null : /^#chat\?invite=([a-f0-9]{64})$/.exec(window.location.hash)?.[1];
export const family = !!invite;
if (family) window.history.replaceState(null, "", "#chat");
class ChatError extends Error {}
async function askServer(question, result, history) {
  if (question.length > 6000) throw new ChatError("Сократите сообщение до 6000 символов.");
  const response = await fetch(
    "https://pulse-qwen-family.goodlygrass5.chatgpt.site/api/" + (family ? "chat" : "public"),
    {
      method: "POST",
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      headers: { "Content-Type": "application/json", ...(family ? { "X-Family": invite } : {}) },
      body: JSON.stringify({
        question,
        history: history.slice(-5).map(({ question, answer }) => ({
          question: question.slice(0, 1000),
          answer: answer.slice(0, 1800),
        })),
        context: result.answer.startsWith("Чем я могу")
          ? ""
          : (
              "Валюта денежных метрик — доллары США (USD). Пиши суммы в формате 4 $ без пересчёта.\n" +
              result.answer +
              "\n" +
              JSON.stringify(result.datasets.map((d) => d.rows.slice(-90)))
            ).slice(0, 8000),
      }),
      signal: AbortSignal.timeout(95000),
    },
  );
  const data = await response.json();
  if (response.ok && data.answer?.trim()) return data.answer;
  const errors = {
    denied: "Приглашение недействительно. Попросите новую ссылку.",
    daily: "На сегодня использованы все 30 запросов. Лимит обновится в полночь по Москве.",
    busy: "Подождите 4 секунды и повторите вопрос.",
    key: "NeuralDeep отклонил ключ. Сообщите владельцу ссылки.",
    balance: "Недостаточно средств на счёте NeuralDeep.",
    provider_limit: "Qwen занят. Попробуйте через минуту.",
  };
  throw new ChatError(errors[data.code] || "Qwen временно недоступен. Повторите вопрос позже.");
}
export async function askModel(key, q, result, history) {
  const resp = await fetch("https://api.neuraldeep.ru/v1/chat/completions", {
    method: "POST",
    redirect: "error",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
    body: JSON.stringify({
      model: "qwen4-35b-a3b",
      max_tokens: 1100,
      messages: [
        {
          role: "system",
          content:
            "Ты аналитик учебного приложения Пульс. Отвечай по-русски короткими абзацами без разметки. Данные синтетические. Денежные метрики указаны в долларах США (USD). Пиши суммы в формате 4 $ без пересчёта. Числа бери только из приложенных расчётов. Если данных мало, укажи ограничения. Не выдавай гипотезы за причины.",
        },
        ...history.flatMap((h) => [
          { role: "user", content: h.question.slice(0, 1500) },
          { role: "assistant", content: h.answer.slice(0, 2000) },
        ]),
        {
          role: "user",
          content:
            q +
            "\n\nЛокальные расчёты:\n" +
            result.answer +
            "\n" +
            JSON.stringify(result.datasets.map((d) => d.rows.slice(-90))).slice(0, 12000),
        },
      ],
    }),
    signal: AbortSignal.timeout(90000),
  });
  if (!resp.ok) throw Error("NeuralDeep " + resp.status);
  const text = (await resp.json()).choices?.[0]?.message?.content;
  if (!text?.trim()) throw Error("Пустой ответ");
  return text;
}
async function run(id, { question, key, previous = [] }) {
  try {
    const [metrics, product, experiments] = await Promise.all(
      ["metrics", "product", "experiments"].map(load),
    );
    const history = previous.map((id) => reports.get(id)).filter(Boolean);
    const result = analyze(question, { metrics, product, experiments }, history.at(-1)?.question);
    job.actions = result.actions;
    {
      const op = {
        time: new Date().toLocaleTimeString("ru-RU"),
        label: "Ответ Qwen",
        status: "В работе",
      };
      result.actions.push(op);
      try {
        const answer =
          family || !key
            ? await askServer(question, result, history)
            : await askModel(key, question, result, history);
        op.status = "Готово";
        result.answer = answer;
      } catch (e) {
        op.status = "Ошибка подключения";
        if (family || !key) throw e;
        result.answer =
          "Qwen не ответил. Проверьте ключ и лимит. Ниже локальный расчёт.\n\n" + result.answer;
      }
    }
    result.answer_html = html(result.answer);
    reports.set(id, { id, question, state: "Готово", ...result });
    job = { ...job, state: "done" };
  } catch (e) {
    job = {
      ...job,
      state: "error",
      error: e instanceof ChatError ? e.message : "Проверьте подключение и повторите запрос.",
    };
  }
}
export async function api(url, data) {
  if (["product", "experiments", "metrics"].includes(url)) return load(url);
  if (url === "status")
    return {
      job: { ...job, actions: job.actions?.map((a) => ({ ...a })) },
      configured: true,
      model: "Qwen · NeuralDeep",
    };
  if (url === "ask") {
    if (job.state === "running") throw Error("Дождитесь ответа");
    if (/sk-[a-z0-9_-]{10,}/i.test(data.question))
      throw Error("Не вставляйте ключ в вопрос. Используйте настройки.");
    const id = new Date().toISOString().replace("T", "_").replaceAll(":", "-");
    job = { id, state: "running", question: data.question, actions: [] };
    void run(id, data);
    return { id };
  }
  if (url === "reports")
    return [...reports.values()].reverse().map(({ id, state, question }) => ({ id, state, question }));
  if (url.startsWith("reports/")) return reports.get(url.slice(8));
  if (url === "power") return power(data);
  throw Error("Раздел недоступен");
}
function power({ kind, baseline, sd, delta, alpha, power, sample }) {
  if (!(
    sample >= 2 &&
    Number.isInteger(sample) &&
    power >= 0.5 &&
    power <= 0.999 &&
    alpha >= 0.001 &&
    alpha <= 0.2 &&
    delta > 0 &&
    (kind === "binary" ? baseline > 0 && baseline + delta <= 1 : sd > 0)
  ))
    throw Error("Проверьте параметры");
  const cdf = (x) => {
    const t = 1 / (1 + 0.2316419 * Math.abs(x)),
      v =
        0.39894228 *
        Math.exp((-x * x) / 2) *
        t *
        (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return x >= 0 ? 1 - v : v;
  };
  function inv(p) {
    let lo = -9,
      hi = 9;
    for (let i = 0; i < 60; i++) {
      let m = (lo + hi) / 2;
      if (cdf(m) < p) lo = m;
      else hi = m;
    }
    return hi;
  }
  const e =
    kind === "binary"
      ? 2 * (Math.asin(Math.sqrt(baseline + delta)) - Math.asin(Math.sqrt(baseline)))
      : delta / sd;
  const z = inv(1 - alpha / 2),
    d = Math.sqrt(sample / 2) * e;
  return {
    required: Math.max(2, Math.ceil(2 * ((z + inv(power)) / e) ** 2)),
    power: cdf(d - z) + cdf(-z - d),
  };
}
