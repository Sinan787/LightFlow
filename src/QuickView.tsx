import { tr } from "./language.ts";
import { Component, createRef } from "react";
import { Sparkles, Pencil, Plus, Trash2, X } from "lucide-react";
import { Project, type Task } from "./board.ts";

interface Props {
  revise: (project: Project) => void;
  save: () => void;
  edit: (project: Project, task?: Task) => void;
  remove: (project: Project, task?: Task) => void;
}

/** One floating panel shared by all cards. Hover previews never replace a pinned panel. */
export class QuickView extends Component<Props> {
  panel = createRef<HTMLDivElement>();
  anchor?: HTMLElement;
  project?: Project;
  menu = false;
  pinned = false;
  timer?: number;
  editing?: Task | "new";
  enter = (anchor: HTMLElement, p: Project) => {
    if (this.pinned) return;
    this.cancel();
    this.timer = window.setTimeout(
      () => this.open(anchor, p, false, false),
      300,
    );
  };
  cancel = () => window.clearTimeout(this.timer);
  leave = () => {
    this.cancel();
    if (!this.pinned) this.timer = window.setTimeout(this.close, 200);
  };
  open(anchor: HTMLElement, p: Project, menu = false, pin = true) {
    this.cancel();
    if (this.anchor === anchor && this.pinned) {
      this.close();
      return;
    }
    this.anchor = anchor;
    this.project = p;
    this.menu = menu;
    this.pinned = pin;
    this.editing = !menu && !p.tasks.length && pin ? "new" : undefined;
    this.forceUpdate();
  }
  close = () => {
    this.cancel();
    this.anchor = undefined;
    this.project = undefined;
    this.pinned = false;
    this.editing = undefined;
    this.forceUpdate();
  };
  outside = (e: Event) => {
    const target = e.target as Node;
    if (target instanceof Element && target.closest(".quick")) return;
    if (!this.panel.current?.contains(target) && !this.anchor?.contains(target))
      this.close();
  };
  escape = (e: KeyboardEvent) => {
    if (e.key === "Escape" && this.project) {
      this.anchor?.focus();
      this.close();
    }
  };
  componentDidMount() {
    document.addEventListener("pointerdown", this.outside);
    document.addEventListener("focusin", this.outside);
    document.addEventListener("keydown", this.escape);
    window.addEventListener("scroll", this.position, true);
    window.addEventListener("resize", this.position);
  }
  componentWillUnmount() {
    this.cancel();
    document.removeEventListener("pointerdown", this.outside);
    document.removeEventListener("focusin", this.outside);
    document.removeEventListener("keydown", this.escape);
    window.removeEventListener("scroll", this.position, true);
    window.removeEventListener("resize", this.position);
  }
  componentDidUpdate() {
    this.position();
  }
  position = () => {
    const panel = this.panel.current;
    if (!panel || !this.anchor) return;
    const box = this.anchor.getBoundingClientRect();
    const y =
      box.bottom + panel.offsetHeight + 16 > innerHeight &&
      box.top > innerHeight - box.bottom
        ? box.top - panel.offsetHeight - 5
        : box.bottom + 5;
    panel.style.top =
      Math.max(8, Math.min(y, innerHeight - panel.offsetHeight - 8)) + "px";
    panel.style.left =
      Math.max(8, Math.min(box.left, innerWidth - panel.offsetWidth - 8)) +
      "px";
  };
  rename(task: Task | "new") {
    this.pinned = true;
    this.editing = task;
    this.forceUpdate();
  }
  input(task: Task | "new") {
    return (
      <form
        className="quickInput"
        onSubmit={(e) => {
          e.preventDefault();
          const p = this.project!;
          const title = String(
            new FormData(e.currentTarget).get("title"),
          ).trim();
          if (!title) return;
          if (task === "new") {
            p.addTask();
            p.tasks[p.tasks.length - 1].title = title;
          } else task.title = title;
          this.editing = undefined;
          this.props.save();
        }}
      >
        <input
          autoFocus
          aria-label={tr("Quick task title")}
          name="title"
          placeholder={tr("Task title")}
          defaultValue={task === "new" ? "" : task.title}
          required
        />
        <button className="primary">
          {task === "new" ? tr("Add") : tr("Save")}
        </button>
      </form>
    );
  }
  render() {
    const p = this.project;
    if (!p) return null;
    const { edit, remove, save } = this.props;
    return (
      <div
        ref={this.panel}
        role="dialog"
        aria-label={this.menu ? tr("Project actions") : tr("Quick tasks")}
        className={"quick" + (this.menu ? " actions" : "")}
        onMouseEnter={this.cancel}
        onMouseLeave={this.leave}
        onPointerDown={() => {
          this.pinned = true;
          this.cancel();
        }}
      >
        {this.menu ? (
          <>
            <button
              onClick={() => {
                this.close();
                edit(p);
              }}
            >
              <Pencil />
              {tr("Edit")}
            </button>
            <button
              onClick={() => {
                this.close();
                this.props.revise(p);
              }}
            >
              <Sparkles />
              {tr("Edit with AI")}
            </button>
            <button
              className="danger"
              onClick={() => {
                this.close();
                remove(p);
              }}
            >
              <Trash2 />
              {tr("Delete")}
            </button>
          </>
        ) : (
          <>
            <header>
              <b>{tr("Tasks")}</b>
              <small>
                {p.completed}/{p.tasks.length}
              </small>
              <button aria-label={tr("Close tasks")} onClick={this.close}>
                <X />
              </button>
            </header>
            {p.tasks.map((t, i) =>
              this.editing === t ? (
                <div key={i}>{this.input(t)}</div>
              ) : (
                <div className="quickRow" key={i}>
                  <input
                    type="checkbox"
                    aria-label={t.title}
                    checked={t.status === "Done"}
                    onChange={(e) => {
                      t.status = e.target.checked ? "Done" : "To Do";
                      save();
                    }}
                  />
                  <button
                    className="taskTitle"
                    title={tr("Open task details")}
                    onClick={() => {
                      this.close();
                      edit(p, t);
                    }}
                  >
                    {t.title}
                  </button>
                  <button
                    className="reveal"
                    aria-label={tr("Rename") + " " + t.title}
                    onClick={() => this.rename(t)}
                  >
                    <Pencil />
                  </button>
                  <button
                    className="reveal danger"
                    aria-label={tr("Delete") + " " + t.title}
                    onClick={() => remove(p, t)}
                  >
                    <Trash2 />
                  </button>
                </div>
              ),
            )}
            {this.editing === "new" ? (
              this.input("new")
            ) : (
              <button onClick={() => this.rename("new")}>
                <Plus />
                {tr("Add task")}
              </button>
            )}
          </>
        )}
      </div>
    );
  }
}
