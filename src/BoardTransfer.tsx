import { Component, createRef } from "react";
import { X } from "lucide-react";
import { type Project } from "./board.ts";
import { ProjectGenerator, type Proposal } from "./proposals.ts";
import { tr, type Message } from "./language.ts";
import type { ModelProvider } from "./provider.ts";

export interface BoardDestination {
  projects: Project[];
  review: (proposal: Proposal, target?: Project) => void;
}

interface Props extends BoardDestination {
  model: string;
  provider: ModelProvider;
}
export class BoardTransfer extends Component<Props> {
  dialog = createRef<HTMLDialogElement>();
  source = "";
  visible = false;
  target?: Project;
  schedule = false;
  request?: AbortController;
  result?: Proposal;
  include: boolean[] = [];
  error?: Message;
  open(source: string) {
    this.visible = true;
    this.source = source;
    this.target = undefined;
    this.schedule = false;
    this.result = undefined;
    this.error = undefined;
    this.forceUpdate(() => this.dialog.current!.showModal());
  }
  cancel() {
    this.request?.abort();
    this.request = undefined;
  }
  componentWillUnmount() {
    this.cancel();
  }
  close() {
    this.visible = false;
    this.cancel();
    this.dialog.current?.close();
    this.source = "";
    this.result = undefined;
    this.forceUpdate();
  }
  async generate() {
    if (this.request) return;
    if (new TextEncoder().encode(this.source).length > 6000) {
      this.error = "Shorten your message.";
      this.forceUpdate();
      return;
    }
    const request = new AbortController();
    this.request = request;
    this.error = undefined;
    this.forceUpdate();
    try {
      const result = await ProjectGenerator.generate(
        this.props.provider,
        this.props.model,
        this.source,
        this.schedule,
        AbortSignal.any([request.signal, AbortSignal.timeout(90000)]),
      );
      if (request.signal.aborted) return;
      this.result = result;
      this.include = ProjectGenerator.unique(result.tasks, this.target);
    } catch (e) {
      if (request.signal.aborted) return;
      this.error =
        e instanceof Error && e.message === "declined"
          ? undefined
          : e instanceof Error && e.message === "local-only"
            ? "Local-only mode could not be verified."
            : "No valid suggestion. Try a shorter plan.";
    }
    this.request = undefined;
    this.forceUpdate();
  }
  render() {
    if (!this.visible) return null;
    const r = this.result;
    return (
      <dialog
        ref={this.dialog}
        className="transfer"
        onCancel={() => this.close()}
      >
        <header>
          <h2>{tr("Add to board")}</h2>
          <button aria-label={tr("Close")} onClick={() => this.close()}>
            <X />
          </button>
        </header>
        {!r ? (
          <>
            <label>
              {tr("Destination")}
              <select
                disabled={!!this.request}
                value={
                  this.target ? this.props.projects.indexOf(this.target) : -1
                }
                onChange={(e) => {
                  this.target = this.props.projects[Number(e.target.value)];
                  this.forceUpdate();
                }}
              >
                <option value={-1}>{tr("New project")}</option>
                <optgroup label={tr("Add tasks to")}>
                  {this.props.projects.map((p, i) => (
                    <option key={i} value={i}>
                      {p.title} · {tr(p.status)}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
            <label>
              {tr("Source text")}
              <textarea
                disabled={!!this.request}
                rows={7}
                value={this.source}
                onChange={(e) => {
                  this.source = e.target.value;
                  this.forceUpdate();
                }}
              />
            </label>
            <label className="choice">
              <input
                disabled={!!this.request}
                type="checkbox"
                checked={this.schedule}
                onChange={(e) => {
                  this.schedule = e.target.checked;
                  this.forceUpdate();
                }}
              />
              {tr("Estimate due dates")}
            </label>
            <p>
              {this.props.provider.cloud
                ? this.props.provider.name === "Compatible"
                  ? this.props.provider.endpoint
                  : this.props.provider.name + " · Cloud"
                : tr("Only this text and today’s date go to the local model.")}
            </p>
          </>
        ) : (
          <>
            <h3>{this.target?.title ?? r.title}</h3>
            {!this.target && <p>{r.description}</p>}
            <p>{tr("Choose tasks. Matching titles start unchecked.")}</p>
            {r.tasks.map((t, i) => (
              <label className="choice" key={i}>
                <input
                  type="checkbox"
                  checked={this.include[i]}
                  onChange={(e) => {
                    this.include[i] = e.target.checked;
                    this.forceUpdate();
                  }}
                />
                {t.title}
              </label>
            ))}
          </>
        )}
        {this.error && <p role="alert">{tr(this.error)}</p>}
        <footer>
          <button onClick={() => this.close()}>{tr("Cancel")}</button>
          {r ? (
            <button
              className="primary"
              disabled={!!this.target && !this.include.some(Boolean)}
              onClick={() => {
                const tasks = r.tasks.filter((_, i) => this.include[i]);
                this.close();
                this.props.review({ ...r, tasks }, this.target);
              }}
            >
              {tr("Review draft")}
            </button>
          ) : (
            <button
              className="primary"
              disabled={!!this.request || !this.source.trim()}
              onClick={() => this.generate()}
            >
              {tr(this.request ? "Thinking…" : "Generate proposal")}
            </button>
          )}
        </footer>
      </dialog>
    );
  }
}
