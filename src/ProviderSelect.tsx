import { tr } from "./language.ts";
export function ProviderSelect({
  value,
  disabled,
  select,
}: {
  value: string;
  disabled: boolean;
  select: (id: string) => void;
}) {
  return (
    <select
      aria-label={tr("AI provider")}
      value={value}
      disabled={disabled}
      onChange={(event) => select(event.target.value)}
    >
      <option value="Ollama">Ollama</option>
      <option value="OpenAI">OpenAI API · Cloud</option>
      <option value="Compatible">{tr("OpenAI-compatible API")}</option>
      {window.lightflowAgent && (
        <>
          <option value="codex">Codex</option>
          <option value="claude">Claude Code</option>
        </>
      )}
    </select>
  );
}
