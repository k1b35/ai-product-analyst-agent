import { ec, options } from "./plots";
for (const node of document.querySelectorAll(".dynamic")) {
  try {
    const payload = JSON.parse(node.dataset.spec);
    const config = options(payload.rows, payload.chart);
    if (config.error) {
      node.textContent = config.error;
      continue;
    }
    const chart = ec.init(node, null, { renderer: "svg" });
    chart.setOption(config);
    new ResizeObserver(() => chart.resize()).observe(node);
  } catch {
    node.textContent = "Проверьте данные в журнале действий.";
  }
}
