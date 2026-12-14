import * as ec from "echarts/core";
import {
  LineChart,
  BarChart,
  PieChart,
  ScatterChart,
  HeatmapChart,
  BoxplotChart,
  FunnelChart,
} from "echarts/charts";
import {
  TooltipComponent,
  GridComponent,
  LegendComponent,
  GraphicComponent,
  DataZoomComponent,
  ToolboxComponent,
  VisualMapComponent,
} from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import { LabelLayout } from "echarts/features";
ec.use([
  LineChart,
  BarChart,
  PieChart,
  ScatterChart,
  HeatmapChart,
  BoxplotChart,
  FunnelChart,
  TooltipComponent,
  GridComponent,
  LegendComponent,
  GraphicComponent,
  DataZoomComponent,
  ToolboxComponent,
  VisualMapComponent,
  SVGRenderer,
  LabelLayout,
]);
export { ec };
export const chartNames = {
  line: "Линия",
  bar: "Столбцы",
  scatter: "Точки",
  pie: "Кольцо",
  histogram: "Гистограмма",
  boxplot: "Ящик с усами",
  heatmap: "Тепловая карта",
  funnel: "Воронка",
};
export const palette = [
  "#7051da",
  "#109783",
  "#d2672e",
  "#3681cf",
  "#c45e85",
  "#50848b",
  "#a14c20",
  "#5065af",
  "#519331",
  "#bf5671",
];
export function seriesColor(name, index) {
  const slot = ["android", "ios", "web"].indexOf(String(name).trim().toLowerCase());
  return palette[slot < 0 ? index % palette.length : slot];
}
const number = (n) => (n == null ? "—" : n.toLocaleString("ru-RU", { maximumFractionDigits: 3 }));
const unique = (a) => Array.from(new Set(a));
const dateOrText = (s) => (/^\d{4}-\d\d-\d\d$/.test(s) ? s.slice(8) + "." + s.slice(5, 7) : s);
const quant = (s, f) => {
  let t = (s.length - 1) * f,
    k = Math.floor(t);
  return s[k] + (t - k) * (s[Math.ceil(t)] - s[k]);
};
export function options(rows, { kind, x, y, series = "", title, unit = "" }) {
  const numeric = (v) => typeof v === "number" && Number.isFinite(v);
  const data = rows.filter(
    (r) => numeric(r[y]) && (kind === "histogram" || r[x] != null) && (!series || r[series] != null),
  );
  if (!data.length) return { error: "Нет значений для выбранных полей. Измените период или метрику." };
  const xs = unique(data.map((r) => String(r[x]))),
    groups = series ? unique(data.map((r) => String(r[series]))) : [""];
  if (groups.length > (kind === "heatmap" ? 60 : 15))
    return { error: "Слишком много рядов. Измените группировку." };
  const val = (v) => number(v) + (unit ? " " + unit : "");
  const base = {
    color: palette,
    animationDuration:
      typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
        ? 0
        : 350,
    textStyle: { fontFamily: "Segoe UI" },
    tooltip: { renderMode: "richText", confine: true, valueFormatter: val },
    toolbox: {
      right: 5,
      top: 2,
      feature: {
        restore: { title: "Сбросить масштаб" },
        saveAsImage: {
          type: "svg",
          title: "Сохранить SVG",
          name: String(title || y)
            .replace(/[^а-яёa-z0-9 _-]/gi, "_")
            .slice(0, 70),
          backgroundColor: "#fff",
        },
      },
    },
  };
  const legend = {
    type: "scroll",
    right: 83,
    left: 0,
    top: 4,
    icon: "circle",
    itemHeight: 10,
    itemWidth: 10,
  };
  if (kind === "pie" || kind === "funnel") {
    if (xs.length !== data.length || series)
      return {
        error: "Оставьте одно значение на категорию. Включите агрегацию или выберите один сегмент.",
      };
    if (data.some((r) => r[y] < 0) || !data.some((r) => r[y] > 0))
      return { error: "Для долей нужны неотрицательные значения с суммой больше нуля." };
    if (xs.length > 24) return { error: "Для этого типа выберите до 24 категорий." };
    const pie = kind === "pie";
    const external = {
      position: "outside",
      color: "#3e3754",
      backgroundColor: "transparent",
      padding: 0,
      formatter: (p) => (pie ? p.name + " · " + number(p.percent) + "%" : p.name + " · " + val(p.value)),
    };
    const internal = {
      position: "inside",
      color: "#241e3d",
      backgroundColor: "rgba(255,255,255,.94)",
      padding: [3, 5],
      borderRadius: 5,
      fontSize: 11,
      formatter: (p) => (pie ? number(Math.round(p.percent * 10) / 10) + "%" : val(p.value)),
    };
    const normal = {
      minShowLabelAngle: 0,
      label: external,
      labelLine: { show: true },
      left: pie ? 0 : "5%",
      width: pie ? "100%" : "57%",
      radius: ["36%", "68%"],
    };
    const compact = {
      minShowLabelAngle: 25,
      label: internal,
      labelLine: { show: false },
      left: pie ? 0 : "7%",
      width: pie ? "100%" : "86%",
      radius: ["38%", "77%"],
    };
    return {
      ...base,
      legend,
      media: [
        { query: { maxWidth: 540 }, option: { series: [compact] } },
        { option: { series: [normal] } },
      ],
      series: [
        {
          type: kind,
          ...normal,
          sort: "none",
          labelLayout: { hideOverlap: true },
          center: ["50%", "56%"],
          top: pie ? 0 : 48,
          bottom: 10,
          gap: 4,
          data: data.map((r, i) => ({
            name: String(r[x]),
            value: r[y],
            itemStyle: { color: seriesColor(r[x], i) },
          })),
        },
      ],
    };
  }
  const cart = {
    ...base,
    grid: {
      left: 12,
      bottom: 54,
      top: 55,
      right: 24,
      outerBoundsMode: "same",
      outerBoundsContain: "axisLabel",
    },
    xAxis: {
      type: "category",
      data: xs,
      axisLabel: { formatter: dateOrText, hideOverlap: true, width: 100, overflow: "truncate" },
      axisTick: { show: false },
      axisLine: { lineStyle: { color: "#a6b4bf" } },
    },
    yAxis: {
      type: "value",
      name: unit,
      axisLabel: { color: "#625e76", formatter: number },
      splitLine: { lineStyle: { color: "#e4ebf0", type: "dashed" } },
    },
  };
  cart.xAxis.axisLabel.color = "#625e76";
  if (kind !== "heatmap")
    cart.dataZoom = [
      { type: "inside", zoomOnMouseWheel: "ctrl" },
      { type: "slider", bottom: 5, height: 16, showDetail: false, fillerColor: "#7051da18" },
    ];
  if (kind === "scatter") {
    if (data.some((r) => !numeric(r[x])))
      return { error: "Для точечной диаграммы выберите числовое поле X." };
    return {
      ...cart,
      legend,
      xAxis: {
        type: "value",
        scale: true,
        axisLabel: { formatter: number, hideOverlap: true, color: "#625e76" },
      },
      series: groups.map((g, i) => ({
        color: seriesColor(g, i),
        name: g || y,
        type: "scatter",
        symbolSize: 9,
        itemStyle: { opacity: 0.67 },
        data: data.filter((r) => !series || String(r[series]) === g).map((r) => [r[x], r[y]]),
      })),
    };
  }
  if (kind === "histogram") {
    const values = data.map((r) => r[y]),
      min = Math.min(...values),
      max = Math.max(...values);
    const n = max === min ? 1 : Math.min(22, Math.ceil(Math.sqrt(values.length))),
      step = (max - min) / n || 1;
    const freq = Array(n).fill(0);
    for (const v of values) freq[Math.min(n - 1, Math.floor((v - min) / step))]++;
    cart.xAxis.data = freq.map((_, i) => number(min + i * step) + " – " + number(min + (i + 1) * step));
    cart.yAxis.name = "Частота";
    cart.tooltip.valueFormatter = number;
    return { ...cart, series: [{ type: "bar", barCategoryGap: "3%", data: freq }] };
  }
  if (kind === "boxplot") {
    const boxes = xs.map((z) => {
      let a = data
        .filter((r) => String(r[x]) === z)
        .map((r) => r[y])
        .sort((a, b) => a - b);
      return [a[0], quant(a, 0.25), quant(a, 0.5), quant(a, 0.75), a.at(-1)];
    });
    return {
      ...cart,
      series: [{ type: "boxplot", data: boxes, itemStyle: { color: "#e3dcff", borderColor: "#6645cd" } }],
    };
  }
  let index = new Map();
  for (const r of data) {
    const k = JSON.stringify([series ? String(r[series]) : "", String(r[x])]);
    if (index.has(k))
      return { error: "Есть несколько значений на точку. Выберите агрегацию или добавьте разбивку." };
    index.set(k, r[y]);
  }
  if (kind === "heatmap") {
    if (!series) return { error: "Выберите вторую ось в поле «Разбивка»." };
    const vals = data.map((r) => r[y]),
      min = Math.min(...vals),
      max = Math.max(...vals);
    cart.xAxis.splitArea = { show: true };
    cart.grid.bottom = 66;
    const labels = xs.length < 12 && groups.length < 12;
    const labelWidth = Math.max(...vals.map((v) => number(v).length)) * 7 + 14;
    const labelThreshold = Math.ceil(xs.length * labelWidth + 96);
    return {
      ...cart,
      tooltip: {
        ...base.tooltip,
        formatter: ({ value: [col, row, n] }) =>
          groups[row] + " · " + dateOrText(xs[col]) + "\n" + val(n),
      },
      yAxis: {
        type: "category",
        data: groups,
        axisLabel: { color: "#625e76", width: 90, overflow: "truncate" },
      },
      media: [
        { query: { maxWidth: labelThreshold }, option: { series: [{ label: { show: false } }] } },
        { option: { series: [{ label: { show: labels } }] } },
      ],
      visualMap: {
        min,
        max: max === min ? min + 1 : max,
        text: [number(max), number(min)],
        itemHeight: 110,
        itemWidth: 12,
        textStyle: { color: "#625e76" },
        orient: "horizontal",
        left: "center",
        bottom: 0,
        inRange: { color: ["#f3f0ff", "#ad98ed", "#492797"] },
      },
      series: [
        {
          type: "heatmap",
          label: { show: labels, formatter: (p) => number(p.value[2]) },
          data: data.map((r) => [xs.indexOf(String(r[x])), groups.indexOf(String(r[series])), r[y]]),
        },
      ],
    };
  }
  return {
    ...cart,
    legend,
    tooltip: { ...base.tooltip, trigger: "axis" },
    series: groups.map((g, i) => ({
      color: seriesColor(g, i),
      type: kind,
      name: g || y,
      showSymbol: xs.length <= 12,
      symbol: "circle",
      lineStyle: { width: 2.6 },
      barMaxWidth: 48,
      itemStyle: { borderRadius: kind === "bar" ? [4, 4, 0, 0] : 0 },
      data: xs.map((z) => index.get(JSON.stringify([g, z])) ?? null),
    })),
  };
}
