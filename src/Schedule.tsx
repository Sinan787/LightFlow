import { Period, type Scale } from "./period.ts";
import { Component, type ReactNode } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CornerDownRight,
  Flag,
  Diamond,
} from "lucide-react";
import { EntryRules, stages, type Project, type Task } from "./board.ts";
import { Locale, tr } from "./language.ts";
import "./schedule.css";

export type View = "Kanban" | "Gantt" | "Calendar";
interface Props {
  view: View;
  kanban: () => ReactNode;
  projects: Project[];
  edit: (project: Project, task?: Task) => void;
}

class Row {
  project: Project;
  task?: Task;
  constructor(project: Project, task?: Task) {
    this.project = project;
    this.task = task;
  }
  get item() {
    return this.task ?? this.project;
  }
  get start() {
    return this.item.start ?? "";
  }
  get due() {
    return this.item.due;
  }
  get first() {
    return this.start || this.due;
  }
  get last() {
    return this.due || this.start;
  }
  get label() {
    return (this.task ? this.project.title + " · " : "") + this.item.title;
  }
  get color() {
    return "phase" + stages.indexOf(this.item.status);
  }
  get dates() {
    if (this.start && this.due)
      return Locale.date(this.start) + " – " + Locale.date(this.due);
    return [
      this.start && tr("Start") + " " + Locale.date(this.start),
      this.due && tr("Due date") + " " + Locale.date(this.due),
    ]
      .filter(Boolean)
      .join(" · ");
  }
}

