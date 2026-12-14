import React, { useEffect, useRef, useState } from "react";
import {
  Sparkles,
  ArrowUpRight,
  ArrowUp,
  Maximize2,
  Minimize2,
  X,
  Check,
  LoaderCircle,
  AlertCircle,
  ChevronDown,
  Plus,
  FileText,
  CornerDownLeft,
  ArrowLeft,
  MessageSquare,
  Clock3,
} from "lucide-react";
import { describeStep } from "./analysis.js";

export function Timeline({ actions = [], state, archive = false }) {
  const running = state === "running";
  const [expanded, setExpanded] = useState(!archive);
  const list = useRef(null),
    following = useRef(true);
  useEffect(() => {
    const target = list.current;
    if (running && target && following.current) target.scrollTop = target.scrollHeight;
  }, [actions.length, actions.at(-1)?.status, expanded, running]);
  const label = archive
    ? "Ход исследования"
    : running
      ? "Идёт анализ"
      : state === "error"
        ? "Запуск прерван"
        : "Анализ завершён";
  const Icon = running ? LoaderCircle : state === "error" ? AlertCircle : archive ? Clock3 : Check;
  if (archive && !actions.length) return null;
  return (
    <section className="runlog">
      <button className="run-head" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
        <Icon className={running ? "spin" : ""} size={17} />
        <span aria-live="polite">
          {label} · {actions.length}
        </span>
        <ChevronDown size={16} className={expanded ? "turn" : ""} />
      </button>
      {expanded && (
        <ol
          className="steps"
          ref={list}
          onScroll={(event) => {
            const el = event.currentTarget;
            following.current = el.scrollHeight - el.clientHeight - el.scrollTop < 35;
          }}
        >
          {actions.map((step, i) => {
            const { title, detail, kind, status } = describeStep(step, state);
            const Symbol = {
              complete: Check,
              waiting: LoaderCircle,
              failed: AlertCircle,
              unknown: Clock3,
            }[kind];
            return (
              <li key={i} className={kind}>
                <span className="step-icon">
                  <Symbol size={14} className={kind === "waiting" ? "spin" : ""} />
                </span>
                <time>{step.time}</time>
                {detail ? (
                  <details>
                    <summary>{title}</summary>
                    <pre>{detail}</pre>
                  </details>
                ) : (
                  <strong>{title}</strong>
                )}
                <p>{status}</p>
              </li>
            );
          })}
          {running && !actions.some((a) => a.status === "В работе") && (
            <li className="waiting">
              <span className="step-icon">
                <LoaderCircle size={14} className="spin" />
              </span>
              {actions.length ? "Ожидаю продолжение от Qwen…" : "Вопрос отправлен. Ожидаю ответ Qwen…"}
            </li>
          )}
          {!actions.length && !running && <li>Без вызовов инструментов</li>}
        </ol>
      )}
    </section>
  );
}

function Summary({ id, show, api }) {
  const [data, save] = useState(null);
  useEffect(() => {
    let live = true;
    api("reports/" + id)
      .then((d) => {
        if (live) save(d);
      })
      .catch(() => {
        if (live) save({});
      });
    return () => {
      live = false;
    };
  }, [id]);
  return (
    <div className="mini-report">
      <div className="row">
        <h2>Ответ агента</h2>
        <button className="text-action" onClick={() => show(id)}>
          <FileText size={15} />
          Весь отчёт
        </button>
      </div>
      {!data ? (
        <p>Загружаю ответ…</p>
      ) : data.answer_html ? (
        <iframe
          title="Ответ агента"
          sandbox=""
          srcDoc={
            '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; style-src &apos;unsafe-inline&apos;"><style>body{font:14px/1.6 Segoe UI,Arial,sans-serif;margin:0;color:#302949;overflow-wrap:anywhere}h1,h2,h3{font-size:16px;margin:12px 0 5px}body>:first-child{margin-top:0}ul,ol{padding-left:20px}pre{white-space:pre-wrap}.grid{overflow:auto}table{border-collapse:collapse;font-size:13px}th,td{border:1px solid #e6e1f0;padding:5px 8px;white-space:nowrap}th{background:#f6f3ff}</style></head><body>' +
            data.answer_html +
            "</body></html>"
          }
        />
      ) : (
        <button className="secondary" onClick={() => show(id)}>
          Открыть результаты
        </button>
      )}
    </div>
  );
}

