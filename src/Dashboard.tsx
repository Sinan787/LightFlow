import { Component, createRef } from "react";
import {
  LayoutGrid,
  Briefcase,
  BookOpen,
  House,
  Rocket,
  Star,
  Ellipsis,
  Search,
  Plus,
  Layers,
  CalendarCheck,
  Clock3,
  Check,
  Trash2,
  Copy,
  Pencil,
  ArrowUpRight,
} from "lucide-react";
import { Board, icons, colors, EntryRules } from "./board.ts";
import { Locale, tr } from "./language.ts";
import type { StorageFile } from "./storage.ts";
import type { ChatStore } from "./chats.ts";
import "./dashboard.css";

const symbols = {
  Grid: LayoutGrid,
  Briefcase,
  Book: BookOpen,
  Home: House,
  Rocket,
};
const thoughts = [
  "What would you like to finish today?",
  "Start with one small step.",
  "What deserves your attention today?",
  "One thing at a time.",
] as const;
interface Props {
  files: StorageFile;
  chats: ChatStore;
  open: (name: string) => void;
  create: (name: string, b: Board) => void;
  refresh: () => void;
}
export class Dashboard extends Component<Props> {
  query = "";
  dialog = createRef<HTMLDialogElement>();
  original = "";
  draft = new Board();
  timer?: number;
  componentDidMount() {
    this.timer = window.setInterval(() => this.forceUpdate(), 60000);
  }
  componentWillUnmount() {
    window.clearInterval(this.timer);
  }
  edit(name = "", board = new Board()) {
    this.original = name;
    this.draft = Board.read(JSON.stringify(board));
    this.forceUpdate(() => {
      this.dialog.current!.showModal();
      const input = this.dialog.current!.querySelector("input")!;
      input.value = name;
      input.setCustomValidity("");
      input.select();
    });
  }
  save(form: HTMLFormElement) {
    const name = String(new FormData(form).get("name")).trim();
    const { files, chats, create, refresh } = this.props;
    if (!name) return;
    if (!this.original) {
      create(name, this.draft);
      return;
    }
    if (this.original !== name) {
      if (files.boards.has(name)) {
        const input = form.querySelector("input")!;
        input.setCustomValidity(tr("Name already in use"));
        input.reportValidity();
        return;
      }
      this.draft.updated = new Date().toISOString();
      if (!files.rename(this.original, name, this.draft, chats)) {
        refresh();
        return;
      }
    } else files.cache(name, this.draft);
    this.query = "";
    this.dialog.current!.close();
    refresh();
  }
  tile(name: string, b: Board) {
    const Icon = symbols[b.icon],
      { files, chats, refresh, create, open } = this.props;
    const tasks = b.projects.reduce((sum, p) => sum + p.tasks.length, 0);
    const progress = b.progress;
    return (
      <div className="boardTile" key={name} data-color={b.color}>
        <button className="tileMain" onClick={() => open(name)}>
          <span className="tileIcon">
            <Icon />
          </span>
          <b>{name}</b>
          <small>
            {b.projects.length}{" "}
            {tr(b.projects.length === 1 ? "project" : "projects")} · {tasks}{" "}
            {tr(tasks === 1 ? "Task" : "Tasks")}
          </small>
          <span className="meter">
            <progress value={progress} max={100} />
            {progress}%
          </span>
          <span className="counts">
            {[
              [
                "To Do",
                b.projects.filter(
                  (p) => p.status === "Backlog" || p.status === "To Do",
                ).length,
              ],
              ["In Progress", b.cards("In Progress").length],
              ["Done", b.cards("Done").length],
            ].map(([label, count]) => (
              <span key={label}>
                {count} {tr(label as "To Do" | "In Progress" | "Done")}
              </span>
            ))}
          </span>
          <small className="stamp">
            {b.updated
              ? tr("Updated") +
                " · " +
                new Date(b.updated).toLocaleString(Locale.current, {
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : tr("Not edited yet")}
            <ArrowUpRight />
          </small>
        </button>
        <div className="tileTools">
          <button
            aria-pressed={b.favorite}
            aria-label={tr("Favorites") + " · " + name}
            onClick={() => {
              b.favorite = !b.favorite;
              files.cache(name, b, false);
              refresh();
            }}
          >
            <Star fill={b.favorite ? "currentColor" : "none"} />
          </button>
          <details
            name="board-menu"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget))
                e.currentTarget.open = false;
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.currentTarget.open = false;
                e.currentTarget.querySelector("summary")?.focus();
              }
            }}
          >
            <summary aria-label={tr("Board options") + " · " + name}>
              <Ellipsis />
            </summary>
            <div
              className="boardMenu"
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.currentTarget.closest("details")!.open = false;
              }}
            >
              <button onClick={() => this.edit(name, b)}>
                <Pencil />
                {tr("Edit board")}
              </button>
              <button
                onClick={() => {
                  const copy = Board.read(JSON.stringify(b));
                  copy.favorite = false;
                  create(name, copy);
                }}
              >
                <Copy />
                {tr("Duplicate")}
              </button>
              <button
                aria-label={tr("Delete board") + " " + name}
                onClick={() => {
                  if (
                    confirm(
                      tr(
                        "Delete “{}” and all its projects from this browser? This cannot be undone.",
                        name,
                      ),
                    )
                  ) {
                    files.remove(name);
                    if (!files.boards.has(name)) chats.remove(name);
                    refresh();
                  }
                }}
              >
                <Trash2 />
                {tr("Delete")}
              </button>
            </div>
          </details>
        </div>
      </div>
    );
  }
  render() {
    const now = new Date(),
      hour = now.getHours(),
      today = EntryRules.today();
    const all = [...this.props.files.boards];
    const projects = all
      .flatMap(([, b]) => b.projects)
      .filter((p) => p.status !== "Done");
    const matches = all.filter(([name]) =>
      name
        .toLocaleLowerCase(Locale.current)
        .includes(this.query.trim().toLocaleLowerCase(Locale.current)),
    );
    const favorites = matches.filter(([, b]) => b.favorite);
    const others = matches.filter(([, b]) => !b.favorite);
    const thought =
      thoughts[
        (Math.floor(Date.parse(today) / 86400000) + Math.floor(hour / 6)) %
          thoughts.length
      ];
    return (
      <section className="home">
        <div className="welcome">
          <svg
            className="landscape"
            viewBox="0 0 480 180"
            preserveAspectRatio="xMaxYMax meet"
            aria-hidden="true"
          >
            <circle cx="310" cy="82" r="44" fill="var(--sun)" />
            <g fill="currentColor">
              <path
                opacity=".13"
                d="M0 180Q90 126 152 140T335 95T480 60V180Z"
              />
              <path opacity=".23" d="M40 180Q166 66 284 127T480 104V180Z" />
              <path opacity=".5" d="M96 180Q239 167 330 122T480 100V180Z" />
              <path opacity=".8" d="M198 180Q285 141 352 150T480 128V180Z" />
            </g>
            <path
              d="M182 66q8 -1 13 6q4 -9 14 -10m8 -19q6 0 10 5q3 -6 10 -7"
              stroke="currentColor"
              strokeWidth="2.4"
              fill="none"
              strokeLinecap="round"
            />
          </svg>
          <time>
            {now.toLocaleDateString(Locale.current, { dateStyle: "full" })}
          </time>
          <h1>
            {tr(
              hour < 5 || hour >= 18
                ? "Good evening"
                : hour < 12
                  ? "Good morning"
                  : "Good afternoon",
            )}
          </h1>
          <p>{tr(thought)}</p>
        </div>
        <div className="stats">
          <div>
            <Layers />
            <b>{projects.length}</b>
            {tr("Open projects")}
          </div>
          <div>
            <CalendarCheck />
            <b>{projects.filter((p) => p.due === today).length}</b>
            {tr("Due today")}
          </div>
          <div>
            <Clock3 />
            <b>{projects.filter((p) => p.due && p.due < today).length}</b>
            {tr("Overdue")}
          </div>
        </div>
        <header className="boardHeader">
          <h2>{tr("My boards")}</h2>
          <label>
            <Search />
            <input
              type="search"
              aria-label={tr("Search boards")}
              placeholder={tr("Search boards")}
              value={this.query}
              onChange={(e) => {
                this.query = e.target.value;
                this.forceUpdate();
              }}
            />
          </label>
          <button className="primary" onClick={() => this.edit()}>
            <Plus />
            {tr("New board")}
          </button>
        </header>
        {!!favorites.length && (
          <>
            <h3>{tr("Favorites")}</h3>
            <div className="library">
              {favorites.map(([n, b]) => this.tile(n, b))}
            </div>
            {!!others.length && <h3>{tr("Other boards")}</h3>}
          </>
        )}
        {!matches.length && this.query && (
          <p role="status">{tr("No boards found")}</p>
        )}
        <div className="library">
          {others.map(([n, b]) => this.tile(n, b))}
          <button className="newTile" onClick={() => this.edit()}>
            <Plus />
            {tr("New board")}
          </button>
        </div>
        <dialog
          ref={this.dialog}
          aria-label={tr(this.original ? "Edit board" : "New board")}
        >
          <form
            key={this.original}
            onSubmit={(e) => {
              e.preventDefault();
              this.save(e.currentTarget);
            }}
          >
            <h2>{tr(this.original ? "Edit board" : "New board")}</h2>
            <label>
              {tr("Board name")}
              <input
                name="name"
                required
                maxLength={Math.max(80, this.original.length)}
                pattern=".*\S.*"
                defaultValue={this.original}
                onInput={(e) => e.currentTarget.setCustomValidity("")}
              />
            </label>
            <fieldset>
              <legend>{tr("Board icon")}</legend>
              {icons.map((i) => {
                const Icon = symbols[i];
                return (
                  <button
                    type="button"
                    key={i}
                    title={tr(i)}
                    aria-pressed={this.draft.icon === i}
                    onClick={() => {
                      this.draft.icon = i;
                      this.forceUpdate();
                    }}
                  >
                    <Icon />
                  </button>
                );
              })}
            </fieldset>
            <fieldset>
              <legend>{tr("Board color")}</legend>
              {colors.map((c) => (
                <button
                  type="button"
                  key={c}
                  title={tr(c)}
                  data-color={c}
                  aria-pressed={this.draft.color === c}
                  onClick={() => {
                    this.draft.color = c;
                    this.forceUpdate();
                  }}
                >
                  {this.draft.color === c && <Check />}
                </button>
              ))}
            </fieldset>
            <footer>
              <button
                type="button"
                onClick={() => this.dialog.current!.close()}
              >
                {tr("Cancel")}
              </button>
              <button className="primary">{tr("Save")}</button>
            </footer>
          </form>
        </dialog>
      </section>
    );
  }
}
