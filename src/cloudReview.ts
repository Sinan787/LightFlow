import { tr } from "./language.ts";

export function reviewCloud(body: string, signal: AbortSignal) {
  return new Promise<boolean>((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.className = "settings cloudReview";
    dialog.setAttribute("aria-label", tr("Review cloud request"));
    const title = document.createElement("h2");
    title.textContent = tr("Review cloud request");
    const note = document.createElement("p");
    note.textContent = tr(
      "OpenAI may retain data. API charges apply. Check the content before sending.",
    );
    const target = document.createElement("code");
    target.textContent = "https://api.openai.com/v1/chat/completions";
    const preview = document.createElement("pre");
    preview.textContent = body;
    preview.tabIndex = 0;
    const cancel = document.createElement("button");
    cancel.textContent = tr("Cancel");
    cancel.autofocus = true;
    const send = document.createElement("button");
    send.className = "primary";
    send.textContent = tr("Send to OpenAI");
    const stop = () => dialog.close();
    cancel.onclick = stop;
    send.onclick = () => dialog.close("send");
    dialog.onclose = () => {
      signal.removeEventListener("abort", stop);
      dialog.remove();
      resolve(dialog.returnValue === "send" && !signal.aborted);
    };
    dialog.append(title, target, note, preview, cancel, send);
    document.body.append(dialog);
    dialog.showModal();
    signal.addEventListener("abort", stop, { once: true });
  });
}
