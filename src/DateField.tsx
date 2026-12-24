import { PureComponent, createRef } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { EntryRules } from "./board.ts";
import { Locale, tr } from "./language.ts";

interface Props {
  value: string;
  original?: string;
  minimum?: string;
  start?: boolean;
  change: (iso: string) => void;
}

/** Local calendar days never pass through a UTC timestamp. */
export class DateField extends PureComponent<Props> {
  input = createRef<HTMLInputElement>();
  panel = createRef<HTMLDivElement>();
  month = new Date();
  opened = false;
  componentDidUpdate(previous: Props) {
    if (previous.value !== this.props.value) {
      const input = this.input.current!;
      const formatted = this.props.value ? Locale.date(this.props.value) : "";
      if (input.value !== formatted) {
        input.value = formatted;
        input.setCustomValidity("");
      }
    }
  }
  static parse(text: string) {
    const part = (token: string) =>
      text.slice(
        Locale.format.indexOf(token),
        Locale.format.indexOf(token) + token.length,
      );
    const iso = part("YYYY") + "-" + part("MM") + "-" + part("DD");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || Locale.date(iso) !== text)
      return "";
    return new Date(iso + "T12:00:00").toLocaleDateString("sv-SE") === iso
      ? iso
      : "";
  }
  type(text: string) {
    const iso = DateField.parse(text);
    const valid =
      !text ||
      (iso &&
        (this.props.start ||
          iso === this.props.original ||
          iso >= EntryRules.today()));
    this.input.current!.setCustomValidity(
      valid
        ? ""
        : this.props.start
          ? tr("Invalid start date")
          : tr("Enter a valid date from today onward in the selected format."),
    );
    if (valid) {
      const min = this.props.minimum;
      if (min && iso < min) {
        this.input.current!.value = Locale.date(min);
        this.props.change(min);
      } else this.props.change(iso);
    }
  }
  choose(iso: string) {
    const input = this.input.current!;
    input.value = iso ? Locale.date(iso) : "";
    input.setCustomValidity("");
    this.props.change(iso);
    this.panel.current!.hidePopover();
    input.focus();
  }
  open() {
    this.opened = true;
    const start = this.props.value || EntryRules.today();
    this.month = new Date(start.slice(0, 7) + "-01T12:00:00");
    this.forceUpdate(() => {
      const panel = this.panel.current!;
      panel.showPopover();
      (
        panel.querySelector<HTMLButtonElement>("[aria-pressed=true]:enabled") ??
        panel.querySelector<HTMLButtonElement>("button[data-day]:enabled")
      )?.focus();
    });
  }
  shift(delta: number) {
    this.month.setMonth(this.month.getMonth() + delta);
    this.forceUpdate();
  }
  calendar() {
    const lang = Locale.current;
    const year = this.month.getFullYear(),
      m = this.month.getMonth();
    const today = EntryRules.today();
    const offset = (this.month.getDay() + 6) % 7;
    const count = new Date(year, m + 1, 0).getDate();
    const weekday = new Intl.DateTimeFormat(lang, { weekday: "short" });
    const full = new Intl.DateTimeFormat(lang, { dateStyle: "full" });
    return (
      <>
        {" "}
        <header>
          <button
            type="button"
            aria-label={tr("Previous month")}
            disabled={year === 1 && m === 0}
            onClick={() => this.shift(-1)}
          >
            <ChevronLeft />
          </button>
          <b aria-live="polite">
            {this.month.toLocaleDateString(lang, {
              month: "long",
              year: "numeric",
            })}
          </b>
          <button
            type="button"
            aria-label={tr("Next month")}
            disabled={year === 9999 && m === 11}
            onClick={() => this.shift(1)}
          >
            <ChevronRight />
          </button>
        </header>
        <div className="days">
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i}>{weekday.format(new Date(2024, 0, i + 1))}</span>
          ))}
          {Array.from({ length: count }, (_, i) => {
            const day = new Date(this.month);
            day.setDate(i + 1);
            const iso = day.toLocaleDateString("sv-SE");
            return (
              <button
                key={i}
                type="button"
                data-day={iso}
                style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
                aria-label={full.format(day)}
                aria-pressed={iso === this.props.value}
                aria-current={iso === today ? "date" : undefined}
                disabled={
                  !this.props.start &&
                  (iso < today || iso < (this.props.minimum ?? ""))
                }
                onClick={() => this.choose(iso)}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
        <footer>
          <button
            type="button"
            disabled={!!this.props.minimum}
            onClick={() => this.choose("")}
          >
            {tr("Clear")}
          </button>
          <button
            type="button"
            disabled={today < (this.props.minimum ?? "")}
            onClick={() => this.choose(today)}
          >
            {tr("Today")}
          </button>
        </footer>
      </>
    );
  }
  render() {
    return (
      <div className={this.props.start ? "dateField startField" : "dateField"}>
        {tr(this.props.start ? "Start date" : "Due date")}
        <div className="dateEntry">
          <input
            ref={this.input}
            aria-label={tr(this.props.start ? "Start date" : "Due date")}
            placeholder={Locale.date("2026-12-31")}
            defaultValue={this.props.value ? Locale.date(this.props.value) : ""}
            onChange={(e) => this.type(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                this.open();
              }
            }}
          />
          <button
            type="button"
            aria-label={tr("Calendar")}
            onClick={() => this.open()}
          >
            <CalendarDays />
          </button>
        </div>
        <div
          ref={this.panel}
          popover="auto"
          onToggle={(e) => {
            if (e.newState === "closed") {
              this.opened = false;
              this.forceUpdate();
            }
          }}
          className="calendar"
          role="dialog"
          aria-label={tr("Calendar")}
        >
          {this.opened && this.calendar()}
        </div>
      </div>
    );
  }
}
