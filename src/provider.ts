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
  readonly name = "OpenAI";
  readonly endpoint = "https://api.openai.com/v1";
  readonly cloud = true;
  #key = "";
  #session = new AbortController();
  private readonly approve: (
    body: string,
    signal: AbortSignal,
    lines: Line[],
  ) => Promise<boolean>;
  constructor(approve: OpenAIAdapter["approve"]) {
    super();
    this.approve = approve;
  }
  setKey(value: string) {
    this.#session.abort();
    this.#session = new AbortController();
    this.#key = value.trim();
  }
  get ready() {
    return !!this.#key;
  }
  private headers() {
    if (!this.ready) throw Error("missing-key");
    return { Authorization: "Bearer " + this.#key };
  }
  async listModels(signal: AbortSignal) {
    const result = await this.request(
      "/models",
      AbortSignal.any([signal, this.#session.signal]),
      undefined,
      this.headers(),
    );
    return z
      .object({ data: z.array(z.object({ id: z.string() })) })
      .parse(result)
      .data.map((m) => m.id)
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
      store: false,
      max_completion_tokens: tokens,
      ...(/^gpt-5(\.|-|$)|^o[134]/.test(model)
        ? { reasoning_effort: "low" }
        : {}),
      messages: [
        { role: "system", content: system },
        ...lines.map(({ role, content }) => ({ role, content })),
      ],
      ...(format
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
    if (!(await this.approve(JSON.stringify(body, null, 2), active, lines)))
      throw Error("declined");
    active.throwIfAborted();
    const result = await this.request(
      "/chat/completions",
      active,
      body,
      this.headers(),
    );
    return z
      .object({
        choices: z
          .array(
            z.object({
              finish_reason: z.literal("stop"),
              message: z.object({ content: z.string().trim().min(1) }),
            }),
          )
          .min(1),
      })
      .parse(result).choices[0].message.content;
  }
}
