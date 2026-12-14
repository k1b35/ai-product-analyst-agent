import test from "node:test";
import assert from "node:assert/strict";
import { ec, chartNames, options, palette } from "./plots.js";
test("Цвет платформы сохраняется при фильтрации и смене типа диаграммы", () => {
  const sample = [
    { platform: "Web", date: "2026-12-11", y: 4 },
    { platform: "Android", date: "2026-12-11", y: 5 },
    { platform: "iOS", date: "2026-12-11", y: 6 },
  ];
  for (const kind of ["bar", "line", "scatter"]) {
    const spec = { kind, x: kind === "scatter" ? "y" : "date", y: "y", series: "platform" };
    const all = options(sample, spec).series;
    assert.deepEqual(
      all.map((s) => s.color),
      [palette[2], palette[0], palette[1]],
    );
    assert.equal(options(sample.slice(2), spec).series[0].color, palette[1]);
  }
  const bars = options(sample, { kind: "pie", x: "platform", y: "y" }).series[0];
  assert.deepEqual(
    bars.data.map((d) => d.itemStyle.color),
    [palette[2], palette[0], palette[1]],
  );
});
test("Узкие графики меняют подписи при изменении размера и восстанавливают их", () => {
  const data = ["Android", "iOS", "Web"].map((x, i) => ({ x, y: [2130, 1420, 710][i] }));
  for (const kind of ["pie", "funnel"]) {
    const chart = ec.init(null, null, { renderer: "svg", ssr: true, width: 600, height: 330 });
    try {
      chart.setOption({ ...options(data, { kind, x: "x", y: "y" }), animation: false });
      for (const width of [600, 318, 600]) {
        chart.resize({ width, height: 330 });
        const svg = chart.renderToSVGString();
        assert.equal(chart.getOption().series[0].label.position, width > 540 ? "outside" : "inside");
        assert.match(svg, /Android/);
        assert.match(svg, /iOS/);
        assert.match(svg, /Web/);
        assert.doesNotMatch(svg, /\.\.\.|…/);
        if (kind === "pie") assert.match(svg, /50%/);
      }
    } finally {
      chart.dispose();
    }
  }
});
const rows = [
  { date: "2026-12-01", x: 1, y: 9, group: "A" },
  { date: "2026-12-02", x: 2, y: 6, group: "B" },
  { date: "2026-12-03", x: 3, y: 4, group: "B" },
];
for (const kind of Object.keys(chartNames)) {
  test("SVG · " + kind, () => {
    const spec = {
      kind,
      x: kind === "scatter" ? "x" : "date",
      y: "y",
      title: "Тест",
      series: ["pie", "histogram", "boxplot", "funnel"].includes(kind) ? "" : "group",
    };
    let opt = options(rows, spec);
    assert.ok(!opt.error);
    let chart = ec.init(null, null, { renderer: "svg", width: 650, height: 350, ssr: true });
    try {
      chart.setOption({ ...opt, animation: false });
      let result = chart.renderToSVGString();
      assert.match(result, /<path/);
      assert.doesNotMatch(result, /NaN|undefined|Infinity/);
    } finally {
      chart.dispose();
    }
  });
}
test("Подсказка тепловой карты содержит платформу, день и значение с единицей", () => {
  const opt = options(rows, { kind: "heatmap", x: "date", y: "y", series: "group", unit: "₽" });
  assert.equal(opt.tooltip.formatter({ value: opt.series[0].data[1] }), "B · 02.12\n6 ₽");
});
test("Дубли и пропуски", () => {
  const spec = { kind: "line", x: "date", y: "y", series: "group" };
  assert.match(options([...rows, ...rows], spec).error, /агрегацию/);
  assert.deepEqual(options(rows, spec).series[0].data, [9, null, null]);
  assert.ok(options([], spec).error);
  assert.ok(options(rows, { ...spec, kind: "scatter" }).error);
});
