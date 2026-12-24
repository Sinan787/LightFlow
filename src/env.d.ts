/// <reference types="vite/client" />
interface Window {
  lightflowAgent?: {
    run: (
      name: "codex" | "claude",
      prompt: string,
      files: boolean,
    ) => Promise<{ error?: "missing" | "failed" | "cancel"; text?: string }>;
    cancel: () => void;
  };
}