export function Analyst({
  compact,
  wide,
  close,
  expand,
  reset,
  job,
  thread,
  reports,
  show,
  keyPanel,
  model,
  ready,
  question,
  type,
  submit,
  busy,
  error,
  dismiss,
  context,
  prompts,
  api,
  report,
  focusId,
}) {
  const editor = useRef(),
    dialog = useRef(),
    feed = useRef();
  const running = job.state === "running";
  useEffect(() => {
    if (!compact) return;
    const el = dialog.current;
    const breakpoint = window.matchMedia("(max-width: 1050px)");
    function display() {
      if (el.open) el.close();
      if (wide || breakpoint.matches) el.showModal();
      else el.show();
    }
    display();
    breakpoint.addEventListener("change", display);
    return () => {
      breakpoint.removeEventListener("change", display);
      el.close();
    };
  }, [compact, wide]);
  useEffect(() => {
    if (compact || focusId) editor.current?.focus({ preventScroll: true });
  }, [focusId, compact]);
  const follow = useRef(true);
  useEffect(() => {
    if (!compact || !thread.length) return;
    let el = feed.current;
    if (follow.current) el.scrollTop = el.scrollHeight;
  }, [job, compact, thread]);
  const content = (
    <>
      <div className="agent-head row">
        <div className="inline">
          <i>
            <Sparkles size={20} />
          </i>
          <div>
            {compact ? <h2>AI-аналитик</h2> : <h1>Чат с аналитиком</h1>}
            <small>{model || "NeuralDeep"}</small>
          </div>
        </div>
        <div className="inline">
          <button
            className="icon"
            title="Новый чат"
            aria-label="Новый чат"
            disabled={running || busy}
            onClick={reset}
          >
            <Plus size={19} />
          </button>
          {compact ? (
            <>
              <button
                className="icon expand"
                title={wide ? "Свернуть чат" : "Развернуть чат"}
                aria-label={wide ? "Свернуть чат" : "Развернуть чат"}
                onClick={expand}
              >
                {wide ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
              </button>
              <button className="icon" title="Закрыть (Esc)" aria-label="Закрыть панель" onClick={close}>
                <X size={20} />
              </button>
            </>
          ) : (
            <button className="text-action" onClick={close}>
              <ArrowLeft size={16} />
              Назад
            </button>
          )}
        </div>
      </div>
      <div
        className="feed"
        ref={feed}
        onScroll={(e) => {
          const t = e.currentTarget;
          follow.current = t.scrollHeight - t.scrollTop - t.clientHeight < 60;
        }}
      >
        {keyPanel}
        {!thread.length ? (
          <div className="starter">
            <h2>{context ? "Что проверить?" : "С чего начнём?"}</h2>
            <p>
              {context
                ? "Вопрос уже в черновике. Его можно изменить перед отправкой."
                : "Выберите пример или задайте свой вопрос о продукте."}
            </p>
            <div className="prompts">
              {prompts.map((q) => (
                <button
                  key={q}
                  onClick={() => {
                    type(q);
                    editor.current.focus();
                  }}
                >
                  {q}
                  <ArrowUpRight size={16} />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {thread.slice(0, -1).map((id) => (
              <button className="history-link" key={id} onClick={() => show(id)}>
                <MessageSquare size={14} />
                <span>{reports.find((r) => r.id === id)?.question || id}</span>
                <ArrowUpRight size={14} />
              </button>
            ))}
            <div className="bubble">{job.question}</div>
            <Timeline key={job.id} actions={job.actions} state={job.state} />
            {job.error && (
              <div role="alert" className="notice">
                {job.error}
              </div>
            )}
            {job.state === "done" &&
              (compact && !wide ? <Summary key={job.id} id={job.id} show={show} api={api} /> : report)}
          </>
        )}
      </div>
      <div className="compose">
        {error && (
          <div role="alert" className="notice">
            {error}
            <button aria-label="Скрыть ошибку" onClick={dismiss}>
              <X size={17} />
            </button>
          </div>
        )}
        {context && question && (
          <div className="context">
            <Sparkles size={14} />
            {context}
          </div>
        )}
        <form
          onSubmit={(e) => {
            follow.current = true;
            submit(e);
          }}
        >
          <textarea
            ref={editor}
            aria-label="Вопрос"
            maxLength={6000}
            readOnly={busy}
            rows={compact ? 4 : 3}
            placeholder="Задайте вопрос о данных…"
            value={question}
            onChange={(e) => type(e.target.value, true)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.currentTarget.form.requestSubmit();
              }
            }}
          />
          <div className="row">
            <small>
              <CornerDownLeft size={14} />
              Enter · отправить
            </small>
            <button
              className="primary"
              disabled={running || busy || !question.trim() || !ready}
              aria-label="Отправить"
            >
              <ArrowUp size={19} />
            </button>
          </div>
        </form>
        <small>
          {!ready
            ? "Для отправки укажите ключ NeuralDeep."
            : "Shift + Enter · новая строка. В контексте до 5 ответов."}
        </small>
      </div>
    </>
  );
  if (compact)
    return (
      <dialog
        aria-label="AI-аналитик"
        ref={dialog}
        className="drawer"
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            close();
          }
        }}
      >
        {content}
      </dialog>
    );
  return <section className="chat">{content}</section>;
}
