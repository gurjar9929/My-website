import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import test from "node:test";
import {
  readHiddenInput,
  type HiddenTerminalInput,
} from "../src/auth/hidden-terminal-input.ts";

function createTerminal(isTTY = true) {
  const modeChanges: boolean[] = [];
  const input = Object.assign(new PassThrough(), {
    isTTY,
    isRaw: false,
    setRawMode(mode: boolean) {
      modeChanges.push(mode);
      input.isRaw = mode;
    },
  });
  let outputText = "";

  return {
    input: input as PassThrough & HiddenTerminalInput,
    signals: new EventEmitter(),
    modeChanges,
    output: {
      write(text: string) {
        outputText += text;
        return true;
      },
      get text() {
        return outputText;
      },
    },
  };
}

test("reads hidden input, handles backspace and Enter, and restores terminal mode", async () => {
  const terminal = createTerminal();
  const pending = readHiddenInput("Password: ", {
    input: terminal.input,
    output: terminal.output,
    signals: terminal.signals,
  });

  terminal.input.write("abc\bX\r");

  assert.equal(await pending, "abX");
  assert.deepEqual(terminal.modeChanges, [true, false]);
  assert.equal(terminal.input.isRaw, false);
  assert.equal(terminal.input.isPaused(), true);
  assert.equal(terminal.output.text, "Password: \r\n");
});

test("cancels on Ctrl+C and restores terminal mode", async () => {
  const terminal = createTerminal();
  const pending = readHiddenInput("Password: ", {
    input: terminal.input,
    output: terminal.output,
    signals: terminal.signals,
  });

  terminal.input.write("\u0003");

  await assert.rejects(pending, /canceled/i);
  assert.deepEqual(terminal.modeChanges, [true, false]);
  assert.equal(terminal.input.isRaw, false);
  assert.equal(terminal.input.isPaused(), true);
});

test("refuses non-TTY input before enabling raw mode or prompting", async () => {
  const terminal = createTerminal(false);

  assert.throws(
    () =>
      readHiddenInput("Password: ", {
        input: terminal.input,
        output: terminal.output,
        signals: terminal.signals,
      }),
    /requires an interactive TTY/i,
  );
  assert.deepEqual(terminal.modeChanges, []);
  assert.equal(terminal.output.text, "");
});