export class Schedule extends Component<Props> {
  state = {
    anchor: EntryRules.today(),
    scale: "Month" as Scale,
    tasks: true,
    ganttScale: undefined as Scale | undefined,
    counts: { Day: 7, Week: 4, Month: 3 },
  };
  focusDay(day: string) {
    this.setState({ anchor: day, scale: "Day" });
  }
  toolbar(period: Period, periods: Period[] = [period]) {
    const gantt = this.props.view === "Gantt";
    const count = this.state.ganttScale ? this.state.counts[period.scale] : 1;
    const { scale, first, last } = period;
    const title =
      periods.length > 1
        ? Locale.date(first) +
          " – " +
          Locale.date(periods[periods.length - 1].last)
        : scale === "Day"
          ? Locale.date(first)
          : scale === "Week"
            ? Locale.date(first) + " – " + Locale.date(last)
            : new Date(first + "T12:00:00").toLocaleDateString(Locale.current, {
                month: "long",
                year: "numeric",
              });
    return (
      <header className="periodTools">
        <div className="views scales">
          {(["Day", "Week", "Month"] as const).map((s) => (
            <button
              key={s}
              aria-pressed={scale === s}
              onClick={() =>
                gantt
                  ? this.setState({ ganttScale: s })
                  : this.setState({ scale: s })
              }
            >
              {tr(s)}
            </button>
          ))}
        </div>
        {gantt && (
          <select
            className="ganttRange"
            aria-label={tr("Visible range")}
            value={count}
            onChange={(e) =>
              this.setState({
                ganttScale: scale,
                counts: {
                  ...this.state.counts,
                  [scale]: Number(e.target.value),
                },
              })
            }
          >
            {(scale === "Day"
              ? [1, 7, 14, 28]
              : scale === "Week"
                ? [1, 2, 4, 6, 8, 12]
                : [1, 3, 6, 12]
            ).map((n) => (
              <option key={n} value={n}>
                {n}{" "}
                {n === 1
                  ? tr(scale)
                  : tr(
                      scale === "Week"
                        ? "weeks"
                        : scale === "Month"
                          ? "months"
                          : "days",
                    )}
              </option>
            ))}
          </select>
        )}
        <div className="periodNav">
          <button
            aria-label={tr(
              scale === "Month"
                ? "Previous month"
                : scale === "Week"
                  ? "Previous week"
                  : "Previous day",
            )}
            disabled={first === "0001-01-01"}
            onClick={() => this.setState({ anchor: period.shift(-1) })}
          >
            <ChevronLeft />
          </button>
          <h2 aria-live="polite">{title}</h2>
          <button
            aria-label={tr(
              scale === "Month"
                ? "Next month"
                : scale === "Week"
                  ? "Next week"
                  : "Next day",
            )}
            disabled={periods[periods.length - 1].last === "9999-12-31"}
            onClick={() => this.setState({ anchor: period.shift(1) })}
          >
            <ChevronRight />
          </button>
        </div>
        <button
          className="layout"
          onClick={() => this.setState({ anchor: EntryRules.today() })}
        >
          {tr("Today")}
        </button>
        <label>
          <input
            type="checkbox"
            checked={this.state.tasks}
            onChange={() => this.setState({ tasks: !this.state.tasks })}
          />
          {tr("Show tasks")}
        </label>
      </header>
    );
  }
  edit(row: Row) {
    this.props.edit(row.project, row.task);
  }
  render() {
    if (this.props.view === "Kanban") return this.props.kanban();
    const { anchor, scale, tasks } = this.state;
    const zoom =
      this.props.view === "Gantt" ? this.state.ganttScale : undefined;
    const period = new Period(anchor, zoom ?? scale);
    const periods = zoom
      ? period.consecutive(this.state.counts[zoom])
      : [period];
    const days = period.days;
    const first = new Date(period.first + "T12:00:00");
    const today = EntryRules.today();
    const rows = this.props.projects.flatMap((p) => [
      new Row(p),
      ...(tasks ? p.tasks.map((t) => new Row(p, t)) : []),
    ]);
    const dated = rows.filter((r) => r.first);
    const unscheduled = rows.filter(
      (r) => !r.first && (this.props.view === "Calendar" || r.task),
    );
    const weekday = new Intl.DateTimeFormat(Locale.current, {
      weekday: "short",
    });
    return (
      <section className="schedule">
        {this.toolbar(period, periods)}
        <div className="scheduleLegend">
          {stages.map((s, i) => (
            <span key={s} className={"phase" + i}>
              {tr(s)}
            </span>
          ))}
        </div>
        {this.props.view === "Gantt"
          ? this.gantt(
              rows.filter((r) => !r.task || r.first),
              periods,
              today,
            )
          : this.calendar(dated, days, today, first, weekday)}
        {!!unscheduled.length && (
          <details className="undated" open={!dated.length}>
            <summary>
              {tr("No dates")} · {unscheduled.length}
            </summary>
            <div>
              {unscheduled.map((r, i) => (
                <button key={i} onClick={() => this.edit(r)}>
                  <CalendarDays />
                  {r.label}
                </button>
              ))}
            </div>
          </details>
        )}
      </section>
    );
  }
  gantt(rows: Row[], periods: Period[], today: string) {
    const days = periods.flatMap((p) => p.days);
    const grouped = periods.length > 1 && periods[0].scale !== "Day";
    const width = grouped ? (periods[0].scale === "Week" ? 16 : 4) : 28;
    const first = days[0],
      last = days[days.length - 1];
    const columns = {
      gridTemplateColumns:
        "min(230px,42vw) repeat(" +
        days.length +
        ",minmax(" +
        width +
        "px,1fr))",
    };
    return (
      <div className="scheduleScroll">
        <div className="timeline" style={columns}>
          <b className="rowName">{tr("Project")}</b>
          {grouped
            ? periods.map((p) => {
                const monday = new Date(p.first + "T12:00:00");
                const label =
                  p.scale === "Week"
                    ? tr("Wk") + " " + p.weekNumber
                    : monday.toLocaleDateString(Locale.current, {
                        month: "short",
                        year: "numeric",
                      });
                return (
                  <div
                    key={p.first}
                    className="dayNumber grouped"
                    style={{ gridColumn: "span " + p.days.length }}
                    aria-current={p.contains(today) ? "date" : undefined}
                  >
                    <button
                      title={Locale.date(p.first) + " – " + Locale.date(p.last)}
                      onClick={() =>
                        this.setState({
                          anchor: p.first,
                          ganttScale: p.scale,
                          counts: { ...this.state.counts, [p.scale]: 1 },
                        })
                      }
                    >
                      <b>{label}</b>
                      {p.scale === "Week" && (
                        <span>
                          {monday.toLocaleDateString(Locale.current, {
                            day: "numeric",
                            month: "short",
                          })}{" "}
                          –{" "}
                          {new Date(p.last + "T12:00:00").toLocaleDateString(
                            Locale.current,
                            { day: "numeric", month: "short" },
                          )}
                        </span>
                      )}
                    </button>
                  </div>
                );
              })
            : days.map((day) => (
                <div
                  key={day}
                  className="dayNumber"
                  aria-current={day === today ? "date" : undefined}
                >
                  <button
                    title={Locale.date(day)}
                    onClick={() =>
                      this.setState({
                        anchor: day,
                        ganttScale: "Day",
                        counts: { ...this.state.counts, Day: 1 },
                      })
                    }
                  >
                    {days.length > 7
                      ? Number(day.slice(-2))
                      : new Date(day + "T12:00:00").toLocaleDateString(
                          Locale.current,
                          { weekday: "short", day: "numeric" },
                        )}
                  </button>
                </div>
              ))}
          {rows.map((r, i) => {
            const start = r.first < first ? first : r.first;
            const finish = r.last > last ? last : r.last;
            const visible = start <= finish;
            return (
              <div key={i} className={"timelineRow " + r.color}>
                <button
                  className="rowName"
                  title={r.label + " · " + r.dates}
                  onClick={() => this.edit(r)}
                >
                  {r.task && <CornerDownRight />}
                  <div>
                    <b>{r.item.title}</b>
                    <small>
                      {tr(r.item.status)} · {r.dates || tr("No dates")}
                    </small>
                  </div>
                </button>
                <div
                  className="track"
                  style={{
                    gridTemplateColumns:
                      "repeat(" + days.length + ",minmax(0,1fr))",
                    backgroundSize: 100 / days.length + "% 100%",
                    backgroundImage: grouped ? "none" : undefined,
                  }}
                >
                  {grouped &&
                    periods.map((p) => (
                      <span
                        className="periodDivider"
                        key={p.first}
                        style={{ gridColumn: days.indexOf(p.last) + 1 }}
                      />
                    ))}
                  {days.includes(today) && (
                    <i
                      className={grouped ? "todayLine" : ""}
                      style={{ gridColumn: days.indexOf(today) + 1 }}
                    />
                  )}
                  {!r.first ? (
                    <button className="jump" onClick={() => this.edit(r)}>
                      <CalendarDays />
                      {tr("Set dates")}
                    </button>
                  ) : visible ? (
                    <button
                      className={r.start && r.due ? "bar" : "milestone"}
                      style={{
                        gridColumn:
                          days.indexOf(start) +
                          1 +
                          " / " +
                          (days.indexOf(finish) + 2),
                      }}
                      title={r.label + " · " + r.dates}
                      aria-label={r.label + " · " + r.dates}
                      onClick={() => this.edit(r)}
                    >
                      {!(r.start && r.due) &&
                        (r.start ? <Flag /> : <Diamond />)}
                    </button>
                  ) : (
                    <button
                      className="jump"
                      onClick={() =>
                        this.setState({
                          anchor: r.last < first ? r.last : r.first,
                        })
                      }
                    >
                      {tr("Go to date")}{" "}
                      {r.last < first ? <ChevronLeft /> : <ChevronRight />}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        {!rows.length && <p>{tr("No dates in this period")}</p>}
      </div>
    );
  }
  calendar(
    rows: Row[],
    days: string[],
    today: string,
    first: Date,
    weekday: Intl.DateTimeFormat,
  ) {
    const offset = days.length === 1 ? 0 : (first.getDay() + 6) % 7;
    const events = new Map<string, Row[]>();
    for (const r of rows) {
      const dates = new Set([r.start, r.due]);
      if (days.length <= 7)
        for (const d of days) if (d >= r.first && d <= r.last) dates.add(d);
      for (const day of dates) {
        if (!days.includes(day)) continue;
        if (!events.has(day)) events.set(day, []);
        events.get(day)!.push(r);
      }
    }
    return (
      <div className="scheduleScroll">
        <div className={"monthGrid " + this.state.scale}>
          {days.length === 1 ? (
            <b>
              {first.toLocaleDateString(Locale.current, { weekday: "long" })}
            </b>
          ) : (
            Array.from({ length: 7 }, (_, i) => (
              <b key={i}>{weekday.format(new Date(2024, 0, i + 1))}</b>
            ))
          )}
          {days.map((day, i) => (
            <div
              key={day}
              className="monthDay"
              data-date={day}
              style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
            >
              <time
                dateTime={day}
                aria-current={today === day ? "date" : undefined}
              >
                <button
                  title={Locale.date(day)}
                  onClick={() => this.focusDay(day)}
                >
                  {Number(day.slice(-2))}
                </button>
              </time>
              {events.get(day)?.map((r, j) => (
                <button
                  key={j}
                  className={r.color}
                  title={r.label + " · " + r.dates}
                  onClick={() => this.edit(r)}
                >
                  {r.task && <CornerDownRight />}
                  <span>
                    <small>
                      {tr(r.item.status)} ·{" "}
                      {day === r.due
                        ? tr("Due date")
                        : day === r.start
                          ? tr("Start")
                          : tr("Ongoing")}
                      {r.task && " · " + r.project.title}
                    </small>
                    {r.item.title}
                  </span>
                </button>
              ))}
            </div>
          ))}
        </div>
        {!events.size && <p>{tr("No dates in this period")}</p>}
      </div>
    );
  }
}
