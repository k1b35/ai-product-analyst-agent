import React, { useState as state, useEffect as effect, useRef as ref } from "react";
import { createRoot } from "react-dom/client";
import { Analyst, Timeline } from "./Analyst";
import {
  pointQuestion,
  retentionStyle,
  intervalGeometry,
  intervalScales,
  isFinal,
  togglePin,
  readPrefs,
} from "./analysis";
import {
  PanelLeft,
  Pin,
  PinOff,
  Sparkles,
  FileText,
  MousePointer2,
  CheckCircle2,
  LoaderCircle,
} from "lucide-react";
import { ec, options, chartNames, palette, seriesColor } from "./plots";
import { FlaskConical, SlidersHorizontal, ChartLine as Trend, ArrowLeft, Save, Info } from "lucide-react";
import {
  LayoutDashboard,
  ChartNoAxesCombined,
  MessageSquareText,
  Files,
  Settings2,
  Plus,
  ArrowUpRight,
  ArrowDownRight,
  Users,
  Wallet,
  MousePointerClick,
  CalendarDays,
  KeyRound,
  Eye,
  EyeOff,
  ExternalLink,
  Menu,
  X,
  Search,
  ChartColumn,
  ChartSpline,
  Activity,
  ChevronRight,
  Database,
  Check,
} from "lucide-react";
import "./style.css";
const colors = palette,
  platforms = ["android", "ios", "web"],
  names = ["Android", "iOS", "Web"],
  days = [1, 3, 7, 14, 30];
const metrics = [
  ["dau", "Активные пользователи", "DAU", Users],
  ["revenue", "Выручка", "Комиссии", Wallet],
  ["conversion_rate", "Конверсия", "В сделку", MousePointerClick],
];
const routes = [
  "overview",
  "retention",
  "chat",
  "reports",
  "settings",
  "metrics",
  "charts",
  "experiments",
];
const readRoute = () => Math.max(0, routes.indexOf(location.hash.slice(1)));
const titles = [
  "Обзор продукта",
  "Удержание",
  "Чат с аналитиком",
  "Исследования",
  "Настройки",
  "Метрики",
  "Графики",
  "A/B-тесты",
];
const icons = [
  LayoutDashboard,
  ChartNoAxesCombined,
  MessageSquareText,
  Files,
  Settings2,
  Trend,
  SlidersHorizontal,
  FlaskConical,
];
const num = (n, k = 0) => (n == null ? "—" : n.toLocaleString("ru-RU", { maximumFractionDigits: k }));
const pct = (x) => (x == null ? "—" : num(x * 100, 1) + "%");
const value = (x, k) =>
  x == null ? "—" : k === "conversion_rate" ? pct(x) : num(x) + (k === "revenue" ? " ₽" : "");
const date = (s) => s.slice(8, 10) + "." + s.slice(5, 7);
const pretty = (s) =>
  new Date(s + "T00:00:00").toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
