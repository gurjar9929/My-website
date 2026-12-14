import { emitKeypressEvents } from "node:readline";

export type HiddenTerminalInput = NodeJS.ReadableStream & {
  isTTY?: boolean;
  isRaw?: boolean;
  setRawMode?: (mode: boolean) => unknown;
};

type InterruptSignalSource = {
  once: (signal: "SIGINT", listener: () => void) => unknown;
  removeListener: (signal: "SIGINT", listener: () => void) => unknown;
};

export class HiddenTerminalInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HiddenTerminalInputError";
  }
}

export class HiddenTerminalInputCancelledError extends HiddenTerminalInputError {
  constructor() {
    super("Password input canceled; no changes were made.");
    this.name = "HiddenTerminalInputCancelledError";
  }
}

export function readHiddenInput(
  prompt: string,
  options: {
    input?: HiddenTerminalInput;
    output?: Pick<NodeJS.WriteStream, "write">;
    signals?: InterruptSignalSource;
  } = {},
): Promise<string> {
  const input: HiddenTerminalInput = options.input ?? process.stdin;
  const output = options.output ?? process.stdout;
  const signals: InterruptSignalSource = options.signals ?? process;
  const setRawMode = input.setRawMode;

  if (input.isTTY !== true || typeof setRawMode !== "function") {
    throw new HiddenTerminalInputError(
      "Hidden password input requires an interactive TTY. Run the command from PowerShell or a VS Code integrated terminal.",
    );
  }

  return new Promise((resolve, reject) => {
    let value = "";
    let finished = false;
    const wasRaw = input.isRaw === true;

    const cleanup = (): HiddenTerminalInputError | undefined => {
      input.removeListener("keypress", onKeypress);
      input.removeListener("error", onInputError);
      signals.removeListener("SIGINT", onInterrupt);

      let cleanupError: HiddenTerminalInputError | undefined;
      if (input.isRaw !== wasRaw) {
        try {
          setRawMode.call(input, wasRaw);
        } catch {
          cleanupError = new HiddenTerminalInputError(
            "Could not restore terminal input mode.",
          );
        }
      }
      input.pause();
      return cleanupError;
    };

    const finish = (error?: Error): void => {
      if (finished) return;
      finished = true;
      const cleanupError = cleanup();
      output.write("\r\n");
      const resultError = error ?? cleanupError;
      if (resultError) reject(resultError);
      else resolve(value);
    };

    const onInterrupt = (): void => finish(new HiddenTerminalInputCancelledError());
    const onInputError = (): void =>
      finish(new HiddenTerminalInputError("Terminal input failed; reset canceled."));
    const onKeypress = (
      sequence: string,
      key?: { name?: string; ctrl?: boolean; meta?: boolean },
    ): void => {
      if ((key?.ctrl && key.name === "c") || sequence === "\u0003") {
        finish(new HiddenTerminalInputCancelledError());
        return;
      }
      if (
        key?.name === "return" ||
        key?.name === "enter" ||
        sequence === "\r" ||
        sequence === "\n"
      ) {
        finish();
        return;
      }
      if (
        key?.name === "backspace" ||
        sequence === "\u007f" ||
        sequence === "\b"
      ) {
        value = Array.from(value).slice(0, -1).join("");
        return;
      }
      if (key?.ctrl || key?.meta || sequence.includes("\u001b")) return;

      value += Array.from(sequence)
        .filter((character) => character >= " " && character !== "\u007f")
        .join("");
    };

    try {
      emitKeypressEvents(input);
      input.on("keypress", onKeypress);
      input.once("error", onInputError);
      signals.once("SIGINT", onInterrupt);
      setRawMode.call(input, true);
      output.write(prompt);
      input.resume();
    } catch {
      const cleanupError = cleanup();
      reject(
        cleanupError ??
          new HiddenTerminalInputError("Unable to enable hidden terminal input."),
      );
    }
  });
}
