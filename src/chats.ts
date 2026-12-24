import { z } from "zod";
const line = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string(),
});
export type Line = z.infer<typeof line>;
const thread = z.object({
  title: z.string().max(80).optional(),
  id: z.string(),
  messages: z.array(line),
});
export type Thread = z.infer<typeof thread>;
const historySchema = z.object({
  active: z.string(),
  threads: z.array(thread),
});

export class Conversations {
  threads: Thread[] = [];
  active = "";
  constructor(data?: z.infer<typeof historySchema>) {
    if (data) {
      this.threads = data.threads;
      this.active = data.active;
    }
    if (!this.threads.length) this.create();
  }
  get current() {
    return this.threads.find((t) => t.id === this.active) ?? this.threads[0];
  }
  create() {
    this.active = crypto.getRandomValues(new Uint32Array(4)).join("-");
    this.threads.unshift({ id: this.active, messages: [] });
  }
  remove() {
    const target = this.current;
    this.threads = this.threads.filter((t) => t !== target);
    this.active = this.threads[0]?.id ?? "";
    if (!this.threads.length) this.create();
  }
}

/** Separate namespace so board imports and downloads never include messages. */
export class ChatStore {
  private temporary = new WeakSet<Thread>();
  persistent(thread: Thread) {
    return this.enabled && !this.temporary.has(thread);
  }
  private sessions = new Map<string, Conversations>();
  private prefix = "lf.chat:";
  enabled = true;
  error = false;
  constructor() {
    try {
      this.enabled = localStorage.getItem("chatHistory") !== "off";
    } catch {
      this.enabled = false;
      this.error = true;
    }
  }
  forBoard(name: string) {
    let session = this.sessions.get(name);
    if (!session) {
      try {
        const raw = this.enabled && localStorage.getItem(this.prefix + name);
        if (raw)
          session = new Conversations(historySchema.parse(JSON.parse(raw)));
      } catch {
        this.error = true;
      }
      session ??= new Conversations();
      this.sessions.set(name, session);
    }
    return session;
  }
  save(name: string) {
    const session = this.forBoard(name);
    if (!this.enabled) {
      this.temporary.add(session.current);
      return;
    }
    try {
      if (localStorage.getItem("chatHistory") === "off") {
        this.enabled = false;
        return;
      }
      const threads = session.threads.filter((t) => this.persistent(t));
      if (threads.length)
        localStorage.setItem(
          this.prefix + name,
          JSON.stringify({ active: session.active, threads }),
        );
      else localStorage.removeItem(this.prefix + name);
      this.error = false;
    } catch {
      this.error = true;
    }
  }
  toggle(enabled: boolean) {
    try {
      localStorage.setItem("chatHistory", enabled ? "on" : "off");
      this.enabled = enabled;
      if (!enabled) {
        for (const session of this.sessions.values())
          for (const thread of session.threads) this.temporary.add(thread);
        for (const key of Object.keys(localStorage))
          if (key.startsWith(this.prefix)) localStorage.removeItem(key);
      }
      this.error = false;
    } catch {
      this.error = true;
    }
  }
  rename(name: string, next: string) {
    const raw = localStorage.getItem(this.prefix + name);
    if (raw) localStorage.setItem(this.prefix + next, raw);
    else localStorage.removeItem(this.prefix + next);
    localStorage.removeItem(this.prefix + name);
    const session = this.sessions.get(name);
    if (session) this.sessions.set(next, session);
    this.sessions.delete(name);
  }
  remove(name: string) {
    this.sessions.delete(name);
    try {
      localStorage.removeItem(this.prefix + name);
    } catch {
      this.error = true;
    }
  }
}
