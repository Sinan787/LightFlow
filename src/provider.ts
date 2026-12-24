import type { Line } from "./chats.ts";
import { z } from "zod";

export interface ModelProvider {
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

/** Discovery has no access to projects, chat messages or board storage. */
export class OllamaAdapter implements ModelProvider {
  readonly name = "Ollama";
  readonly endpoint = "http://127.0.0.1:11434";
  private async request(path: string, signal: AbortSignal, body?: object) {
    const response = await fetch(this.endpoint + path, {
      signal,
      redirect: "error",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
      ...(body
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {}),
    });
    if (!response.ok || !response.body) throw Error("Ollama unavailable");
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
