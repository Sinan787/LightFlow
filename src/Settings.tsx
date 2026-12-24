import { week } from "./planning.ts";
import { display, profiles, sizes } from "./display.ts";
import type { ChatStore } from "./chats.ts";
import { Component, createRef } from "react";
import {
  Settings as Gear,
  X,
  Globe,
  CalendarDays,
  Monitor,
  Palette,
  Type,
} from "lucide-react";
import { tr, Locale, languages, type Message } from "./language.ts";
import type { ModelProvider } from "./provider.ts";

interface Props {
  store: ChatStore;
  provider: ModelProvider;
  theme: string;
  update: (theme?: string) => void;
}
export class Settings extends Component<Props> {
  dialog = createRef<HTMLDialogElement>();
  request?: AbortController;
  status?: Message;
  models: string[] = [];
  model = "";
  constructor(props: Props) {
    super(props);
    try {
      this.model = localStorage.getItem("model:" + props.provider.name) || "";
    } catch {}
  }
  cancel() {
    this.request?.abort();
    this.request = undefined;
    this.status = undefined;
    this.models = [];
  }
  componentWillUnmount() {
    this.cancel();
  }
  async connect() {
    this.cancel();
    const request = new AbortController();
    this.request = request;
    this.status = "Connecting…";
    this.forceUpdate();
    try {
      const models = await this.props.provider.listModels(
        AbortSignal.any([request.signal, AbortSignal.timeout(6000)]),
      );
      if (request.signal.aborted) return;
      this.models = models;
      this.status = models.length ? "Connected" : "No local models found";
    } catch {
      if (request.signal.aborted) return;
      this.status = "Connection failed. Check the local server.";
    }
    this.request = undefined;
    this.forceUpdate();
  }
  render() {
    const { provider, theme, update } = this.props;
    return (
      <>
        <button
          className="gear"
          title={tr("Settings")}
          aria-label={tr("Settings")}
          onClick={() => this.dialog.current!.showModal()}
        >
          <Gear />
        </button>
        <dialog
          className="settings"
          ref={this.dialog}
          aria-label={tr("Settings")}
          onClose={() => {
            this.cancel();
            this.forceUpdate();
          }}
        >
          <header>
            <h2>{tr("Settings")}</h2>
            <button
              aria-label={tr("Close")}
              onClick={() => this.dialog.current!.close()}
            >
              <X />
            </button>
          </header>
          <label className="locale">
            <Globe />
            {tr("Language")}
            <span aria-hidden="true">{Locale.current.toUpperCase()}</span>
            <select
              className="language"
              aria-label={tr("Language")}
              value={Locale.current}
              onChange={(e) => {
                Locale.set(e.target.value);
                update();
              }}
            >
              {Object.entries(languages).map(([code, name]) => (
                <option key={code} value={code} lang={code}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <CalendarDays />
            {tr("Date format")}
            <select
              value={Locale.format}
              onChange={(e) => {
                Locale.setFormat(e.target.value);
                update();
              }}
            >
              {Locale.formats.map((f) => (
                <option key={f} value={f}>
                  {Locale.date("2026-12-31", f)}
                </option>
              ))}
            </select>
          </label>
          <label>
            <Monitor />
            {tr("Appearance")}
            <select value={theme} onChange={(e) => update(e.target.value)}>
              {(["System", "Light", "Dark"] as const).map((t) => (
                <option key={t} value={t}>
                  {tr(t)}
                </option>
              ))}
            </select>
          </label>
          <section>
            <header>
              <b>{tr("Accessibility")}</b>
            </header>
            <label>
              <Palette />
              {tr("Color profile")}
              <select
                value={display.profile}
                onChange={(e) => {
                  display.save(e.target.value, display.size);
                  update();
                }}
              >
                {Object.entries(profiles).map(([key, name]) => (
                  <option key={key} value={key}>
                    {tr(name)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <Type />
              {tr("Font size")}
              <select
                value={display.size}
                onChange={(e) => {
                  display.save(display.profile, Number(e.target.value));
                  update();
                }}
              >
                {sizes.map((size) => (
                  <option key={size} value={size}>
                    {size}%
                  </option>
                ))}
              </select>
            </label>
          </section>
          <section>
            <header>
              <b>{tr("Work schedule")}</b>
            </header>
            <div
              role="group"
              aria-label={tr("Working days")}
              className="workdays"
            >
              {[1, 2, 3, 4, 5, 6, 0].map((day) => {
                const date = new Date(2024, 0, day || 7);
                const active = week.days.includes(day);
                return (
                  <button
                    key={day}
                    aria-label={date.toLocaleDateString(Locale.current, {
                      weekday: "long",
                    })}
                    aria-pressed={active}
                    disabled={active && week.days.length === 1}
                    onClick={() => {
                      week.save(
                        active
                          ? week.days.filter((d) => d !== day)
                          : [...week.days, day],
                        week.hours,
                      );
                      update();
                    }}
                  >
                    {date.toLocaleDateString(Locale.current, {
                      weekday: "short",
                    })}
                  </button>
                );
              })}
            </div>
            <label>
              {tr("Hours per day")}
              <select
                value={week.hours}
                onChange={(e) => {
                  week.save(week.days, Number(e.target.value));
                  update();
                }}
              >
                {Array.from({ length: 24 }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {i + 1}
                  </option>
                ))}
              </select>
            </label>
          </section>
          <section>
            <header>
              <b>{provider.name}</b>
              <button
                className="layout"
                disabled={!!this.request}
                onClick={() => this.connect()}
              >
                {tr("Test connection")}
              </button>
            </header>
            <code>{provider.endpoint}</code>
            <p>
              {tr("Only the model list is requested. No board data is sent.")}
            </p>
            {this.status && <p role="status">{tr(this.status)}</p>}
            {this.models.length > 0 ? (
              <label>
                {tr("Model")}
                <select
                  value={this.models.includes(this.model) ? this.model : ""}
                  onChange={(e) => {
                    this.model = e.target.value;
                    update();
                    try {
                      localStorage.setItem(
                        "model:" + provider.name,
                        this.model,
                      );
                    } catch {}
                    this.forceUpdate();
                  }}
                >
                  <option value="" disabled>
                    {tr("Select model")}
                  </option>
                  {this.models.map((model) => (
                    <option key={model}>{model}</option>
                  ))}
                </select>
              </label>
            ) : (
              this.model && (
                <p>
                  {tr("Saved model")} · {this.model}
                </p>
              )
            )}
            <label className="historySwitch">
              {tr("Save chats in this browser")}
              <input
                type="checkbox"
                checked={this.props.store.enabled}
                onChange={(e) => {
                  const enabled = e.target.checked;
                  if (
                    !enabled &&
                    !confirm(
                      tr(
                        "Remove saved chats for all boards? They will remain available in this tab until reload.",
                      ),
                    )
                  )
                    return;
                  this.props.store.toggle(enabled);
                  update();
                }}
              />
            </label>
            {this.props.store.error && (
              <p role="alert">{tr("Chat storage error")}</p>
            )}
          </section>
        </dialog>
      </>
    );
  }
}
