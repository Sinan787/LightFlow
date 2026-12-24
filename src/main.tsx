import { Dashboard } from "./Dashboard.tsx";
import { Schedule, type View } from "./Schedule.tsx";
import { ChartGantt } from "lucide-react";
import { RevisionDialog } from "./RevisionDialog.tsx";
import { Assistant } from "./Assistant.tsx";
import { ChatStore } from "./chats.ts";
import { MessageSquare, Sparkles } from "lucide-react";
import { Settings } from "./Settings.tsx";
import { OllamaAdapter, OpenAIAdapter } from "./provider.ts";
import { DateField } from "./DateField.tsx";
import { tr, Locale, type Message } from "./language.ts";
import { QuickView } from "./QuickView.tsx";
import { EntryRules } from "./board.ts";
import { Component, createRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Plus,
  FolderOpen,
  Download,
  Ellipsis,
  X,
  Trash2,
  ListChecks,
  CalendarDays,
  Columns3,
  Columns4,
  CheckCircle2,
  CircleDashed,
  Circle,
  CircleDot,
} from "lucide-react";
import {
  Board,
  Project,
  priorities,
  stages,
  type Stage,
  type Task,
} from "./board.ts";
import "./style.css";

import { StorageFile } from "./storage.ts";
/** Owns one board. Modal changes stay in a private draft until submission. */
class App extends Component {
  quick = createRef<QuickView>();
  undo?: { message: Message; restore: () => void };
  timeout?: number;
  dismiss = () => {
    window.clearTimeout(this.timeout);
    this.undo = undefined;
    this.forceUpdate();
  };
  remove(p: Project, t?: Task) {
    const index = t ? p.tasks.indexOf(t) : this.board.projects.indexOf(p);
    const board = this.board;
    if (t) p.tasks.splice(index, 1);
    else board.remove(p);
    this.dismiss();
    this.undo = {
      message: t ? "Task deleted" : "Project deleted",
      restore: () => {
        if (t) {
          p.tasks.splice(index, 0, t);
          p.syncDeadline();
        } else board.projects.splice(index, 0, p);
        this.files.cache(this.name, board);
        this.dismiss();
      },
    };
    this.timeout = window.setTimeout(this.dismiss, 8000);
    this.changed();
  }
  chats = new ChatStore();
  settings = createRef<Settings>();
  expanded = false;
  provider: OllamaAdapter | OpenAIAdapter = new OllamaAdapter();
  files = new StorageFile();
  name = "";
  board = new Board();
  view: View = "Kanban";
  taskKeys = new WeakMap<Task, number>();
  nextKey = 0;
  taskKey(task: Task) {
    if (!this.taskKeys.has(task)) this.taskKeys.set(task, this.nextKey++);
    return this.taskKeys.get(task);
  }
  previous = new Map<Task, Task>();
  dialog = createRef<HTMLDialogElement>();
  input = createRef<HTMLInputElement>();
  revising = false;
  draft?: Project;
  original?: Project;
  limit?: Stage;
  dragged?: Project;
  theme = "System";
  constructor(props: {}) {
    super(props);
    try {
      this.theme = localStorage.getItem("theme") || "System";
    } catch {}
  }
  key = (e: KeyboardEvent) => {
    if (this.name && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      if (this.revising) return;
      if (this.dialog.current?.open && !this.submit()) return;
      this.files.download(this.name, this.board);
    }
  };
  componentDidMount() {
    window.addEventListener("keydown", this.key);
  }
  componentWillUnmount() {
    window.removeEventListener("keydown", this.key);
  }
  changed() {
    this.files.cache(this.name, this.board);
    this.forceUpdate();
  }
  selectBoard(name: string) {
    this.dismiss();
    this.quick.current?.close();
    this.view = "Kanban";
    this.name = name;
    this.board = this.files.boards.get(name)!;
    this.forceUpdate();
  }
  addBoard(name: string, board: Board) {
    let unique = name;
    for (let i = 2; this.files.boards.has(unique); i++)
      unique = name + " (" + i + ")";
    this.files.cache(unique, board);
    this.selectBoard(unique);
  }
  async open(file: File) {
    try {
      this.addBoard(
        file.name.replace(/\.(lightflow|json)$/i, "").trim() ||
          tr("Imported board"),
        Board.read(await file.text()),
      );
    } catch {
      alert(tr("Invalid LightFlow file. Your board is unchanged."));
    }
  }
  edit(status: Stage, p?: Project, task?: Task, revise = false) {
    this.original = p;
    this.draft = p ? new Project(structuredClone(p)) : new Project({ status });
    this.previous.clear();
    if (p) {
      this.previous.set(this.draft, p);
      this.draft.tasks.forEach((task, i) =>
        this.previous.set(task, p.tasks[i]),
      );
    }
    this.show(task && p ? p.tasks.indexOf(task) : -1, revise);
  }
  show(index = -1, revise = false) {
    this.quick.current?.close();
    this.forceUpdate(() => {
      const dialog = this.dialog.current!;
      dialog.showModal();
      if (revise) {
        this.revising = true;
        this.forceUpdate();
        return;
      }
      if (index >= 0)
        dialog
          .querySelectorAll<HTMLInputElement>("section input[data-title]")
          [index]?.select();
      else dialog.querySelector("input")?.select();
    });
  }
  close() {
    this.dialog.current!.close();
    this.limit = undefined;
    this.revising = false;
    this.draft = undefined;
    this.forceUpdate();
  }
  submit() {
    const form = this.dialog.current!.querySelector("form")!;
    if (!form.reportValidity()) return false;
    if (this.limit) {
      const value = Number(new FormData(form).get("limit"));
      if (value) this.board.limits[this.limit] = value;
      else delete this.board.limits[this.limit];
    } else if (this.draft) {
      this.draft.syncDeadline();
      if (
        [this.draft, ...this.draft.tasks].some(
          (t) => !EntryRules.ordered(t.start ?? "", t.due),
        )
      ) {
        alert(tr("Start date must not be after the due date."));
        return false;
      }
      if (
        [this.draft, ...this.draft.tasks].some(
          (item) => !EntryRules.valid(item, this.previous.get(item)),
        )
      ) {
        alert(
          tr(
            "Choose today or a later date. New entries must start in Backlog or To Do.",
          ),
        );
        this.forceUpdate();
        return false;
      }
      if (this.original) Object.assign(this.original, this.draft);
      else this.board.projects.push(this.draft);
    }
    this.close();
    this.changed();
    return true;
  }
  fields(item: Task, label: "Task" | "Project") {
    const bind = (key: keyof Task) => ({
      value: item[key],
      onChange: (
        e: React.ChangeEvent<
          HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
        >,
      ) => {
        Object.assign(item, { [key]: e.target.value });
        this.forceUpdate();
      },
    });
    return (
      <>
        <input
          aria-label={tr(label === "Task" ? "Task title" : "Project title")}
          data-title=""
          placeholder={tr(label === "Task" ? "Task title" : "Project title")}
          required
          pattern=".*\S.*"
          {...bind("title")}
        />
        <textarea
          aria-label={tr(
            label === "Task" ? "Task description" : "Project description",
          )}
          placeholder={tr("Description")}
          {...bind("description")}
        />
        <div
          className={
            item instanceof Project ? "fields projectFields" : "fields"
          }
        >
          <label>
            {tr("Status")}
            <select {...bind("status")}>
              {EntryRules.statuses(this.previous.has(item)).map((s) => (
                <option key={s} value={s}>
                  {tr(s)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {tr("Priority")}
            <select {...bind("priority")}>
              {priorities.map((s) => (
                <option key={s} value={s}>
                  {tr(s)}
                </option>
              ))}
            </select>
          </label>
          {(item instanceof Project || item.start !== undefined) && (
            <DateField
              start
              value={item.start ?? ""}
              change={(iso) => {
                item.start = iso;
                this.forceUpdate();
              }}
            />
          )}
          <DateField
            value={item.due}
            minimum={item instanceof Project ? item.latestTaskDue : undefined}
            original={this.previous.get(item)?.due}
            change={(iso) => {
              item.due = iso;
              this.draft!.syncDeadline();
              this.forceUpdate();
            }}
          />
        </div>
      </>
    );
  }
  editor() {
    const p = this.draft;
    return (
      <dialog ref={this.dialog} onCancel={() => this.close()}>
        {(p || this.limit) && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              this.submit();
            }}
          >
            <header>
              <h2>
                {this.limit
                  ? tr("{} limit", tr(this.limit))
                  : this.original
                    ? tr("Edit project")
                    : tr("New project")}
              </h2>
              <button
                type="button"
                aria-label={tr("Close")}
                onClick={() => this.close()}
              >
                <X />
              </button>
            </header>
            {this.limit && (
              <label>
                {tr("WIP limit · Leave blank for unlimited")}
                <input
                  name="limit"
                  type="number"
                  min="1"
                  max={Number.MAX_SAFE_INTEGER}
                  defaultValue={this.board.limits[this.limit]}
                />
              </label>
            )}
            {p && (
              <>
                {this.original && (
                  <button
                    type="button"
                    className="revise"
                    onClick={() => {
                      if (
                        this.dialog
                          .current!.querySelector("form")!
                          .reportValidity()
                      ) {
                        this.revising = true;
                        this.forceUpdate();
                      }
                    }}
                  >
                    <Sparkles />
                    {tr("Edit with AI")}
                  </button>
                )}
                {this.fields(p, "Project")}
                <small>
                  {tr("Created")} {Locale.date(p.created)}
                </small>
                <header>
                  <b>
                    {tr("Tasks")} · {p.tasks.length}
                  </b>
                  <button
                    type="button"
                    onClick={() => {
                      p.addTask();
                      this.forceUpdate(() =>
                        this.dialog.current
                          ?.querySelectorAll("section input[data-title]")
                          .item(p.tasks.length - 1)
                          ?.scrollIntoView(),
                      );
                    }}
                  >
                    <Plus />
                    {tr("Add task")}
                  </button>
                </header>
                {p.tasks.map((t, i) => (
                  <section key={this.taskKey(t)}>
                    <header>
                      {tr("Task")} {i + 1}
                      <button
                        aria-label={tr("Remove task")}
                        type="button"
                        onClick={() => {
                          p.tasks.splice(i, 1);
                          this.forceUpdate();
                        }}
                      >
                        <Trash2 />
                      </button>
                    </header>
                    {this.fields(t, "Task")}
                  </section>
                ))}
              </>
            )}
            <footer>
              {p && this.original && (
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    this.close();
                    this.remove(this.original!);
                  }}
                >
                  {tr("Delete")}
                </button>
              )}
              <button type="button" onClick={() => this.close()}>
                {tr("Cancel")}
              </button>
              <button className="primary">
                {this.limit
                  ? tr("Apply")
                  : this.original
                    ? tr("Save changes")
                    : tr("Create project")}
              </button>
            </footer>
          </form>
        )}
      </dialog>
    );
  }
  column(stage: Stage) {
    const cards = this.board.cards(stage),
      limit = this.board.limits[stage];
    const Icon = [CircleDashed, Circle, CircleDot, CheckCircle2][
      stages.indexOf(stage)
    ];
    return (
      <section
        className="column"
        key={stage}
        onDragOver={(e) => {
          if (this.dragged) e.preventDefault();
        }}
        onDrop={(e) => {
          if (!this.dragged) return;
          e.preventDefault();
          const index = Array.from(
            e.currentTarget.querySelectorAll("article"),
          ).findIndex((el) => {
            const box = el.getBoundingClientRect();
            return e.clientY < box.top + box.height / 2;
          });
          this.board.move(this.dragged, stage, cards[index]);
          this.dragged = undefined;
          this.changed();
        }}
      >
        <header>
          <Icon className={"stage" + stages.indexOf(stage)} />
          <b>{tr(stage)}</b>
          <small className={limit && cards.length > limit ? "over" : ""}>
            {cards.length}
            {limit ? " / " + limit : ""}
          </small>
          <button
            title={tr("Set {} WIP limit", tr(stage))}
            onClick={() => {
              this.limit = stage;
              this.show();
            }}
          >
            <Ellipsis />
          </button>
          {EntryRules.statuses(false).includes(stage) && (
            <button
              title={tr("Add to") + " " + tr(stage)}
              onClick={() => this.edit(stage)}
            >
              <Plus />
            </button>
          )}
        </header>
        {cards.map((p, index) => (
          <article
            key={index}
            draggable
            tabIndex={0}
            onDragStart={(e) => {
              this.quick.current?.close();
              this.dragged = p;
              e.dataTransfer.setData("text/plain", p.title);
            }}
            onDragEnd={() => (this.dragged = undefined)}
            onClick={() => this.edit(stage, p)}
            onKeyDown={(e) => {
              if (e.target === e.currentTarget && e.key === "Enter") {
                e.preventDefault();
                this.edit(stage, p);
              }
            }}
          >
            <button
              className="more reveal"
              aria-label={tr("Actions for") + " " + p.title}
              onClick={(e) => {
                e.stopPropagation();
                this.quick.current?.open(e.currentTarget, p, true);
              }}
            >
              <Ellipsis />
            </button>
            <span className={p.priority}>{tr(p.priority)}</span>
            <h3>{p.title}</h3>
            {p.description && <p>{p.description}</p>}
            <button
              className={"summary" + (p.tasks.length ? "" : " reveal")}
              aria-label={tr("Tasks for") + " " + p.title}
              onMouseEnter={(e) => {
                if (p.tasks.length && !this.dragged)
                  this.quick.current?.enter(e.currentTarget, p);
              }}
              onMouseLeave={() => this.quick.current?.leave()}
              onClick={(e) => {
                e.stopPropagation();
                this.quick.current?.open(e.currentTarget, p);
              }}
            >
              {p.tasks.length ? (
                <>
                  <progress value={p.completed} max={p.tasks.length} />
                  <div className="meta">
                    <ListChecks />
                    {p.completed}/{p.tasks.length}
                  </div>
                </>
              ) : (
                <div className="meta">
                  <Plus />
                  {tr("Add task")}
                </div>
              )}
            </button>
            {p.due && (
              <div className="meta">
                <CalendarDays />
                {Locale.date(p.due)}
              </div>
            )}
          </article>
        ))}
        {EntryRules.statuses(false).includes(stage) && (
          <button className="add" onClick={() => this.edit(stage)}>
            <Plus />
            {tr("Add project")}
          </button>
        )}
      </section>
    );
  }
  render() {
    return (
      <div className={"app " + this.theme}>
        <nav>
          <img width="32" src="./logo.svg" />
          <strong>LightFlow</strong>
          {this.name && (
            <button
              onClick={() => {
                this.dismiss();
                this.quick.current?.close();
                this.name = "";
                this.forceUpdate();
              }}
            >
              <Columns3 />
              {tr("Boards")}
            </button>
          )}
          <input
            hidden
            ref={this.input}
            type="file"
            accept=".lightflow,.json"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) this.open(f);
              e.target.value = "";
            }}
          />
          <button
            title={tr("Open board")}
            onClick={() => this.input.current?.click()}
          >
            <FolderOpen />
            {tr("Open")}
          </button>
          {this.name && (
            <button
              title={tr("Save board")}
              onClick={() => this.files.download(this.name, this.board)}
            >
              <Download />
              {tr("Save")}
            </button>
          )}
          {this.name && (
            <button
              title={tr("Assistant")}
              aria-label={tr("Assistant")}
              aria-expanded={this.expanded}
              onClick={() => {
                this.expanded = !this.expanded;
                this.forceUpdate();
              }}
            >
              <MessageSquare />
            </button>
          )}
          <Settings
            chooseProvider={(provider) => {
              this.provider = provider;
              this.forceUpdate();
            }}
            ref={this.settings}
            store={this.chats}
            provider={this.provider}
            theme={this.theme}
            update={(theme) => {
              if (theme) {
                this.theme = theme;
                try {
                  localStorage.setItem("theme", theme);
                } catch {}
              }
              this.forceUpdate();
            }}
          />
        </nav>
        <div className="workspace">
          <main>
            {this.files.warning && <p role="alert">{tr(this.files.warning)}</p>}
            {!this.name ? (
              <Dashboard
                files={this.files}
                chats={this.chats}
                open={(name) => this.selectBoard(name)}
                create={(name, board) => this.addBoard(name, board)}
                refresh={() => this.forceUpdate()}
              />
            ) : (
              <>
                <header className="heading">
                  <h1>{this.name}</h1>
                  <div className="views">
                    {(["Kanban", "Gantt", "Calendar"] as const).map((v) => {
                      const Icon =
                        v === "Kanban"
                          ? Columns3
                          : v === "Gantt"
                            ? ChartGantt
                            : CalendarDays;
                      return (
                        <button
                          key={v}
                          aria-pressed={this.view === v}
                          onClick={() => {
                            this.quick.current?.close();
                            this.view = v;
                            this.forceUpdate();
                          }}
                        >
                          <Icon />
                          {tr(v)}
                        </button>
                      );
                    })}
                  </div>
                  {this.view === "Kanban" && (
                    <button
                      className="layout"
                      title={tr("Switch layout")}
                      onClick={() => {
                        this.board.compact = !this.board.compact;
                        this.changed();
                      }}
                    >
                      {this.board.compact ? <Columns3 /> : <Columns4 />}
                      {this.board.columns.length} {tr("columns")}
                    </button>
                  )}
                  <button
                    className="primary"
                    onClick={() => this.edit("To Do")}
                  >
                    <Plus />
                    {tr("New project")}
                  </button>
                </header>
                <Schedule
                  key={this.name}
                  view={this.view}
                  projects={this.board.projects}
                  edit={(p, t) => this.edit(p.status, p, t)}
                  kanban={() => (
                    <div className="board">
                      {this.board.columns.map((s) => this.column(s))}
                    </div>
                  )}
                />
              </>
            )}
          </main>
          {this.name && (
            <Assistant
              configure={(id, open) =>
                this.settings.current?.configure(id, open)
              }
              key={this.name}
              projects={this.board.projects}
              review={(proposal, target) => {
                this.edit(target?.status ?? proposal.status, target);
                if (target) {
                  this.draft!.tasks.push(...proposal.tasks);
                  this.draft!.syncDeadline();
                } else this.draft = new Project(proposal);
              }}
              name={this.name}
              store={this.chats}
              model={this.settings.current?.model ?? ""}
              provider={this.provider}
              hidden={!this.expanded}
              close={() => {
                this.expanded = false;
                this.forceUpdate();
              }}
            />
          )}
        </div>
        <QuickView
          ref={this.quick}
          save={() => this.changed()}
          edit={(p, t) => this.edit(p.status, p, t)}
          revise={(p) => this.edit(p.status, p, undefined, true)}
          remove={(p, t) => this.remove(p, t)}
        />
        {this.undo && (
          <aside role="status">
            {tr(this.undo.message)}
            <button onClick={this.undo.restore}>{tr("Undo")}</button>
            <button aria-label={tr("Dismiss")} onClick={this.dismiss}>
              <X />
            </button>
          </aside>
        )}
        {this.editor()}
        {this.revising && this.draft && (
          <RevisionDialog
            configure={(id) => this.settings.current?.configure(id)}
            project={this.draft}
            provider={this.provider}
            model={this.settings.current?.model ?? ""}
            done={() => {
              this.revising = false;
              this.forceUpdate();
            }}
          />
        )}
      </div>
    );
  }
}
Locale.init();
createRoot(document.getElementById("root")!).render(<App />);
