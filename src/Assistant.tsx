import { ProviderSelect } from "./ProviderSelect.tsx";
import { AgentChat } from "./agent.ts";
import { lazy, Suspense } from "react";
import { ListPlus } from "lucide-react";
import { BoardTransfer, type BoardDestination } from "./BoardTransfer.tsx";
import { ChatTitle } from "./proposals.ts";
import type { Thread } from "./chats.ts";
const RichText = lazy(() => import("./Markdown.tsx"));
import { Component, createRef } from "react";
import { Plus, Trash2, X, Send, Square, MessageSquare } from "lucide-react";
import type { ModelProvider } from "./provider.ts";
import type { ChatStore, Line } from "./chats.ts";
import { tr, Locale, languages, type Message } from "./language.ts";

interface Props extends BoardDestination {
  store: ChatStore;
  name: string;
  provider: ModelProvider;
  model: string;
  configure: (id: string, open?: boolean) => void;
  close: () => void;
  hidden: boolean;
}
export class Assistant extends Component<Props> {
  agent?: AgentChat;
  transfer = createRef<BoardTransfer>();
  titleRequest?: AbortController;
  async summarize(chat: Thread) {
    const { provider, model, store, name } = this.props;
    const request = new AbortController();
    this.titleRequest = request;
    try {
      const title = await ChatTitle.summarize(
        provider,
        model,
        chat.messages,
        AbortSignal.any([request.signal, AbortSignal.timeout(30000)]),
      );
      if (request.signal.aborted || !title) return;
      chat.title = title;
      store.save(name);
      this.forceUpdate();
    } catch {
      /* The local fallback remains available if the model is busy. */
    }
  }
  get history() {
    return this.props.store.forBoard(this.props.name);
  }
  get current() {
    return this.history.current;
  }
  drafts = new Map<string, string>();
  log = createRef<HTMLDivElement>();
  request?: AbortController;
  error?: Message;
  get draft() {
    return this.drafts.get(this.current.id) ?? "";
  }
  cancel() {
    this.titleRequest?.abort();
    this.request?.abort();
    this.request = undefined;
    this.error = undefined;
  }
  componentWillUnmount() {
    this.cancel();
  }
  componentDidUpdate(previous: Props) {
    if (previous.provider !== this.props.provider) this.agent = undefined;
    if (
      previous.model !== this.props.model ||
      previous.provider !== this.props.provider
    ) {
      this.cancel();
      this.forceUpdate();
    }
    if (previous.hidden && !this.props.hidden) this.scroll();
  }
  scroll = () => {
    const el = this.log.current;
    if (el) el.scrollTop = el.scrollHeight;
  };
  change(action: () => void) {
    this.cancel();
    action();
    this.props.store.save(this.props.name);
    this.forceUpdate(this.scroll);
  }
  async send() {
    const { store, name } = this.props;
    const provider = this.agent ?? this.props.provider;
    const model = this.agent?.name ?? this.props.model;
    const content = this.draft.trim();
    if (!content || !model || this.request) return;
    this.titleRequest?.abort();
    const chat = this.current;
    const prompt: Line = { role: "user", content };
    const lines = [prompt];
    const bytes = new TextEncoder();
    let remaining = 6000 - bytes.encode(content).length;
    for (
      let i = chat.messages.length - 2;
      i >= Math.max(0, chat.messages.length - 4);
      i -= 2
    ) {
      const pair = chat.messages.slice(i, i + 2);
      remaining -= bytes.encode(pair.map((m) => m.content).join("")).length;
      if (remaining < 0) break;
      lines.unshift(...pair);
    }
    if (bytes.encode(content).length > 2600) {
      this.error = "Shorten your message.";
      this.forceUpdate();
      return;
    }
    const request = new AbortController();
    this.request = request;
    this.error = undefined;
    this.forceUpdate(this.scroll);
    try {
      const reply = await provider.chat(
        model,
        lines,
        languages[Locale.current],
        AbortSignal.any([request.signal, AbortSignal.timeout(90000)]),
      );
      if (request.signal.aborted) return;
      chat.messages.push(prompt, { role: "assistant", content: reply });
      if (chat.messages.length === 2) {
        chat.title = ChatTitle.fallback(chat.messages);
        if (!provider.cloud) void this.summarize(chat);
      }
      this.drafts.delete(chat.id);
      store.save(name);
    } catch (e) {
      if (request.signal.aborted) return;
      this.error =
        e instanceof Error && e.message === "declined"
          ? undefined
          : e instanceof Error && e.message === "local-only"
            ? "Local-only mode could not be verified."
            : e instanceof Error && e.message === "missing-model"
              ? "Select model"
              : provider instanceof AgentChat
                ? e instanceof Error && e.message === "missing"
                  ? "CLI not found. Install it and sign in first."
                  : "Agent failed. Check CLI login and folder permissions."
                : provider.cloud
                  ? "Check your API key, model and quota."
                  : "Request failed. Check Ollama and try again.";
    }
    if (request.signal.aborted) return;
    this.request = undefined;
    this.forceUpdate(this.scroll);
  }
  render() {
    const { store } = this.props;
    const model = this.agent?.name ?? this.props.model;
    return (
      <section
        className="assistant"
        hidden={this.props.hidden}
        aria-label={tr("Assistant")}
      >
        <BoardTransfer
          ref={this.transfer}
          provider={this.agent ?? this.props.provider}
          model={model}
          projects={this.props.projects}
          review={this.props.review}
        />
        <header>
          <MessageSquare />
          <b>{tr("Assistant")}</b>
          <button onClick={() => this.change(() => this.history.create())}>
            <Plus />
            {tr("New chat")}
          </button>
          <button aria-label={tr("Close")} onClick={this.props.close}>
            <X />
          </button>
        </header>
        <div className="chatPicker">
          <select
            aria-label={tr("Chats")}
            value={this.current.id}
            onChange={(e) =>
              this.change(() => {
                this.history.active = e.target.value;
              })
            }
          >
            {this.history.threads.map((t, i) => (
              <option key={t.id} value={t.id}>
                {t.title ||
                  ChatTitle.fallback(t.messages.slice(0, 2)) ||
                  tr("New chat") + " " + (this.history.threads.length - i)}
              </option>
            ))}
          </select>
          <button
            aria-label={tr("Delete chat")}
            className="danger"
            onClick={() => {
              if (confirm(tr("Delete this conversation?")))
                this.change(() => {
                  this.drafts.delete(this.current.id);
                  this.history.remove();
                });
            }}
          >
            <Trash2 />
          </button>
        </div>
        <small>
          <div className="providerRow">
            <ProviderSelect
              value={this.agent?.id ?? this.props.provider.name}
              disabled={!!this.request}
              select={(id) => {
                this.cancel();
                this.agent =
                  id === "codex" || id === "claude"
                    ? new AgentChat(id)
                    : undefined;
                if (!this.agent) this.props.configure(id);
                this.forceUpdate();
              }}
            />
            {!this.agent && (
              <button
                disabled={!!this.request}
                onClick={() =>
                  this.props.configure(this.props.provider.name, true)
                }
              >
                {tr("Settings")}
              </button>
            )}
          </div>
          {this.agent ? (
            tr(
              "The CLI may send data to its provider. Charges may apply. Board changes require review.",
            )
          ) : (
            <> {model || tr("Choose a model in Settings.")}</>
          )}
        </small>
        <div role="log" ref={this.log}>
          {this.current.messages.map((line, i) => (
            <div
              className={line.role === "assistant" ? "reply" : "user"}
              key={this.current.id + i}
            >
              <Suspense fallback={line.content}>
                <RichText text={line.content} />
              </Suspense>
              {line.role === "assistant" && (
                <button
                  className="layout"
                  disabled={!!this.request || !model}
                  onClick={() => {
                    this.titleRequest?.abort();
                    this.transfer.current?.open(line.content);
                  }}
                >
                  <ListPlus />
                  {tr("Add to board")}
                </button>
              )}
            </div>
          ))}
          {this.request && (
            <>
              <div className="user">{this.draft}</div>
              <div>{tr("Thinking…")}</div>
            </>
          )}
        </div>
        {this.error && <p role="alert">{tr(this.error)}</p>}
        {store.error && <p role="alert">{tr("Chat storage error")}</p>}
        <small>
          {store.persistent(this.current) && !store.error
            ? tr("Saved in this browser")
            : tr("Session only")}
        </small>
        <small>
          {tr("Only this message and up to two previous exchanges are sent.")}
        </small>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            this.send();
          }}
        >
          <textarea
            aria-label={tr("Message")}
            disabled={!!this.request}
            placeholder={tr("Message")}
            value={this.draft}
            onChange={(e) => {
              this.drafts.set(this.current.id, e.target.value);
              this.forceUpdate();
            }}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                this.send();
              }
            }}
          />
          {this.request ? (
            <button
              type="button"
              aria-label={tr("Cancel")}
              onClick={() => {
                this.cancel();
                this.forceUpdate();
              }}
            >
              <Square />
            </button>
          ) : (
            <button
              className="primary"
              aria-label={tr("Send")}
              disabled={!model || !this.draft.trim()}
            >
              <Send />
            </button>
          )}
        </form>
      </section>
    );
  }
}
