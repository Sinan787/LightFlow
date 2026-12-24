import type { Line } from "./chats.ts";
import { z } from "zod";

export interface ModelProvider {
  readonly cloud?: boolean;
  complete(
    model: string,
    system: string,
    lines: Line[],
    signal: AbortSignal,
    tokens: number,
    format?: object,
  ): Promise<string>;
  readonly name: string;
  readonly endpoint: string;
  chat(
    model: string,
    lines: Line[],
    language: string,
    signal: AbortSignal,
  ): Promise<string>;
  listModels(signal: AbortSignal): Promise<string[]>;
}

export abstract class ChatAdapter implements ModelProvider {
  abstract readonly name: string;
  abstract readonly endpoint: string;
  abstract listModels(signal: AbortSignal): Promise<string[]>;
  abstract complete(
    ...args: Parameters<ModelProvider["complete"]>
  ): Promise<string>;
  protected async request(
    path: string,
    signal: AbortSignal,
    body?: object,
    headers: Record<string, string> = {},
  ) {
    const response = await fetch(this.endpoint + path, {
      signal,
      headers,
      redirect: "error",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
      ...(body
        ? {
            method: "POST",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {}),
    });
    if (!response.ok || !response.body) throw Error("Provider unavailable");
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let bytes = 0,
      text = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 131072) {
        await reader.cancel();
        throw Error("Response too large");
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode()) as unknown;
  }
  async chat(
    model: string,
    lines: Line[],
    language: string,
    signal: AbortSignal,
  ) {
    return this.complete(
      model,
      "Help plan projects and tasks. Reply concisely in " +
        language +
        ". Use Markdown, $...$ for inline math and $$...$$ for display math. You cannot read or modify boards. Never claim to have saved changes.",
      lines,
      signal,
      768,
    );
  }
}
/** Discovery has no access to projects, chat messages or board storage. */
export class OllamaAdapter extends ChatAdapter {
  readonly name = "Ollama";
  readonly endpoint = "http://127.0.0.1:11434";
  async complete(
    model: string,
    system: string,
    lines: Line[],
    signal: AbortSignal,
    tokens: number,
    format?: object,
  ) {
    const status = await this.request("/api/status", signal);
    if (
      !z
        .object({ cloud: z.object({ disabled: z.literal(true) }) })
        .safeParse(status).success
    )
      throw Error("local-only");
    if (!(await this.listModels(signal)).includes(model))
      throw Error("missing-model");
    const result = await this.request("/api/chat", signal, {
      model,
      stream: false,
      think: false,
      options: { num_predict: tokens },
      // Large string bounds can exceed Ollama’s grammar limits. Zod still checks every bound.
      format:
        format &&
        JSON.parse(
          JSON.stringify(format, (key, value) =>
            key === "maxLength" || key === "minLength" ? undefined : value,
          ),
        ),
      messages: [{ role: "system", content: system }, ...lines],
    });
    return z
      .object({
        message: z.object({
          role: z.literal("assistant"),
          content: z.string().trim().min(1),
        }),
      })
      .parse(result).message.content;
  }
  async listModels(signal: AbortSignal) {
    const { models } = z
      .object({
        models: z.array(
          z.object({
            name: z.string().min(1).max(256),
            remote_host: z.string().optional(),
            remote_model: z.string().optional(),
          }),
        ),
      })
      .parse(await this.request("/api/tags", signal));
    return models
      .filter(
        (m) =>
          !m.remote_host &&
          !m.remote_model &&
          !m.name.endsWith(":cloud") &&
          !m.name.endsWith("-cloud") &&
          !m.name.includes(":cloud-"),
      )
      .map((m) => m.name);
  }
}

