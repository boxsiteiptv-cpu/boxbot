export type AgentCommand = "pause" | "resume" | null;

function normalizeCommand(value: string) {
  return value.trim().toLocaleLowerCase("pt-BR");
}

/** Matches only the full configured command, never an ordinary sentence containing it. */
export function matchAgentCommand(
  text: string,
  pauseWord?: string | null,
  resumeWord?: string | null,
): AgentCommand {
  const command = normalizeCommand(text);
  if (!command) return null;

  const pause = normalizeCommand(pauseWord || "/pausar");
  const resume = normalizeCommand(resumeWord || "/despausar");

  if (command === pause) return "pause";
  if (command === resume) return "resume";
  return null;
}
