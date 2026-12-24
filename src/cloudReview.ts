import type { Line } from "./chats.ts";
import { tr } from "./language.ts";

export function reviewCloud(
  body: string,
  signal: AbortSignal,
  lines: Line[],
  agent?: string,
  destination?: string,
) {
  return new Promise<boolean>((resolve) => {
    const root = document.querySelector(".app");
    if (!root || signal.aborted) return resolve(false);
    const dialog = document.createElement("dialog");
    dialog.className = "settings cloudReview";
    dialog.setAttribute("aria-label", tr("Review cloud request"));
    const title = document.createElement("h2");
    title.textContent = tr("Review cloud request");
    const note = document.createElement("p");
    note.textContent = destination
      ? tr(
          "Check the server and content. The provider may retain data and charge fees.",
        )
      : agent
        ? tr(
            "The CLI may send data to its provider. Charges may apply. Board changes require review.",
          )
        : tr(
            "OpenAI may retain data. API charges apply. Check the content before sending.",
          );
    const target = document.createElement("code");
    target.textContent =
      agent ?? destination ?? "https://api.openai.com/v1/chat/completions";
    const content = document.createElement("div");
    content.className = "reviewContent";
    content.tabIndex = 0;
    for (const line of lines) {
      const label = document.createElement("b");
      label.textContent = tr(
        line.role === "assistant" ? "Assistant" : "Message",
      );
      const message = document.createElement("div");
      message.className = "reviewMessage";
      message.textContent = line.content;
      content.append(label, message);
    }
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = tr("Full request");
    const preview = document.createElement("pre");
    preview.textContent = body;
    preview.tabIndex = 0;
    const cancel = document.createElement("button");
    cancel.textContent = tr("Cancel");
    cancel.autofocus = true;
    const send = document.createElement("button");
    send.className = "primary";
    send.textContent = destination
      ? tr("Send")
      : agent
        ? tr("Run agent")
        : tr("Send to OpenAI");
    const stop = () => dialog.close();
    cancel.onclick = stop;
    send.onclick = () => dialog.close("send");
    dialog.onclose = () => {
      signal.removeEventListener("abort", stop);
      dialog.remove();
      resolve(dialog.returnValue === "send" && !signal.aborted);
    };
    details.append(summary, preview);
    content.append(details);
    const footer = document.createElement("footer");
    footer.append(cancel, send);
    dialog.append(title, target, note, content, footer);
    root.append(dialog);
    dialog.showModal();
    signal.addEventListener("abort", stop, { once: true });
  });
}
