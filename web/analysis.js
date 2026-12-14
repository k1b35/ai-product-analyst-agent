// Use a fixed scale so switching cohorts or platforms never changes a colour's meaning.
// Skip midtones with poor text contrast. A missing observation must differ from zero.
export function retentionStyle(value) {
  if (!Number.isFinite(value)) return { background: "#f4f4f8", color: "#686279" };
  const v = Math.max(0, Math.min(1, value));
  const dark = v >= 0.33;
  const blend = dark ? 0.81 + 0.19 * ((v - 0.33) / 0.67) : 0.055 + v * 1.75;
  const channel = (n) =>
    Math.round(255 + (n - 255) * blend)
      .toString(16)
      .padStart(2, "0");
  return { background: "#" + [95, 64, 192].map(channel).join(""), color: dark ? "#ffffff" : "#211840" };
}

// Data transformations shared by the live view and the report archive.
export function describeStep(step, state) {
  const [title, ...tail] = step.label.split(" · ");
  const waiting = step.status === "В работе";
  const failed = step.status.startsWith("Ошибка") || (waiting && state === "error");
  return {
    title,
    detail: tail.join(" · "),
    status: failed && waiting ? "Шаг прерван" : step.status,
    kind: failed ? "failed" : waiting ? (state === "running" ? "waiting" : "unknown") : "complete",
  };
}
export const isFinal = (trial) =>
  trial.experiment_id !== "exp_aa_sanity" &&
  ["valid_win", "valid_loss", "valid_no_effect", "guardrail_violation"].includes(trial.verdict);

export function intervalScales(trials) {
  // One fixed symmetric scale per unit, even while filtering rows.
  const scales = {};
  for (const t of trials) {
    const { ci_low, ci_high, abs_diff } = t.effect;
    if (![ci_low, ci_high, abs_diff].every(Number.isFinite)) continue;
    const max = Math.max(Math.abs(ci_low), Math.abs(ci_high), Math.abs(abs_diff));
    scales[t.metric_type] = Math.max(scales[t.metric_type] || 0, max * 1.12, 0.00001);
  }
  return scales;
}
export function intervalGeometry(effect, scale) {
  const { ci_low, ci_high, abs_diff } = effect;
  if (
    !Number.isFinite(scale) ||
    scale <= 0 ||
    ![ci_low, ci_high, abs_diff].every(Number.isFinite) ||
    ci_high < ci_low
  )
    return null;
  const pos = (n) => 50 + (50 * n) / scale;
  return { left: pos(ci_low), width: pos(ci_high) - pos(ci_low), point: pos(abs_diff) };
}
export function pointQuestion(label, date, rows) {
  const values = rows.map(([name, v]) => name + " — " + v).join(", ");
  return (
    "Разбери показатель «" +
    label +
    "» за " +
    date +
    ". " +
    values +
    ". Сравни с предыдущим днём и тем же днём прошлой недели. Проверь качество данных и объясни, какая платформа повлияла на изменение."
  );
}
export function togglePin(ids, id) {
  return ids.includes(id) ? ids.filter((key) => key !== id) : [id, ...ids];
}
export function readPrefs(storage, key, fallback) {
  try {
    const v = JSON.parse(storage.getItem(key));
    if (Array.isArray(fallback))
      return Array.isArray(v) ? v.filter((s) => typeof s === "string") : fallback;
    return typeof v === typeof fallback && v !== null ? v : fallback;
  } catch {
    return fallback;
  }
}
