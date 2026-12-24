import { ProjectPlanner, planningIntent, week } from "./planning.ts";
import { Component, createRef } from "react";
import { Sparkles, X } from "lucide-react";
import type { Project, Task } from "./board.ts";
import type { ModelProvider } from "./provider.ts";
import { Revision } from "./proposals.ts";
import { Locale, tr, type Message } from "./language.ts";

interface Props {
  project: Project;
  provider: ModelProvider;
  model: string;
  done: () => void;
}
const labels = {
  title: "Title",
  description: "Description",
  status: "Status",
  priority: "Priority",
  due: "Due date",
} as const;
function display(field: Exclude<keyof Task, "start">, value: string) {
  if (!value) return "—";
  if (field === "due") return Locale.date(value);
  if (field === "status" || field === "priority")
    return tr(value as Task["status"] | Task["priority"]);
  return value;
}
export class RevisionDialog extends Component<Props> {
  dialog = createRef<HTMLDialogElement>();
  instruction = "";
  request?: AbortController;
  result?: Revision;
  error?: Message;
  planning = false;
  manual = false;
  policy = "";
  plan?: ReturnType<ProjectPlanner["calculate"]>;
  get blocked() {
    return (
      !!this.request ||
      (this.planning ? !this.policy : !this.instruction.trim())
    );
  }
  componentDidMount() {
    this.dialog.current!.showModal();
    this.dialog.current!.querySelector("textarea")?.focus();
  }
  componentWillUnmount() {
    this.request?.abort();
  }
  async generate() {
    if (this.blocked) return;
    const request = new AbortController();
    this.request = request;
    this.error = undefined;
    this.forceUpdate();
    const { provider, model, project } = this.props;
    try {
      if (this.planning) {
        const plan = await new ProjectPlanner(project).suggest(
          provider,
          model,
          this.instruction.trim(),
          this.policy === "keep",
          AbortSignal.any([request.signal, AbortSignal.timeout(180000)]),
        );
        if (request.signal.aborted) return;
        this.plan = plan;
      } else {
        const result = await Revision.suggest(
          provider,
          model,
          project,
          this.instruction.trim(),
          AbortSignal.any([request.signal, AbortSignal.timeout(90000)]),
        );
        if (request.signal.aborted) return;
        if (result.changes.length || result.additions.length)
          this.result = result;
        else this.error = "No changes suggested.";
      }
    } catch (e) {
      if (request.signal.aborted) return;
      const code = e instanceof Error ? e.message : "";
      this.error =
        code === "declined"
          ? undefined
          : code === "completed"
            ? "No open tasks."
            : code === "incomplete"
              ? "Incomplete estimates or circular dependencies. Try again."
              : code === "conflict"
                ? "Dates conflict with capacity or dependencies. Review dates or recalculate."
                : code === "local-only"
                  ? "Local-only mode could not be verified."
                  : code === "context"
                    ? "Project and instruction are too long."
                    : code === "missing-model"
                      ? "Choose a model in Settings."
                      : "No valid suggestion. Try a shorter plan.";
    }
    this.request = undefined;
    this.forceUpdate();
  }
  render() {
    const { project, model, done } = this.props;
    const r = this.result;
    return (
      <dialog
        ref={this.dialog}
        className="transfer revision"
        aria-label={tr("Edit with AI")}
        onCancel={done}
      >
        <header>
          <h2>
            <Sparkles /> {tr("Edit with AI")}
          </h2>
          <button aria-label={tr("Close")} onClick={done}>
            <X />
          </button>
        </header>
        <h3>{project.title}</h3>
        {!model ? (
          <p>{tr("Choose a model in Settings.")}</p>
        ) : this.plan ? (
          <>
            <h3>{tr("Estimated effort")}</h3>
            {this.plan.map(({ target, start, due, hours }, i) => (
              <section key={i}>
                <b>
                  {target.title} · {hours} h
                </b>
                {(target.start || target.due) && (
                  <del>
                    {display("due", target.start || "")} –{" "}
                    {display("due", target.due)}
                  </del>
                )}
                <ins>
                  {Locale.date(start)} – {Locale.date(due)}
                </ins>
              </section>
            ))}
          </>
        ) : !r ? (
          <>
            <label>
              {tr("What should change?")}
              <textarea
                rows={4}
                disabled={!!this.request}
                value={this.instruction}
                placeholder={tr("Raise the priority and add two test tasks.")}
                onChange={(e) => {
                  this.instruction = e.target.value;
                  if (!this.manual)
                    this.planning = planningIntent(this.instruction);
                  this.policy = "";
                  this.error = undefined;
                  this.forceUpdate();
                }}
              />
            </label>
            <label className="choice">
              <input
                type="checkbox"
                checked={this.planning}
                disabled={!!this.request}
                onChange={(e) => {
                  this.manual = true;
                  this.planning = e.target.checked;
                  this.policy = "";
                  this.error = undefined;
                  this.forceUpdate();
                }}
              />
              {tr("Plan all open tasks")}
            </label>
            {this.planning && (
              <>
                <p>
                  {tr(
                    "Dates are calculated from today using your work schedule. Only dates change.",
                  )}{" "}
                  {week.hours} h ·{" "}
                  {week.days
                    .slice()
                    .sort((a, b) => (a || 7) - (b || 7))
                    .map((d) =>
                      new Date(2024, 0, d || 7).toLocaleDateString(
                        Locale.current,
                        { weekday: "short" },
                      ),
                    )
                    .join(", ")}
                </p>
                <label>
                  {tr("Existing dates")}
                  <select
                    disabled={!!this.request}
                    value={this.policy}
                    onChange={(e) => {
                      this.policy = e.target.value;
                      this.error = undefined;
                      this.forceUpdate();
                    }}
                  >
                    <option value="">{tr("Choose before planning")}</option>
                    <option value="keep">{tr("Keep dates")}</option>
                    <option value="reset">{tr("Recalculate dates")}</option>
                  </select>
                </label>
              </>
            )}
            <p>
              {model} ·{" "}
              {this.props.provider.cloud
                ? "OpenAI · Cloud"
                : tr(
                    "Only this project, its tasks, your instruction and today’s date are shared locally.",
                  )}
            </p>
            <details>
              <summary>{tr("Preview context")}</summary>
              <pre>{JSON.stringify(Revision.context(project), null, 2)}</pre>
            </details>
          </>
        ) : (
          <>
            <p>{tr("Select changes to apply to the draft.")}</p>
            {r.changes.map((c, i) => (
              <label className="choice" key={i}>
                <input
                  type="checkbox"
                  checked={c.selected}
                  onChange={(e) => {
                    c.selected = e.target.checked;
                    this.forceUpdate();
                  }}
                />
                <div>
                  <b>
                    {c.target === project ? tr("Project") : c.target.title} ·{" "}
                    {tr(labels[c.field])}
                  </b>
                  <del>{display(c.field, c.target[c.field])}</del>
                  <ins>{display(c.field, c.value)}</ins>
                </div>
              </label>
            ))}
            {r.additions.map(({ task, selected }, i) => (
              <label className="choice" key={i}>
                <input
                  type="checkbox"
                  checked={selected}
                  onChange={(e) => {
                    r.additions[i].selected = e.target.checked;
                    this.forceUpdate();
                  }}
                />
                <div>
                  <b>+ {task.title}</b>
                  <p>{task.description}</p>
                  <small>
                    {tr(task.status)} · {tr(task.priority)}
                    {task.due && " · " + Locale.date(task.due)}
                  </small>
                </div>
              </label>
            ))}
          </>
        )}
        {this.error && <p role="alert">{tr(this.error)}</p>}
        <footer>
          <button onClick={done}>{tr("Cancel")}</button>
          {model &&
            (r || this.plan ? (
              <>
                <button
                  onClick={() => {
                    this.result = undefined;
                    this.plan = undefined;
                    this.policy = "";
                    this.forceUpdate();
                  }}
                >
                  {tr("Back")}
                </button>
                <button
                  className="primary"
                  disabled={
                    !!r &&
                    ![...r.changes, ...r.additions].some((c) => c.selected)
                  }
                  onClick={() => {
                    if (this.plan)
                      for (const { target, start, due } of this.plan)
                        Object.assign(target, { start, due });
                    else r?.apply(project);
                    done();
                  }}
                >
                  {tr("Apply")}
                </button>
              </>
            ) : (
              <button
                className="primary"
                disabled={this.blocked}
                onClick={() => this.generate()}
              >
                {tr(this.request ? "Thinking…" : "Generate proposal")}
              </button>
            ))}
        </footer>
      </dialog>
    );
  }
}