export class OpenAIAdapter extends ChatAdapter {
  readonly compatible: boolean;
  get name() {
    return this.compatible ? "Compatible" : "OpenAI";
  }
  #endpoint = "";
  get endpoint() {
    return this.compatible ? this.#endpoint : "https://api.openai.com/v1";
  }
  setEndpoint(input: string) {
    if (!this.compatible) throw Error("fixed endpoint");
    this.setKey("");
    this.#endpoint = "";
    try {
      const url = new URL(input.trim());
      if (
        url.username ||
        url.password ||
        url.search ||
        url.hash ||
        input.includes("?") ||
        input.includes("#") ||
        input.includes("\\") ||
        /\s/.test(input.trim())
      )
        return;
      if (
        url.protocol !== "https:" &&
        !(
          url.protocol === "http:" &&
          ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)
        )
      )
        return;
      this.#endpoint = url.href
        .replace(/\/+$/, "")
        .replace(/\/(chat\/completions|models)$/, "");
    } catch {}
  }
  readonly cloud = true;
  #key = "";
  #session = new AbortController();
  private readonly approve: (
    body: string,
    signal: AbortSignal,
    lines: Line[],
    agent?: string,
    destination?: string,
  ) => Promise<boolean>;
  constructor(approve: OpenAIAdapter["approve"], compatible = false) {
    super();
    this.compatible = compatible;
    this.approve = approve;
  }
  setKey(value: string) {
    this.#session.abort();
    this.#session = new AbortController();
    this.#key = value.trim();
  }
  get ready() {
    return this.compatible ? !!this.endpoint : !!this.#key;
  }
  private async api(signal: AbortSignal, body?: object) {
    const headers = this.headers();
    signal.throwIfAborted();
    const bridge =
      this.compatible && typeof window !== "undefined" && window.compatibleAPI;
    if (!bridge)
      return this.request(
        body ? "/chat/completions" : "/models",
        signal,
        body,
        headers,
      );
    const id = crypto.randomUUID();
    const cancel = () => bridge.cancel(id);
    signal.addEventListener("abort", cancel, { once: true });
    try {
      const text = await bridge.request(
        id,
        this.endpoint,
        this.#key,
        JSON.stringify(body),
      );
      signal.throwIfAborted();
      if (!text) throw Error("Provider unavailable");
      return JSON.parse(text) as unknown;
    } finally {
      signal.removeEventListener("abort", cancel);
    }
  }
  private headers(): Record<string, string> {
    if (this.compatible && this.ready && !this.#key) return {};
    if (!this.ready) throw Error("missing-key");
    return { Authorization: "Bearer " + this.#key };
  }
  async listModels(signal: AbortSignal) {
    const result = await this.api(
      AbortSignal.any([signal, this.#session.signal]),
    );
    const ids = z
      .object({
        data: z.array(z.object({ id: z.string().trim().min(1).max(512) })),
      })
      .parse(result)
      .data.map((m) => m.id);
    if (this.compatible) return [...new Set(ids)].sort();
    return ids
      .filter(
        (id) =>
          /^(gpt-|o[134]($|-))/.test(id) &&
          !/audio|realtime|image|transcribe|tts|instruct|codex|search|pro|computer-use|deep-research/.test(
            id,
          ),
      )
      .sort(
        (a, b) =>
          Number(!/-(mini|nano)$/.test(a)) - Number(!/-(mini|nano)$/.test(b)) ||
          a.localeCompare(b),
      );
  }
  async complete(
    model: string,
    system: string,
    lines: Line[],
    signal: AbortSignal,
    tokens: number,
    format?: object,
  ) {
    const active = AbortSignal.any([signal, this.#session.signal]);
    active.throwIfAborted();
    const body = {
      model,
      ...(this.compatible
        ? { max_tokens: tokens }
        : {
            store: false,
            max_completion_tokens: tokens,
            ...(/^gpt-5(\.|-|$)|^o[134]/.test(model)
              ? { reasoning_effort: "low" }
              : {}),
          }),
      messages: [
        {
          role: "system",
          content:
            this.compatible && format
              ? system +
                " Return only JSON matching this schema: " +
                JSON.stringify(format)
              : system,
        },
        ...lines.map(({ role, content }) => ({ role, content })),
      ],
      ...(format && !this.compatible
        ? {
            response_format: {
              type: "json_schema",
              json_schema: {
                name: "lightflow",
                strict: true,
                schema: JSON.parse(
                  JSON.stringify(format, (key, value) =>
                    key === "$schema" ? undefined : value,
                  ),
                ),
              },
            },
          }
        : {}),
    };
    if (
      !(await this.approve(
        JSON.stringify(body, null, 2),
        active,
        lines,
        undefined,
        this.compatible ? this.endpoint + "/chat/completions" : undefined,
      ))
    )
      throw Error("declined");
    active.throwIfAborted();
    const result = await this.api(active, body);
    return z
      .object({
        choices: z
          .array(
            z.object({
              finish_reason: this.compatible
                ? z.literal("stop").nullish()
                : z.literal("stop"),
              message: z.object({ content: z.string().trim().min(1) }),
            }),
          )
          .min(1),
      })
      .parse(result).choices[0].message.content;
  }
}