const stamp = (id) => date(id) + " · " + id.slice(11, 16).replace("-", ":");
import { api, family } from "./guest.js";
function Plot({ option, height = 315, label, onPoint }) {
  const el = ref(),
    plot = ref();
  effect(() => {
    let c = (plot.current = ec.init(el.current, null, { renderer: "svg" }));
    let r = new ResizeObserver(() => c.resize());
    r.observe(el.current);
    return () => {
      r.disconnect();
      c.dispose();
    };
  }, []);
  effect(() => {
    plot.current.setOption(option, true);
  }, [option]);
  effect(() => {
    if (!onPoint) return;
    const chart = plot.current,
      zr = chart.getZr();
    const select = (event) => {
      const point = [event.offsetX, event.offsetY];
      if (!chart.containPixel({ gridIndex: 0 }, point)) return;
      const index = Math.round(chart.convertFromPixel({ xAxisIndex: 0 }, point[0]));
      if (Number.isInteger(index)) onPoint(index);
    };
    zr.on("click", select);
    return () => zr.off("click", select);
  }, [onPoint]);
  return (
    <div
      ref={el}
      role={label ? "img" : undefined}
      aria-label={label}
      style={{ height, width: "100%", minWidth: 0 }}
    />
  );
}
const axis = {
  axisLine: { show: false },
  axisTick: { show: false },
  axisLabel: { color: "#625e76", hideOverlap: true },
  splitLine: { show: false },
};
function Graph({ labels, lines, metric, bar = false, rate = false, onPoint }) {
  const format = (v) => (rate ? pct(v) : value(v, metric));
  return (
    <Plot
      label={metric}
      onPoint={onPoint}
      height={onPoint ? 283 : 315}
      option={{
        animationDuration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 330,
        color: colors,
        textStyle: { fontFamily: "Segoe UI" },
        grid: {
          left: 6,
          right: 18,
          bottom: bar ? 12 : 48,
          top: 56,
          outerBoundsMode: "same",
          outerBoundsContain: "axisLabel",
        },
        legend: {
          type: "scroll",
          right: 78,
          top: 4,
          left: 0,
          icon: "circle",
          itemWidth: 10,
          itemHeight: 10,
          itemGap: 14,
          textStyle: { color: "#435461", fontSize: 12 },
        },
        tooltip: { trigger: "axis", renderMode: "richText", confine: true, valueFormatter: format },
        toolbox: {
          right: 0,
          feature: {
            restore: { title: "Сбросить масштаб" },
            saveAsImage: { title: "Сохранить SVG", type: "svg", name: metric, backgroundColor: "#fff" },
          },
        },
        xAxis: {
          ...axis,
          type: "category",
          data: labels,
          boundaryGap: bar,
          axisLabel: { ...axis.axisLabel, formatter: (s) => (/^\d{4}-/.test(s) ? date(s) : s) },
        },
        yAxis: {
          ...axis,
          type: "value",
          min: 0,
          axisLabel: { ...axis.axisLabel, formatter: format },
          splitLine: { show: true, lineStyle: { color: "#e6ecef", type: "dashed" } },
        },
        dataZoom: bar
          ? []
          : [
              { type: "inside", zoomOnMouseWheel: "ctrl", moveOnMouseMove: true },
              {
                type: "slider",
                height: 17,
                bottom: 6,
                showDetail: false,
                borderColor: "#ecf0f3",
                fillerColor: "#7450df16",
                handleSize: 15,
              },
            ],
        series: lines.map((l, i) => ({
          name: l.name,
          type: bar ? "bar" : "line",
          color: seriesColor(l.name, i),
          data: l.data,
          showSymbol: labels.length < 10,
          areaStyle: onPoint && !bar ? { opacity: 0.055 } : undefined,
          symbol: "circle",
          symbolSize: 6,
          barMaxWidth: 50,
          lineStyle: { width: 2.7 },
          itemStyle: { borderRadius: bar ? [5, 5, 0, 0] : 0 },
          emphasis: { focus: "series" },
        })),
      }}
    />
  );
}
function Seg({ items, active, set }) {
  return (
    <div className="seg">
      {items.map((x, i) => (
        <button
          key={i}
          aria-pressed={active === i}
          className={active === i ? "sel" : ""}
          onClick={() => set(i)}
        >
          {x}
        </button>
      ))}
    </div>
  );
}
function Retention({ data, start }) {
  let [pl, setPl] = state("all"),
    [view, setView] = state(0);
  const rows = data.cohorts.filter((r) => r.date >= start);
  const age = (d) => (Date.parse(data.end) - Date.parse(d)) / 86400000;
  const sum = (arr, k) => arr.reduce((s, r) => s + r[k], 0);
  const daily = age(start) < 7;
  const groups = {};
  for (let r of rows) {
    if (pl !== "all" && r.platform !== pl) continue;
    let k = Math.floor(age(r.date) / (daily ? 1 : 7));
    (groups[k] ??= []).push(r);
  }
  const weekly = Object.values(groups).map((a) => ({
    date: a[0].date,
    end: a.at(-1).date,
    n: sum(a, "n"),
    vals: days.map((d) => (age(a.at(-1).date) < d ? null : sum(a, "d" + d) / sum(a, "n"))),
  }));
  const lines = platforms.map((p, i) => ({
    name: names[i],
    data: days.map((d) => {
      let a = rows.filter((r) => r.platform === p && age(r.date) >= d);
      return a.length ? sum(a, "d" + d) / sum(a, "n") : null;
    }),
  }));
  return (
    <section className="panel retention">
      <div className="row wrap">
        <div>
          <h2>Удержание пользователей</h2>
          <p>Возврат ровно на N-й день после регистрации</p>
        </div>
        <Seg items={["Когорты", "По платформам"]} active={view} set={setView} />
      </div>
      {!view ? (
        <>
          <div className="row wrap retention-controls">
            <select aria-label="Платформа" value={pl} onChange={(e) => setPl(e.target.value)}>
              <option value="all">Все платформы</option>
              {platforms.map((x, i) => (
                <option key={x} value={x}>
                  {names[i]}
                </option>
              ))}
            </select>
            <small className="heat-key" aria-label="Чем темнее ячейка, тем выше удержание">
              Ниже
              {[0, 0.1, 0.2, 0.3, 0.4, 0.7, 1].map((level) => (
                <span key={level} style={retentionStyle(level)} />
              ))}
              Выше
            </small>
          </div>
          <div className="scroll" role="region" aria-label="Удержание по когортам" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th>Регистрация</th>
                  <th>Размер</th>
                  {days.map((d) => (
                    <th key={d}>D{d}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {weekly.map((w) => (
                  <tr key={w.date}>
                    <th scope="row">
                      {date(w.date)}
                      {w.date !== w.end ? " – " + date(w.end) : ""}
                    </th>
                    <td>{num(w.n)}</td>
                    {w.vals.map((v, i) => (
                      <td
                        key={i}
                        title={
                          v == null
                            ? "Окно наблюдения не завершено"
                            : num(Math.round(v * w.n)) + " из " + num(w.n)
                        }
                        style={retentionStyle(v)}
                      >
                        {pct(v)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            {daily ? "Когорты по дням регистрации." : "Каждая строка — до 7 дней регистрации."} Прочерк
            означает, что окно наблюдения ещё не завершилось.
          </p>
        </>
      ) : (
        <>
          <Graph labels={days.map((d) => "D" + d)} lines={lines} metric="Retention" rate bar />
          <p>
            На каждом сроке учитываются регистрации с полным окном наблюдения. Нажмите на платформу в
            легенде, чтобы скрыть её.
          </p>
        </>
      )}
    </section>
  );
}
const Dashboard = React.memo(function Dashboard({ data, period, setPeriod, page, ask }) {
  const [idx, pick] = state(0),
    [kind, change] = state(0);
  const dates = [...new Set(data.rows.map((r) => r.date))].slice(-[7, 28, 90][period]);
  const map = new Map(data.rows.map((r) => [[r.date, r.metric, r.platform].join(), r.value]));
  const series = (k, p = "all") => dates.map((d) => map.get([d, k, p].join()) ?? null);
  const metric = metrics[idx][0],
    lines = platforms.map((p, i) => ({ name: names[i], data: series(metric, p) }));
  const dist = platforms.map((p, i) => ({ name: names[i], value: series("dau", p).at(-1) }));
  const total = series("dau").at(-1);
  const label = idx === 0 ? "DAU" : metrics[idx][1];
  const askDate = (i) => {
    const day = dates[i];
    if (!day) return;
    const values = lines.map((l) => [l.name, formatMetric(l.data[i], metric).trimEnd()]);
    ask(pointQuestion(label, day, values), label + " · " + pretty(day));
  };
  return (
    <>
      <div className="row wrap heading">
        <div>
          <h1>{titles[page]}</h1>
          <p>
            <CalendarDays size={15} />
            {pretty(dates[0])} — {pretty(dates.at(-1))} {data.end.slice(0, 4)}
          </p>
        </div>
        <Seg items={["7 дней", "28 дней", "90 дней"]} active={period} set={setPeriod} />
      </div>
      {!page && (
        <>
          <div className="kpis">
            {metrics.map(([k, name, sub, Icon], i) => {
              let arr = series(k),
                v = arr.at(-1),
                old = arr.at(-2),
                delta = v != null && old ? (v - old) / old : null,
                Arrow = delta > 0 ? ArrowUpRight : ArrowDownRight;
              return (
                <button
                  key={k}
                  aria-pressed={i === idx}
                  className={"kpi panel " + (i === idx ? "active" : "")}
                  onClick={() => pick(i)}
                >
                  <div className="inline">
                    <i>
                      <Icon size={18} />
                    </i>
                    {name}
                    {i === idx && <CheckCircle2 size={17} className="active-mark" />}
                  </div>
                  <div className="row">
                    <strong>{value(v, k)}</strong>
                    <div className="spark">
                      <Plot
                        height={42}
                        option={{
                          animation: false,
                          grid: { top: 4, bottom: 3, right: 1, left: 1 },
                          xAxis: { type: "category", show: false, boundaryGap: false },
                          yAxis: { type: "value", scale: true, show: false },
                          series: [
                            {
                              type: "line",
                              data: arr,
                              symbol: "none",
                              color: ["#7140d6", "#c46022", "#07806d"][i],
                              lineStyle: { width: 2.25 },
                              areaStyle: { opacity: 0.075 },
                            },
                          ],
                        }}
                      />
                    </div>
                  </div>
                  <small>
                    <em className={!delta ? "steady" : delta < 0 ? "red" : "green"}>
                      {delta != null && delta !== 0 && <Arrow aria-hidden="true" size={14} />}
                      {delta == null ? "—" : (delta > 0 ? "+" : "") + pct(delta)}
                    </em>
                    {delta == null ? "Нет сравнения" : "к " + pretty(dates.at(-2))}
                  </small>
                </button>
              );
            })}
          </div>
          <div className="panels">
            <section className="panel trend-panel">
              <div className="row">
                <div>
                  <h2>{["Динамика DAU", "Динамика выручки", "Конверсия в сделку"][idx]}</h2>
                  <p>По платформам · за {dates.length} дн.</p>
                </div>
                <Seg
                  items={[
                    <ChartSpline size={17} aria-label="Линии" />,
                    <ChartColumn size={17} aria-label="Столбцы" />,
                  ]}
                  active={kind}
                  set={change}
                />
              </div>
              <Graph labels={dates} lines={lines} metric={metric} bar={!!kind} onPoint={askDate} />
              <div className="ask-point">
                <small>
                  <MousePointer2 size={15} />
                  Нажмите на график, чтобы обсудить дату
                </small>
                <div className="inline">
                  <select
                    aria-label="Дата для анализа"
                    value=""
                    onChange={(e) => {
                      if (e.target.value) askDate(Number(e.target.value));
                    }}
                  >
                    <option value="" disabled>
                      Выбрать дату
                    </option>
                    {dates.map((d, i) => (
                      <option key={d} value={i}>
                        {pretty(d)}
                      </option>
                    ))}
                  </select>
                  <button className="text-action" onClick={() => askDate(dates.length - 1)}>
                    <Sparkles size={15} />
                    Разобрать {pretty(data.end)}
                  </button>
                </div>
              </div>
            </section>
            <section className="panel audience">
              <h2>Аудитория</h2>
              <p>Доля DAU · {pretty(data.end)}</p>
              <Plot
                height={193}
                label="Доли платформ"
                option={{
                  color: colors,
                  tooltip: {
                    trigger: "item",
                    renderMode: "richText",
                    confine: true,
                    formatter: (p) =>
                      p.name + "  " + num(p.value) + " · " + (total ? pct(p.value / total) : "—"),
                  },
                  series: [
                    {
                      type: "pie",
                      radius: ["67%", "87%"],
                      label: { show: false },
                      data: dist,
                      padAngle: 2,
                      itemStyle: { borderRadius: 4 },
                    },
                  ],
                  graphic: [
                    {
                      type: "text",
                      left: "center",
                      top: "40%",
                      style: { text: num(total), font: "bold 25px Segoe UI", fill: "#172934" },
                    },
                    {
                      type: "text",
                      left: "center",
                      top: "56%",
                      style: { text: "DAU", font: "12px Segoe UI", fill: "#657685" },
                    },
                  ],
                }}
              />
              {dist.map((x, i) => (
                <div className="dist" key={i}>
                  <span>
                    <b style={{ background: colors[i] }} />
                    {x.name}
                  </span>
                  <strong>{num(x.value)}</strong>
                  <span>{total && x.value != null ? pct(x.value / total) : "—"}</span>
                </div>
              ))}
            </section>
          </div>
        </>
      )}
      <Retention data={data} start={dates[0]} />
      <button
        className="secondary"
        onClick={() =>
          ask(
            "Проанализируй DAU и Retention D1, D3, D7 по платформам за период " +
              dates[0] +
              " — " +
              data.end +
              ". Когорты по регистрации, возврат ровно на указанный день.",
          )
        }
      >
        <MessageSquareText size={17} /> Обсудить период с агентом
      </button>
    </>
  );
});
function Report({ id, archive = false }) {
  const [data, put] = state(null),
    [view, set] = state(0),
    [err, error] = state("");
  effect(() => {
    api("reports/" + id)
      .then(put)
      .catch((e) => error(e.message));
  }, [id]);
  const extra = data?.datasets?.filter((r) => r.chart) || [];

  return (
    <div className="report">
      {archive && data?.actions && <Timeline archive actions={data.actions} state="archive" />}
      <div className="row wrap">
        <Seg
          active={view}
          set={set}
          items={["Отчёт", "Графики" + (data ? " · " + (data.graphs.length + extra.length) : "")]}
        />
      </div>
      {err && <p>{err}</p>}
      {view === 0 ? (
        data ? (
          <section className="panel guest-result">
            <small>{data.question}</small>
            <div>{data.answer}</div>
            {extra.map((d) => (
              <div key={d.step}>
                <h2>{d.chart.title}</h2>
                <Visual rows={d.rows} spec={d.chart} height={290} />
              </div>
            ))}
          </section>
        ) : (
          <p>Загрузка…</p>
        )
      ) : data?.graphs.length || extra.length ? (
        <>
          {extra.map((d) => (
            <section key={d.step} className="panel">
              <h2>{d.chart.title}</h2>
              <p>
                Шаг {d.step} · {d.rows.length} строк · {d.chart.x} × {d.chart.y} {d.chart.unit}
              </p>
              <Visual rows={d.rows} spec={d.chart} />
            </section>
          ))}
          {data.graphs.map((g) => (
            <section className="panel" key={g.key}>
              <h2>
                {g.key === "dau" ? "DAU" : "Retention " + (g.key === "bars" ? "" : g.key.toUpperCase())}
              </h2>
              <p>Данные из шага {g.step} · методика описана в отчёте</p>
              <Graph
                labels={g.axis}
                lines={g.lines}
                metric={g.key}
                bar={g.key === "bars"}
                rate={g.key !== "dau"}
              />
            </section>
          ))}
        </>
      ) : (
        <section className="panel">
          {data
            ? "Для этого отчёта нет готовых графиков. Попробуйте выбрать его таблицу в конструкторе."
            : "Загрузка…"}
        </section>
      )}
    </div>
  );
}
function Key({ token, setToken, status }) {
  const [show, toggle] = state(false);
  return (
    <section className="panel key-panel">
      <h2>Доступ к NeuralDeep</h2>
      <p>
        Qwen работает по личному ключу NeuralDeep. Для демо ключ не требуется. Вводите только свой ключ.
        Для отключения очистите поле.
      </p>
      <div className="field">
        <KeyRound size={18} />
        <input
          placeholder="API-ключ NeuralDeep"
          aria-label="API-ключ"
          type={show ? "text" : "password"}
          autoComplete="off"
          value={token}
          onChange={(e) => setToken(e.target.value.trim())}
        />
        <button aria-label="Показать или скрыть" onClick={() => toggle(!show)}>
          {show ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </div>
      <p>
        {token ? "Ключ введён. " : ""}Хранится в памяти вкладки до перезагрузки. Вопрос, контекст и
        результаты инструментов отправляются провайдеру. Возможен расход токенов.
      </p>
    </section>
  );
}
const catalog = {
  dau: ["DAU", "Уникальные активные за день", ""],
  wau: ["WAU", "Уникальные активные за 7 дней, включая выбранный", ""],
  mau: ["MAU", "Уникальные активные за 30 дней, включая выбранный", ""],
  stickiness: ["Stickiness", "DAU / MAU за скользящие 30 дней", "%"],
  registrations: ["Регистрации", "Новые пользователи за день", ""],
  churn: ["Отток за неделю", "Доля активных предыдущих 7 дней, не вернувшихся в последние 7 дней", "%"],
  revenue: ["Выручка", "Сумма комиссий за день", "₽"],
  arpu: ["ARPU", "Комиссии за день / DAU", "₽"],
  arppu: ["ARPPU", "Комиссии за день / пользователи с положительной комиссией", "₽"],
  ltv30: [
    "LTV 30",
    "Сумма комиссий за дни 0–29 / все регистрации в эту дату. Только полные 30 дней.",
    "₽",
  ],
  sessions: ["Сессии", "Количество сессий за день", ""],
  sessions_user: ["Сессии на DAU", "Сессии / активные за день", ""],
  posts: ["Публикации", "События публикации из daily_activity", ""],
  likes: ["Лайки", "Полученные лайки по дате публикации в posts. История доступна за 30 дней.", ""],
  likes_user: [
    "Лайки на DAU",
    "Лайки на постах по дате публикации / DAU. История публикаций доступна за 30 дней.",
    "",
  ],
  traders: ["Трейдеры", "Пользователи со сделкой за день", ""],
  trades: ["Сделки", "Количество сделок за день", ""],
  conversion_rate: ["Конверсия", "Пользователи со сделкой / DAU", "%"],
};
const fieldName = (k) =>
  catalog[k]?.[0] ||
  {
    date: "Дата",
    platform: "Платформа",
    cohort_date: "Дата когорты",
    stage: "Этап",
    count: "Количество",
  }[k] ||
  k;
const formatMetric = (n, k) =>
  n == null ? "—" : catalog[k][2] === "%" ? pct(n) : num(n, 2) + " " + catalog[k][2];
function Select({ label, items, value, set }) {
  return (
    <label className="control">
      {label}
      <select value={value} onChange={(e) => set(e.target.value)}>
        {Object.entries(items).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}
const byPlatform = { all: "Все платформы", android: "Android", ios: "iOS", web: "Web" };
function shift(d, n) {
  return new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
}
function prevMonth(d) {
  const t = new Date(d),
    day = t.getUTCDate();
  t.setUTCDate(1);
  t.setUTCMonth(t.getUTCMonth() - 1);
  const max = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(day, max));
  return t.toISOString().slice(0, 10);
}
function DateFilter({ dates, start, end, change }) {
  return (
    <div className="dates">
      <input
        type="date"
        aria-label="С даты"
        min={dates[0]}
        max={end}
        value={start}
        onChange={(e) => {
          if (e.target.validity.valid && e.target.value) change([e.target.value, end]);
        }}
      />{" "}
      —{" "}
      <input
        type="date"
        aria-label="По дату"
        min={start}
        max={dates.at(-1)}
        value={end}
        onChange={(e) => {
          if (e.target.validity.valid && e.target.value) change([start, e.target.value]);
        }}
      />
    </div>
  );
}
function funnel(events, start, end, pl) {
  const a = events.filter(
    (r) => r.signup >= start && r.signup <= end && (pl === "all" || r.platform === pl),
  );
  return ["signup", "activation", "trade"].map((k, i) => ({
    stage: ["Регистрация", "Первая активность", "Первая сделка"][i],
    count: a.filter((r) => r[k] && r[k] <= end).reduce((s, r) => s + r.n, 0),
  }));
}
function Visual({ rows, spec, height = 335 }) {
  const o = options(rows, spec);
  if (o.error)
    return (
      <div className="empty">
        <Info size={20} />
        {o.error}
      </div>
    );
  return <Plot option={o} height={height} label={spec.title} />;
}
function Change({ v, old }) {
  if (v == null || !old) return <span className="dim">—</span>;
  const diff = v / old - 1;
  return (
    <span className="delta">
      {diff > 0 ? "+" : ""}
      {pct(diff)}
    </span>
  );
}
const Metrics = React.memo(function Metrics({ product, ask }) {
  const { dates, rows, events } = product;
  const [[start, end], change] = state([dates.at(-28) || dates[0], dates.at(-1)]);
  const [average, compare] = state(0);
  const [key, select] = state("arpu"),
    [pl, setPl] = state("all"),
    [idx, set] = state(1);
  const chosen = rows.filter((r) => r.platform === pl),
    last = chosen.find((r) => r.date === end) || {};
  const prev = [shift(end, -1), shift(end, -7), prevMonth(end)][idx],
    baseline = chosen.find((r) => r.date === prev) || {};
  const range = rows
    .filter(
      (r) =>
        r.date >= start && r.date <= end && (pl === "all" ? r.platform !== "all" : r.platform === pl),
    )
    .map((r) => ({
      ...r,
      platform: byPlatform[r.platform],
      [key]: r[key] == null ? null : r[key] * (catalog[key][2] === "%" ? 100 : 1),
    }));
  const labels = Object.fromEntries(Object.keys(catalog).map((k) => [k, fieldName(k)]));
  const stages = funnel(events, start, end, pl);
  const length = (Date.parse(end) - Date.parse(start)) / 86400000 + 1;
  const olderStart = shift(start, -length),
    olderEnd = shift(start, -1);
  const periodMean = (a, b) => {
    const subset = chosen.filter((r) => r.date >= a && r.date <= b);
    if (subset.length !== length) return {};
    return Object.fromEntries(
      Object.keys(catalog).map((k) => [
        k,
        subset.some((r) => r[k] == null) ? null : subset.reduce((sum, r) => sum + r[k], 0) / length,
      ]),
    );
  };
  const current = average ? periodMean(start, end) : last;
  const reference = average ? periodMean(olderStart, olderEnd) : baseline;
  const obs = chosen.filter((r) => r.date >= start && r.date <= end && r[key] != null);
  return (
    <>
      <h1>Метрики продукта</h1>
      <div className="filters panel">
        <DateFilter {...{ start, end, dates, change }} />
        <Select label="Платформа" value={pl} set={setPl} items={byPlatform} />
        <Seg items={["День", "WoW", "MoM"]} active={idx} set={set} />
      </div>
      <div className="studio">
        <section className="panel">
          <div className="row wrap">
            <Select label="Показатель" items={labels} value={key} set={select} />
            <div>
              <strong className="mega">{formatMetric(last[key], key)}</strong>{" "}
              <Change v={last[key]} old={baseline[key]} />
            </div>
          </div>
          <p>{catalog[key][1]}</p>
          {key === "ltv30" && !obs.length && (
            <button
              className="back"
              onClick={() => change([dates.at(-57) || dates[0], dates.at(-30) || dates.at(-1)])}
            >
              Показать последние зрелые когорты →
            </button>
          )}
          <Visual
            rows={range}
            spec={{
              kind: start === end ? "bar" : "line",
              x: "date",
              y: key,
              series: "platform",
              title: fieldName(key),
              unit: catalog[key][2],
            }}
          />
          <p>
            На {pretty(end)} относительно {pretty(prev)} ·{" "}
            {pl === "all" ? "итог по всем платформам" : byPlatform[pl]}.{" "}
            {obs.length > 0 &&
              "На графике доступны наблюдения с " +
                pretty(obs[0].date) +
                " по " +
                pretty(obs.at(-1).date)}
          </p>
          <button
            className="secondary"
            onClick={() =>
              ask(
                "Проверь динамику " +
                  fieldName(key) +
                  " с " +
                  start +
                  " по " +
                  end +
                  " (" +
                  byPlatform[pl] +
                  "). " +
                  catalog[key][1] +
                  ". Построй график и объясни изменения.",
              )
            }
          >
            Обсудить метрику <ArrowUpRight size={16} />
          </button>
        </section>
        <section className="panel">
          <h2>Воронка регистрации</h2>
          <p>Регистрации в периоде и действия до {pretty(end)} включительно</p>
          {stages.map((s, i) => (
            <div key={i} className="stage">
              <div className="row">
                {s.stage}
                <strong>{num(s.count)}</strong>
              </div>
              <div className="track">
                <div
                  style={{
                    width: (s.count / (stages[0].count || 1)) * 100 + "%",
                    background: colors[i],
                  }}
                />
              </div>
              <p>{stages[0].count ? pct(s.count / stages[0].count) : "—"} от регистраций</p>
            </div>
          ))}
          <p>
            У новых участников было меньше времени для сделки. Этапы относятся к одной группе регистраций.
          </p>
        </section>
      </div>
      <section className="panel">
        <div className="row wrap">
          <h2>Сравнение метрик</h2>
          <Seg items={["На дату", "Среднее за период"]} active={average} set={compare} />
        </div>
        {average && (
          <p>
            Среднее дневных значений за выбранные даты и за предыдущие {length} дн. У каждого дня равный
            вес. Если период неполный, значение не выводится.
          </p>
        )}
        <p>Нажмите на показатель для детализации. Прочерк — нет полного окна или базы сравнения.</p>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Метрика</th>
                <th>{average ? date(start) + " – " + date(end) : pretty(end)}</th>
                <th>{average ? date(olderStart) + " – " + date(olderEnd) : pretty(prev)}</th>
                <th>Изменение</th>
              </tr>
            </thead>
            <tbody>
              {Object.keys(catalog).map((k) => (
                <tr
                  className={k === key ? "picked" : "pick"}
                  key={k}
                  onClick={() => {
                    select(k);
                    window.scrollTo(0, 0);
                  }}
                >
                  <td>
                    <button title={catalog[k][1]}>{fieldName(k)}</button>
                  </td>
                  <td>{formatMetric(current[k], k)}</td>
                  <td>{formatMetric(reference[k], k)}</td>
                  <td>
                    <Change v={current[k]} old={reference[k]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
});
function reduceData(rows, x, y, series, agg) {
  if (!agg) return rows;
  const groups = new Map();
  for (let r of rows) {
    if (r[y] == null) continue;
    let key = JSON.stringify([r[x], r[series]]),
      g = groups.get(key) || { row: r, n: 0, sum: 0 };
    g.n++;
    g.sum += r[y];
    groups.set(key, g);
  }
  return Array.from(groups.values(), (g) => ({
    ...g.row,
    [y]: agg === "sum" ? g.sum : agg === "avg" ? g.sum / g.n : g.n,
  }));
}
const Builder = React.memo(function Builder({ product, ask, reports }) {
  const storageKey = "pulse-demo.views.v1";
  const [saved, saveList] = state(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) || "[]");
    } catch {
      return [];
    }
  });
  const [hint, notify] = state(""),
    pending = ref(null);
  function persist(list) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(list));
      saveList(list);
      notify("Сохранено в этом браузере");
    } catch {
      notify("Браузер не разрешил сохранение");
    }
  }
  function restore(c) {
    if (c.rid !== rid) {
      if (c.rid) pending.current = c;
      setRid(c.rid);
      setSets([]);
      tell("");
    }
    src(c.source);
    kindSet(c.kind);
    setX(c.x);
    setY(c.y);
    setSeries(c.series);
    setAggregation(c.agg);
    setTitle(c.title);
    setPlatform(c.pl);
    change([c.start, c.end]);
    notify("");
  }
  const [rid, setRid] = state(""),
    [source, src] = state("product"),
    [sets, setSets] = state([]),
    [message, tell] = state(""),
    [kind, kindSet] = state("line"),
    [x, setX] = state("date"),
    [y, setY] = state("arpu"),
    [series, setSeries] = state("platform"),
    [agg, setAggregation] = state(""),
    [title, setTitle] = state(""),
    [pl, setPlatform] = state("all");
  const [[start, end], change] = state([product.dates.at(-28) || product.dates[0], product.dates.at(-1)]);
  const pool = product.rows
    .filter(
      (r) =>
        r.date >= start && r.date <= end && (pl === "all" ? r.platform !== "all" : r.platform === pl),
    )
    .map((r) => ({ ...r, platform: byPlatform[r.platform] }));
  const setsMap = {
    product: { rows: pool, name: "Метрики по дням" },
    funnel: { rows: funnel(product.events, start, end, pl), name: "Воронка регистраций" },
  };
  for (let s of sets)
    setsMap[s.step] = { ...s, name: "Шаг " + s.step + " · " + s.columns.join(", ").slice(0, 68) };
  const set = setsMap[source] || setsMap.product;
  const fields = set.columns || Object.keys(set.rows[0] || {});
  const numeric = fields.filter((f) =>
    source === "product" ? Object.hasOwn(catalog, f) : set.rows.some((r) => Number.isFinite(r[f])),
  );
  const opts = (lst) => Object.fromEntries(lst.map((k) => [k, !rid ? fieldName(k) : k]));
  function reset(k, d) {
    src(k);
    let first = d.rows[0] || {},
      keys = d.columns || Object.keys(first);
    const n = keys.find((c) => d.rows.some((r) => Number.isFinite(r[c])));
    const spec = d.chart;
    kindSet(spec?.kind || (k === "funnel" ? "funnel" : keys.includes("date") ? "line" : "bar"));
    setX(spec?.x || keys[0]);
    setY(spec?.y || (k === "product" ? "arpu" : n || ""));
    setSeries(spec?.series ?? (keys.includes("platform") && keys[0] !== "platform" ? "platform" : ""));
    setAggregation("");
    setTitle(spec?.title || "");
  }
  effect(() => {
    let live = true;
    if (!rid) return;
    tell("Загрузка результатов…");
    api("reports/" + rid)
      .then((d) => {
        if (!live) return;
        setSets(d.datasets);
        tell(d.datasets.length ? "" : "В отчёте нет полных табличных результатов.");
        if (
          pending.current?.rid === rid &&
          d.datasets.some((z) => String(z.step) === pending.current.source)
        )
          pending.current = null;
        else if (d.datasets.length) reset(String(d.datasets[0].step), d.datasets[0]);
      })
      .catch((e) => live && tell(e.message));
    return () => {
      live = false;
    };
  }, [rid]);
  function preset(k) {
    if (k === kind) return;
    kindSet(k);
    if (!rid && k === "funnel") {
      reset("funnel", setsMap.funnel);
      return;
    }
    const field = source === "funnel" ? "arpu" : y;
    if (!rid) src("product");
    setY(field);
    if (["line", "bar", "heatmap"].includes(kind) && ["line", "bar", "heatmap"].includes(k)) {
      if (k === "heatmap" && !series && !rid) {
        setX("date");
        setSeries("platform");
      }
      return;
    }
    setAggregation("");
    if (!rid) {
      const xField =
        {
          scatter: field === "sessions_user" ? "arpu" : "sessions_user",
          histogram: field,
          boxplot: "platform",
          pie: "platform",
        }[k] || "date";
      setX(xField);
      setSeries(["line", "bar", "heatmap", "scatter"].includes(k) ? "platform" : "");
      if (k === "pie") {
        const additive = ["sessions", "revenue", "registrations", "posts", "likes", "trades"].includes(
          field,
        );
        setAggregation(additive ? "sum" : "avg");
      }
    } else if (k === "scatter") setX(numeric.find((n) => n !== y) || y);
  }
  const group = ["boxplot", "histogram", "pie", "funnel"].includes(kind) ? "" : series;
  const unit =
    source === "product" && agg !== "count"
      ? catalog[y]?.[2] || ""
      : set.chart?.y === y
        ? set.chart.unit
        : "";
  const scaled =
    source === "product" && unit === "%"
      ? set.rows.map((r) => ({ ...r, [y]: r[y] == null ? null : r[y] * 100 }))
      : set.rows;
  const data = reduceData(scaled, x, y, group, agg);
  const spec = {
    title: title || (!rid ? fieldName(y) : y || "Значение") + " · " + chartNames[kind],
    kind,
    x,
    y,
    series: group,
    unit,
  };
  const config = { rid, source, kind, x, y, series, agg, title, pl, start, end };
  const signature = JSON.stringify(config);
  const isSaved = saved.some((c) => JSON.stringify(c.config) === signature);
  const valid = !message && !options(data, spec).error;
  return (
    <>
      <div className="row wrap heading">
        <h1>Конструктор графиков</h1>
        <button
          className="primary"
          disabled={!valid || isSaved}
          onClick={() => persist([{ name: spec.title, config }, ...saved])}
        >
          {isSaved ? <Check size={16} /> : <Save size={16} />}
          {isSaved ? "Сохранено" : "Сохранить вид"}
        </button>
      </div>
      {hint && <p role="status">{hint}</p>}
      {saved.length > 0 && (
        <div className="saved">
          {saved.map((v, i) => (
            <div key={i}>
              <button title={v.name} onClick={() => restore(v.config)}>
                {v.name}
              </button>
              <button
                aria-label={"Убрать вид " + v.name}
                onClick={() => persist(saved.filter((_, n) => n !== i))}
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
      <section className="panel">
        <div className="filters">
          <Select
            label="Источник"
            items={{
              "": "Учебная база",
              ...Object.fromEntries(
                reports.map((r) => [r.id, stamp(r.id) + " · " + r.question.slice(0, 52)]),
              ),
            }}
            value={rid}
            set={(v) => {
              pending.current = null;
              setRid(v);
              setSets([]);
              tell("");
              reset("product", setsMap.product);
            }}
          />
          <Select
            label="Набор данных"
            items={Object.fromEntries(
              Object.entries(setsMap)
                .filter(([k]) => (rid ? !isNaN(+k) : isNaN(+k)))
                .map(([k, d]) => [k, d.name]),
            )}
            value={source}
            set={(k) => reset(k, setsMap[k])}
          />
        </div>
        {!rid && (
          <div className="filters">
            <DateFilter dates={product.dates} {...{ start, end, change }} />
            <Select label="Фильтр" items={byPlatform} value={pl} set={setPlatform} />
          </div>
        )}
      </section>
      {message ? (
        <p>{message}</p>
      ) : (
        <>
          <div className="charttypes">
            {Object.entries(chartNames).map(([k, n]) => (
              <button key={k} className={kind === k ? "chosen" : ""} onClick={() => preset(k)}>
                {n}
              </button>
            ))}
          </div>
          <div className="studio">
            <section className="panel">
              <div className="row wrap">
                <h2>{spec.title}</h2>
                <small>Строк · {data.length}</small>
              </div>
              <p>
                {kind === "histogram" ? "Распределение " + y : fieldName(x) + " × " + fieldName(y)} {unit}{" "}
                {group ? " · " + fieldName(group) : ""}
              </p>
              {kind === "pie" && agg === "avg" && <p>Доли рассчитаны от суммы средних по категориям.</p>}
              <Visual rows={data} spec={spec} height={390} />
              {kind === "boxplot" && (
                <p>Усы — минимум и максимум, границы ящика — квартили, линия — медиана.</p>
              )}
              <button
                className="secondary"
                disabled={!valid}
                onClick={() =>
                  ask(
                    "Построй график «" +
                      spec.title +
                      "», тип " +
                      kind +
                      ", X — " +
                      x +
                      ", Y — " +
                      y +
                      (group ? ", разбивка по " + group : "") +
                      (agg ? ", агрегация " + agg : "") +
                      (rid
                        ? ". Источник — шаг " +
                          source +
                          " отчёта " +
                          rid +
                          ". Восстанови по исходному вопросу: " +
                          reports.find((r) => r.id === rid)?.question
                        : ". Период " + start + " — " + end + ", " + byPlatform[pl]) +
                      ". Проверь данные и дай интерпретацию.",
                  )
                }
              >
                Обсудить с аналитиком <ArrowUpRight size={16} />
              </button>
            </section>
            <section className="panel config">
              <h2>Параметры</h2>
              <label className="control">
                Заголовок
                <input
                  value={title}
                  placeholder="Автоматически"
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              {kind !== "histogram" && (
                <Select
                  label="Ось X"
                  items={opts(kind === "scatter" ? numeric : fields)}
                  value={x}
                  set={(v) => {
                    if (v === series) setSeries("");
                    setX(v);
                  }}
                />
              )}
              <Select
                label="Значение Y"
                items={opts(numeric)}
                value={y}
                set={(v) => {
                  if (v === series) setSeries("");
                  setY(v);
                }}
              />
              {["line", "bar", "scatter", "heatmap"].includes(kind) && (
                <Select
                  label="Разбивка"
                  items={{ "": "Без разбивки", ...opts(fields.filter((k) => k !== x && k !== y)) }}
                  value={group}
                  set={setSeries}
                />
              )}
              {!["histogram", "boxplot", "scatter"].includes(kind) && (
                <Select
                  label="Агрегация"
                  items={{
                    "": "Исходные строки",
                    avg: "Среднее строк",
                    sum: "Сумма",
                    count: "Количество",
                  }}
                  value={agg}
                  set={setAggregation}
                />
              )}
              <p>
                Наведите курсор на точки. Стрелка в правом углу сохраняет SVG. Пустые наблюдения
                пропускаются.
              </p>
            </section>
          </div>
          <details className="panel">
            <summary>Данные графика · до 100 строк</summary>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {[...new Set([x, y, group].filter(Boolean))].map((k) => (
                      <th key={k}>{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.slice(0, 100).map((r, i) => (
                    <tr key={i}>
                      {[...new Set([x, y, group].filter(Boolean))].map((k) => (
                        <td key={k}>{r[k] ?? "—"}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </>
  );
});
const verdicts = {
  valid_win: "Победа",
  invalid: "Ошибка SRM",
  in_progress: "Идёт тест",
  underpowered: "Мало данных",
  valid_loss: "Снижение",
  guardrail_violation: "Побочный ущерб",
  valid_no_effect: "Нет значимости",
  aa: "Сигнал A/A",
  aa_ok: "Контроль A/A",
};
const outcome = (r) =>
  r.experiment_id === "exp_aa_sanity" ? (r.effect.p_value_holm < r.alpha ? "aa" : "aa_ok") : r.verdict;
const statusStyle = (v) =>
  v === "valid_win"
    ? "good"
    : ["guardrail_violation", "invalid", "aa", "valid_loss"].includes(v)
      ? "bad"
      : "neutral";
const pval = (n) => (n == null ? "—" : n < 0.0001 ? "< 0,0001" : num(n, 4));
const labelCheck = {
  design_preregistered: "План теста",
  srm: "Распределение групп",
  pre_period_balance: "До эксперимента",
  outcome_coverage: "Покрытие",
  full_weeks: "Длительность",
  sample_size: "Размер выборки",
  achieved_mde: "Доступный MDE",
  multiple_metrics: "Поправка Холма",
  cuped: "CUPED",
  heavy_tails: "Тяжёлые хвосты",
};
function Badge({ r }) {
  return <span className={"badge " + statusStyle(outcome(r))}>{verdicts[outcome(r)] || r.verdict}</span>;
}
function CalculatorPage({ initial }) {
  const [v, set] = state(
      initial || {
        kind: "binary",
        baseline: 0.1,
        delta: 0.02,
        sd: 10,
        alpha: 0.05,
        power: 0.8,
        sample: 2000,
      },
    ),
    [answer, put] = state(null),
    [err, warn] = state("");
  const binary = v.kind === "binary";
  effect(() => {
    let alive = true;
    put(null);
    const t = setTimeout(() => {
      api("power", { ...v, baseline: binary ? v.baseline : 0.1, sd: binary ? 1 : v.sd })
        .then((r) => {
          if (alive) {
            put(r);
            warn("");
          }
        })
        .catch(() => {
          if (alive)
            warn(
              "Проверьте значения. База плюс MDE не должны превышать 100%. Введите положительные числа, мощность от 50 до 99,9%, α от 0,1 до 20%.",
            );
        });
    }, 240);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [v]);
  function field(k, n, scale = 1) {
    return (
      <label className="control">
        {n}
        <input
          type="number"
          min={0}
          step={k === "sample" ? 1 : "any"}
          value={v[k] === null ? "" : Number((v[k] * scale).toFixed(6))}
          onChange={(e) =>
            set({ ...v, [k]: e.target.value === "" ? null : Number(e.target.value) / scale })
          }
        />
      </label>
    );
  }
  return (
    <section className="panel">
      <div className="row wrap">
        <h2>Калькулятор выборки</h2>
        <Seg
          items={["Конверсия", "Среднее"]}
          active={binary ? 0 : 1}
          set={(n) => set({ ...v, kind: n ? "continuous" : "binary", delta: n ? 2 : 0.02 })}
        />
      </div>
      <p>Двусторонняя проверка · две равные группы · планирование до запуска</p>
      <div className="inputs">
        {binary ? field("baseline", "Базовая конверсия, %", 100) : field("sd", "Стандартное отклонение")}
        {field("delta", binary ? "MDE, п.п." : "MDE, ед.", binary ? 100 : 1)}
        {field("alpha", "Уровень α, %", 100)}
        {field("power", "Целевая мощность, %", 100)}
        {field("sample", "Доступно в группе")}
      </div>
      {answer ? (
        <div className="stats">
          <Stat title="Нужно на группу" v={num(answer.required)} />
          <Stat title="Всего участников" v={num(answer.required * 2)} />
          <Stat title="Мощность при доступном n" v={pct(answer.power)} />
        </div>
      ) : (
        <p>{err || "Расчёт…"}</p>
      )}
      <p>
        Для долей используется преобразование Коэна h, для средних — нормальное приближение. Расчёт для
        заданного MDE без поправки на несколько метрик. Результат не меняет исходный план эксперимента.
      </p>
    </section>
  );
}
function Stat({ title, v, hint }) {
  return (
    <div>
      <small>{title}</small>
      <strong>{v}</strong>
      {hint && <p>{hint}</p>}
    </div>
  );
}
function EffectLabel({ r, scale }) {
  const { effect: e } = r,
    binary = r.metric_type === "binary";
  const box = intervalGeometry(e, scale);
  if (!box) return <>—</>;
  const unit = binary ? " п. п." : " ₽";
  const val = (n) => (n > 0 ? "+" : "") + num(n * (binary ? 100 : 1), 2);
  const text = pct(1 - r.alpha) + " ДИ от " + val(e.ci_low) + " до " + val(e.ci_high) + unit;
  const diagnostic = !isFinal(r);
  return (
    <div title={text} className={"ci-cell " + (diagnostic ? "diagnostic" : statusStyle(outcome(r)))}>
      <strong>
        {val(e.abs_diff)}
        {unit}
      </strong>
      <div className="whisker" role="img" aria-label={text}>
        <span style={{ left: box.left + "%", width: box.width + "%" }} />
        <b style={{ left: box.point + "%" }} />
      </div>
      <small>
        {val(e.ci_low)} … {val(e.ci_high)}
        {unit}
      </small>
    </div>
  );
}
function Trial({ r, ask, back }) {
  const [mode, chart] = state(0),
    e = r.effect,
    binary = r.metric_type === "binary",
    aa = outcome(r).startsWith("aa"),
    invalid = r.verdict === "invalid";
  const measure = (x) => (binary ? pct(x) : num(x, 2) + " ₽");
  const diff = (x) => (x > 0 ? "+" : "") + num(x * (binary ? 100 : 1), 2) + (binary ? " п.п." : " ₽");
  const means = [e.control_mean, e.treatment_mean],
    groups = ["control", "treatment"],
    labels = ["Контроль", "Тест"];
  const scale = Math.max(Math.abs(e.ci_low), Math.abs(e.ci_high), 0.00001) * 1.17;
  const at = (n) => 50 + (50 * n) / scale + "%";
  const series = groups.map((g, i) => ({
    name: labels[i],
    data: mode ? r.distribution[g] : r.daily.map((d) => d[g]),
  }));
  return (
    <>
      <button className="back" onClick={back}>
        <ArrowLeft size={15} /> К экспериментам
      </button>
      <div className="row wrap">
        <Badge r={r} />
        <button
          className="primary"
          onClick={() =>
            ask(
              "Вызови check_ab_test для " +
                r.experiment_id +
                ". Объясни валидность, эффекты и риски. " +
                (aa
                  ? "Это контрольный A/A, не рекомендуй внедрение."
                  : "Дай рекомендацию для продакт-менеджера."),
            )
          }
        >
          Разобрать с аналитиком <ArrowUpRight size={16} />
        </button>
      </div>
      <h1 className="trialname">{r.name}</h1>
      <p>
        {r.hypothesis} · {r.status === "running" ? "план " : ""}
        {date(r.start_date)} — {date(r.end_date)} · {r.primary_metric}
      </p>
      <section className="panel">
        <div className={"callout " + statusStyle(outcome(r))}>
          {aa
            ? (outcome(r) === "aa"
                ? "Ложноположительный результат в A/A. В учебном сценарии изменения нет. Проверьте частоту ошибок на серии A/A."
                : "Контрольная проверка без изменения продукта.") +
              " Исходный вердикт: " +
              r.verdict
            : r.reason}
        </div>
        <div className="stats">
          {groups.map((g, i) => (
            <Stat
              key={g}
              title={labels[i]}
              v={measure(means[i])}
              hint={num(r.groups[g]) + " участников"}
            />
          ))}
          <Stat
            title={invalid ? "Наблюдаемая разница" : "Разница групп"}
            v={diff(e.abs_diff)}
            hint={"p (Холм) " + pval(e.p_value_holm)}
          />
        </div>
        <p>
          План на группу · {num(r.planned_n_per_group)}. MDE {diff(r.design.delta)}. Оценка мощности при
          этом MDE · {pct(r.plan.power)} по меньшей группе и исходным данным контроля.
        </p>
        <h3>
          {pct(1 - r.alpha)} доверительный интервал · {diff(e.ci_low)} … {diff(e.ci_high)}
        </h3>
        <div className="interval">
          <span style={{ left: at(e.ci_low), width: ((e.ci_high - e.ci_low) * 50) / scale + "%" }} />
          <b style={{ left: at(e.abs_diff) }} />
        </div>
        <div className="row">
          <small>{diff(-scale)}</small>
          <small>0</small>
          <small>{diff(scale)}</small>
        </div>
        <p>
          Интервал для абсолютной разницы без поправки на множественность. Вердикт использует p после
          поправки Холма. {e.cuped_applied ? "Средние скорректированы методом CUPED. " : ""}
          {invalid || aa || ["in_progress", "underpowered"].includes(r.verdict)
            ? "Оценки приведены для диагностики, решение о внедрении по ним принимать нельзя."
            : ""}
        </p>
        {r.guardrail && (
          <div className="callout neutral">
            Защитная метрика · {r.guardrail_metric || "дополнительный исход"} ·{" "}
            {num(r.guardrail.control_mean, 3)} → {num(r.guardrail.treatment_mean, 3)} · p (Холм){" "}
            {pval(r.guardrail.p_value_holm)}
          </div>
        )}
      </section>
      <section className="panel">
        <div className="row wrap">
          <h2>{mode ? "Распределение исходов" : "Активность участников"}</h2>
          <Seg items={["По дням", "Распределение"]} active={mode} set={chart} />
        </div>
        <p>
          {mode
            ? "Доля группы в каждом диапазоне. Сырые значения до коррекции и ограничения выбросов."
            : "Доля участников группы с активностью в этот день. Итоговая метрика теста не имеет дневных отметок."}
        </p>
        <Graph
          labels={mode ? r.distribution.labels : r.daily.map((d) => d.date)}
          lines={series}
          metric="Доли участников"
          bar={!!mode}
          rate
        />
      </section>
      <section className="panel">
        <h2>Проверки · {r.checks.length}</h2>
        {r.checks.map((c) => (
          <div className="testline" key={c.name}>
            <span className={"badge " + { pass: "good", warn: "neutral", fail: "bad" }[c.status]}>
              {{ pass: "Пройдено", warn: "Внимание", fail: "Ошибка" }[c.status]}
            </span>
            <strong>{labelCheck[c.name] || c.name}</strong>
            <div>{c.detail}</div>
          </div>
        ))}
      </section>
      <CalculatorPage key={r.experiment_id} initial={{ ...r.design, power: 0.8 }} />
    </>
  );
}
const Experiments = React.memo(function Experiments({ ask }) {
  const [all, store] = state([]),
    [id, open] = state(""),
    [q, search] = state(""),
    [filter, set] = state(""),
    [err, warn] = state(""),
    [mode, choose] = state(0);
  effect(() => {
    api("experiments")
      .then(store)
      .catch((e) => warn(e.message));
  }, []);
  const trial = all.find((r) => r.experiment_id === id);
  function jump(i) {
    open(i);
    window.scrollTo(0, 0);
  }
  if (trial) return <Trial r={trial} ask={ask} back={() => jump("")} />;
  const scales = intervalScales(all);
  const level = all.length && all.every((r) => r.alpha === all[0].alpha) ? pct(1 - all[0].alpha) : "";
  const shown = all.filter(
    (r) =>
      (!filter || filter === outcome(r)) &&
      (r.name + " " + r.experiment_id).toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <>
      <div className="row wrap heading">
        <h1>A/B-тесты</h1>
        <Seg items={["Эксперименты", "Калькулятор"]} active={mode} set={choose} />
      </div>
      {mode ? (
        <CalculatorPage />
      ) : !all.length ? (
        <p>{err || "Проверяю эксперименты и распределения…"}</p>
      ) : (
        <>
          <div className="panel stats ab-stats">
            <Stat title="Всего с учётом A/A" v={all.length} />
            <Stat
              title="Значимый рост без нарушений"
              v={all.filter((r) => outcome(r) === "valid_win").length}
            />
            <Stat title="Продолжаются" v={all.filter((r) => r.status === "running").length} />
          </div>
          <section className="panel ab-panel">
            <div className="row wrap ab-filters">
              <div className="field">
                <Search size={17} />
                <input
                  value={q}
                  aria-label="Найти эксперимент"
                  placeholder="Найти эксперимент"
                  onChange={(e) => search(e.target.value)}
                />
              </div>
              <Select
                label="Вердикт"
                items={{
                  "": "Все результаты",
                  ...Object.fromEntries(all.map((r) => [outcome(r), verdicts[outcome(r)]])),
                }}
                value={filter}
                set={set}
              />
            </div>
            <div className="scroll" tabIndex={0} role="region" aria-label="Результаты экспериментов">
              <table className="abtable">
                <thead>
                  <tr>
                    <th>Эксперимент</th>
                    <th>Контроль</th>
                    <th>Тест</th>
                    <th>Разница и {level} ДИ</th>
                    <th>p · Холм и Δ</th>
                    <th>Вердикт</th>
                    <th aria-label="Подробнее" />
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => {
                    const e = r.effect;
                    const format = (n) =>
                      n == null ? "—" : r.metric_type === "binary" ? pct(n) : num(n, 2) + " ₽";
                    return (
                      <tr className="pick" key={r.experiment_id} onClick={() => jump(r.experiment_id)}>
                        <td>
                          <button>{r.name}</button>
                          <small>
                            {r.primary_metric} · {num(r.groups.control + r.groups.treatment)} чел.
                          </small>
                        </td>
                        <td data-label="Контроль">
                          {format(e.control_mean)}
                          <small>n = {num(r.groups.control)}</small>
                        </td>
                        <td data-label="Тест">
                          {format(e.treatment_mean)}
                          <small>n = {num(r.groups.treatment)}</small>
                        </td>
                        <td data-label={"Разница и " + pct(1 - r.alpha) + " ДИ"}>
                          <EffectLabel r={r} scale={scales[r.metric_type]} />
                        </td>
                        <td data-label="p · Холм и Δ">
                          {pval(e.p_value_holm)}
                          <small>{isFinal(r) && e.rel_diff != null ? "Δ " + pct(e.rel_diff) : ""}</small>
                        </td>
                        <td data-label="Вердикт">
                          <Badge r={r} />
                        </td>
                        <td>
                          <ChevronRight size={16} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {shown.length ? (
              <div className="table-help">
                <Info size={16} />
                <div>
                  <p>
                    Точка показывает разницу между тестом и контролем. Отрезок — доверительный интервал
                    без поправки Холма. Пунктир отмечает ноль. Шкалы для рублей и процентных пунктов
                    различаются.
                  </p>
                  <p>
                    Δ — относительное изменение. Серые интервалы приведены для диагностики. Решение
                    зависит от проверок и p с поправкой Холма. Откройте строку, чтобы увидеть подробности.
                  </p>
                </div>
              </div>
            ) : (
              <div className="empty">
                Совпадений нет.
                <button
                  className="text-action"
                  onClick={() => {
                    search("");
                    set("");
                  }}
                >
                  Сбросить фильтры
                </button>
              </div>
            )}
          </section>
        </>
      )}
    </>
  );
});
const agentsPrompts = [
  "Почему упало число активных пользователей?",
  "Сравни выручку по платформам за неделю",
  "Где пользователи чаще возвращаются на 7-й день? Удержание D7",
  "Какие A/B-тесты можно внедрять?",
];
const navNames = [
  "Обзор",
  "Удержание",
  "Чат с аналитиком",
  "Исследования",
  "Настройки",
  "Метрики",
  "Графики",
  "A/B-тесты",
];
function usePreference(key, initial) {
  const [v, set] = state(() => {
    try {
      return readPrefs(localStorage, key, initial);
    } catch {
      return initial;
    }
  });
  effect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(v));
    } catch {
      /* In private mode preferences stay in memory. */
    }
  }, [key, v]);
  return [v, set];
}
function App() {
  const [product, saveProduct] = state(null);
  const [compact, collapse] = usePreference("pulse-demo.compact", false),
    [pins, pin] = usePreference("pulse-demo.pins", []);
  const [drawer, setDrawer] = state(false),
    [wide, setWide] = state(false),
    [context, setContext] = state(""),
    [focusId, refocus] = state(0);
  const returnTo = ref(0),
    opener = ref(null);
  const openPanel = React.useCallback((q, label) => {
    if (!document.activeElement?.closest(".drawer")) opener.current = document.activeElement;
    if (typeof q === "string") {
      type(q);
      setContext(label || "");
    }
    toggle(false);
    setDrawer(true);
    refocus((n) => n + 1);
  }, []);
  function closePanel() {
    setDrawer(false);
    setWide(false);
    if (opener.current?.isConnected) opener.current.focus({ preventScroll: true });
  }
  function newChat() {
    if (running || busy) return;
    remember([]);
    warn("");
    type("");
    setContext("");
    if (page !== 2) openPanel();
    else refocus((n) => n + 1);
    toggle(false);
  }
  const [page, go] = state(readRoute),
    [data, load] = state(null),
    [period, range] = state(1),
    [reports, store] = state([]),
    [id, open] = state(""),
    [filter, search] = state(""),
    [token, setToken] = state(""),
    [status, update] = state({ job: {} }),
    [menu, toggle] = state(false),
    [question, type] = state(""),
    [error, warn] = state(""),
    [busy, send] = state(false),
    [thread, remember] = state([]);
  const job = status.job,
    running = job.state === "running",
    selected = reports.find((r) => r.id === id);
  const keyProps = { token, setToken, status };
  const [seen, markSeen] = state("");
  const unread = thread.length > 0 && job.id !== seen && (job.state === "done" || job.state === "error");
  effect(() => {
    if (unread && (drawer || page === 2 || id === job.id)) markSeen(job.id);
  }, [drawer, page, id, job.id, unread]);
  const menuOpen = ref(),
    menuClose = ref();
  effect(() => {
    if (!menu) return;
    menuClose.current?.focus();
    const breakpoint = window.matchMedia("(max-width: 970px)");
    const reset = () => toggle(false);
    breakpoint.addEventListener("change", reset);
    return () => {
      breakpoint.removeEventListener("change", reset);
      menuOpen.current?.focus({ preventScroll: true });
    };
  }, [menu]);
  effect(() => {
    function escape(e) {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (menu) toggle(false);
      else if (drawer) closePanel();
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [menu, drawer]);
  effect(() => {
    document.title = titles[page] + " · Пульс";
  }, [page]);
  function refresh() {
    api("product")
      .then(saveProduct)
      .catch((e) => warn(e.message));
    api("metrics")
      .then(load)
      .catch((e) => warn(e.message));
    api("reports")
      .then(store)
      .catch((e) => warn(e.message));
  }
  effect(() => {
    refresh();
    api("status")
      .then((s) => {
        update(s);
        if (s.job.state === "running") remember([s.job.id]);
      })
      .catch((e) => warn(e.message));
  }, []);
  effect(() => {
    if (!running) return;
    let stopped = false,
      tm;
    async function poll() {
      try {
        const s = await api("status");
        if (stopped) return;
        update(s);
        if (s.job.state !== "running") {
          refresh();
          return;
        }
      } catch {
        if (!stopped) warn("Не удалось обновить состояние анализа.");
      }
      if (!stopped) tm = setTimeout(poll, 1300);
    }
    tm = setTimeout(poll, 900);
    return () => {
      stopped = true;
      clearTimeout(tm);
    };
  }, [running, job.id]);
  effect(() => {
    const change = () => {
      go(readRoute());
      setDrawer(false);
      setWide(false);
      open("");
      toggle(false);
      window.scrollTo(0, 0);
    };
    window.addEventListener("popstate", change);
    return () => window.removeEventListener("popstate", change);
  }, []);
  function nav(n) {
    if (page !== 2) returnTo.current = page;
    setDrawer(false);
    setWide(false);
    if (readRoute() !== n) window.history.pushState(null, "", "#" + routes[n]);
    go(n);
    toggle(false);
    open("");
    warn("");
    window.scrollTo(0, 0);
  }
  function show(id) {
    nav(3);
    open(id);
  }
  const ask = openPanel;
  async function submit(e) {
    e.preventDefault();
    if (!question.trim() || busy || running || (!token && !status.configured)) return;
    send(true);
    warn("");
    try {
      const j = await api("ask", {
        question,
        key: token,
        previous: thread.filter((t) => t !== job.id || job.state === "done").slice(-5),
      });
      remember((t) => [...t, j.id]);
      update({ ...status, job: { id: j.id, actions: [], question, state: "running" } });
      type("");
      setContext("");
    } catch (e) {
      warn(e.message);
    } finally {
      send(false);
    }
  }
  const pinned = pins.map((k) => reports.find((r) => r.id === k)).filter(Boolean);
  const latest = reports.filter((r) => !pins.includes(r.id)).slice(0, 3);
  function bookmark(r) {
    const active = pins.includes(r.id),
      Icon = active ? PinOff : Pin;
    const name = active ? "Открепить отчёт" : "Закрепить отчёт";
    return (
      <button
        className="icon pin"
        aria-pressed={active}
        aria-label={name + " · " + r.question}
        title={name}
        onClick={() => pin((items) => togglePin(items, r.id))}
      >
        <Icon size={16} />
      </button>
    );
  }
  function reportLinks(list, caption) {
    if (!list.length) return null;
    return (
      <div className="recent-block">
        <div className="nav-heading">{caption}</div>
        {list.map((r) => (
          <div key={r.id} className={"recent-row " + (r.id === id ? "current" : "")}>
            <button className="recent" onClick={() => show(r.id)} title={r.question}>
              <FileText size={15} />
              <span>{r.question}</span>
            </button>
            {bookmark(r)}
          </div>
        ))}
      </div>
    );
  }
  function navItem(i) {
    const I = icons[i];
    return (
      <button
        key={i}
        title={navNames[i]}
        aria-label={navNames[i]}
        aria-current={page === i ? "page" : undefined}
        className={"link " + (page === i ? "on" : "")}
        onClick={() => nav(i)}
      >
        <I size={18} />
        <span>{navNames[i]}</span>
      </button>
    );
  }
  const chatProps = {
    job,
    thread,
    reports,
    show,
    context,
    question,
    busy,
    submit,
    api,
    error,
    focusId,
    model: family || token ? "Qwen · NeuralDeep" : "Демо · на устройстве",
    ready: !!token || status.configured,
    dismiss: () => warn(""),
    reset: newChat,
    prompts: family
      ? [
          "Что приготовить на ужин за 20 минут?",
          "Помоги спланировать выходные",
          "Придумай загадку",
          agentsPrompts[0],
        ]
      : agentsPrompts,
    type: (text, preserve) => {
      type(text);
      if (!preserve || !text) setContext("");
    },
    keyPanel: !thread.length && !token && (
      <div className="guest-note">
        {family ? (
          "Задайте любой вопрос. Сообщения передаются в NeuralDeep. Доступно до 30 запросов в сутки на семью."
        ) : (
          <>
            Демо считает показатели на учебных данных прямо в браузере. Выберите пример и нажмите стрелку
            отправки. Для диалога с Qwen нужен свой ключ в настройках.
          </>
        )}
      </div>
    ),
    report: job.id && <Report key={job.id} id={job.id} />,
  };
  return (
    <div
      className={
        "workspace" + (compact ? " compact" : "") + (drawer ? " with-agent" : "") + (wide ? " wide" : "")
      }
    >
      <aside className={menu ? "open" : ""} aria-label="Основное меню">
        <div className="brand">
          <button className="logo" aria-label="Пульс · Обзор" onClick={() => nav(0)}>
            <i>
              <Activity size={24} strokeWidth={2.65} />
            </i>
            <span>Пульс</span>
          </button>
          <button
            className="icon collapse"
            aria-label={compact ? "Развернуть меню" : "Свернуть меню"}
            title={compact ? "Развернуть меню" : "Свернуть меню"}
            onClick={() => collapse(!compact)}
          >
            <PanelLeft size={17} />
          </button>
          <button
            ref={menuClose}
            className="icon burger"
            aria-label="Закрыть меню"
            onClick={() => toggle(false)}
          >
            <X size={19} />
          </button>
        </div>
        <button
          className="new"
          title="Новый чат"
          aria-label="Новый чат"
          disabled={running || busy}
          onClick={newChat}
        >
          <Plus size={18} />
          <span>Новый чат</span>
        </button>
        <nav aria-label="Разделы">
          <div className="nav-heading">Аналитика</div>
          {[0, 5, 1, 6, 7].map(navItem)}
          <div className="nav-heading">Работа с AI</div>
          {[2, 3].map(navItem)}
        </nav>
        {reportLinks(pinned, "Закреплённые")}
        {reportLinks(latest, "Недавние отчёты")}
        <footer>
          {navItem(4)}
          <button
            className="model"
            onClick={() => (running && page !== 2 ? openPanel() : nav(4))}
            title={running ? "Агент работает" : status.model || "Модель"}
          >
            <b className={running ? "live" : token || status.configured ? "ready" : ""} />
            <span>
              {running
                ? "Агент работает…"
                : family || token
                  ? "Qwen · NeuralDeep"
                  : "Демо · на устройстве"}
            </span>
          </button>
        </footer>
      </aside>
      {menu && <div className="shade" onClick={() => toggle(false)} />}
      <main inert={menu}>
        <header>
          <div className="inline crumb">
            <button
              className="icon burger"
              ref={menuOpen}
              aria-expanded={menu}
              aria-label="Открыть меню"
              onClick={() => toggle(true)}
            >
              <Menu size={21} />
            </button>
            <Database size={16} /> InvestSocial <span className="tag">Учебная база</span>
            <ChevronRight className="crumb-end" size={15} />
            <span className="crumb-end">{navNames[page]}</span>
          </div>
          {page !== 2 && (
            <button
              className="primary"
              aria-expanded={drawer}
              onClick={() => (drawer ? closePanel() : openPanel())}
            >
              {running ? <LoaderCircle size={17} className="spin" /> : <Sparkles size={17} />}
              <span aria-live="polite">
                {drawer
                  ? "Закрыть панель"
                  : running
                    ? "Ход анализа"
                    : unread
                      ? job.state === "error"
                        ? "Ошибка анализа"
                        : "Ответ готов"
                      : "Спросить агента"}
              </span>
            </button>
          )}
        </header>
        <div className="body">
          {error && !drawer && page !== 2 && (
            <div role="alert" className="notice">
              {error}
              <button aria-label="Скрыть ошибку" onClick={() => warn("")}>
                <X size={16} />
              </button>
            </div>
          )}
          {page < 2 &&
            (data ? (
              <Dashboard {...{ data, period, page, ask }} setPeriod={range} />
            ) : (
              <p>Загрузка показателей…</p>
            ))}
          {page === 7 && <Experiments ask={ask} />}
          {page === 5 && (product ? <Metrics {...{ product, ask }} /> : <p>Считаю показатели…</p>)}
          {page === 6 && (product ? <Builder {...{ product, ask, reports }} /> : <p>Загрузка данных…</p>)}
          {page === 4 && (
            <>
              <h1>Настройки</h1>
              {!family && <Key {...keyProps} />}
              <section className="panel">
                <h2>{family || token ? "Qwen · NeuralDeep" : "Демо · на устройстве"}</h2>
                <p>
                  {family ? (
                    "Семейный доступ. Qwen получает вопрос и до пяти последних пар сообщений через сервер. Для нового сеанса откройте приглашение заново."
                  ) : (
                    <>
                      В демо доступны расчёты по ключевым словам и готовые примеры. После ввода ключа
                      вопросы, предыдущие ответы и расчёты по учебным данным отправляются напрямую в
                      NeuralDeep. История исчезнет при перезагрузке.
                    </>
                  )}
                </p>
                <button className="secondary" onClick={() => nav(2)}>
                  Перейти в чат <ChevronRight size={16} />
                </button>
              </section>
            </>
          )}
          {page === 3 &&
            (id ? (
              <>
                <button className="back" onClick={() => open("")}>
                  ← Все исследования
                </button>
                <div className="row wrap heading">
                  <h1>Отчёт · {stamp(id)}</h1>
                  {selected && bookmark(selected)}
                </div>
                <Report id={id} key={id} archive />
              </>
            ) : (
              <>
                <h1>Исследования</h1>
                <div className="field">
                  <Search size={18} />
                  <input
                    placeholder="Поиск по вопросам"
                    value={filter}
                    onChange={(e) => search(e.target.value)}
                  />
                </div>
                {reports
                  .filter((r) => r.question.toLowerCase().includes(filter.toLowerCase()))
                  .map((r) => (
                    <div className="panel item-row" key={r.id}>
                      <button className="item" onClick={() => show(r.id)}>
                        <Files size={20} />
                        <div>
                          <strong>{r.question}</strong>
                          <p>
                            {stamp(r.id)} · {r.state}
                          </p>
                        </div>
                        <ChevronRight size={18} />
                      </button>
                      {bookmark(r)}
                    </div>
                  ))}
                {!reports.some((r) => r.question.toLowerCase().includes(filter.toLowerCase())) && (
                  <p>Исследований не найдено.</p>
                )}
              </>
            ))}
          {page === 2 && <Analyst {...chatProps} close={() => nav(returnTo.current)} />}
        </div>
      </main>
      {drawer && page !== 2 && (
        <Analyst compact wide={wide} {...chatProps} close={closePanel} expand={() => setWide(!wide)} />
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
