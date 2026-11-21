/**
 * How the wizard reads an answer. A choice question (yes or no, the plan question, a short numbered list) answers on one
 * key in a terminal: raw mode is on only while that question is open and is turned off on every way out (the answer, the
 * end of the input, Ctrl+C, the exit of the process, SIGTERM). Every other question, and every question when the input is
 * not a terminal (CI, a pipe, a test), reads a line ended by Enter, so scripted answers keep working.
 */

/** The keys that answer a choice question. */
export interface KeyChoice {
  /** The single keys that answer, in lower case; an upper-case key counts as its lower-case one. */
  keys: readonly string[];
  /** What Enter echoes when the question has a default; Enter then answers `''`. Absent: Enter is ignored. */
  enter?: string;
}

/** The part of `process.stdin` the prompter uses. */
export interface TerminalInput {
  isTTY?: boolean;
  setRawMode?(mode: boolean): unknown;
  setEncoding?(encoding: BufferEncoding): unknown;
  on(event: 'data', listener: (chunk: Buffer | string) => void): unknown;
  on(event: 'end' | 'close', listener: () => void): unknown;
  pause(): unknown;
  resume(): unknown;
}

export interface Terminal {
  input: TerminalInput;
  write(text: string): void;
  /** Ctrl+C pressed during a choice question (raw mode is already off). */
  interrupt(): void;
  /** Calls `restore` if the process exits or is stopped while raw mode is on (it drops the open question); returns a function that stops listening. */
  trap(restore: () => void): () => void;
}

export interface ConfirmOptions {
  defaultYes: boolean;
  allowAll?: boolean;
}

export interface Prompter {
  /** Writes the question and answers with what the person typed: the key of a choice, or a line (`''` for Enter or a closed input). */
  ask(question: string, choice?: KeyChoice): Promise<string>;
  confirm(question: string, options: ConfirmOptions): Promise<'yes' | 'no' | 'all'>;
}

const CTRL_C = '\u0003';
const ESCAPE = '\u001b';

interface Pending {
  choice?: KeyChoice;
  resolve(answer: string): void;
}

export function createPrompter(terminal: Terminal): Prompter {
  // Read on the first question only: the wizard never touches the input of a run that asks nothing.
  let stream: TerminalInput | undefined;
  const input = (): TerminalInput => (stream ??= terminal.input);
  const lines: string[] = [];
  const pending: Pending[] = [];
  let partial = '';
  let closed = false;
  let attached = false;
  let current: Pending | undefined;
  let raw = false;
  let release: (() => void) | undefined;

  const canReadKeys = (choice?: KeyChoice): boolean => choice !== undefined && input().isTTY === true && typeof input().setRawMode === 'function';

  const rawOff = (): void => {
    if (!raw) return;
    raw = false;
    input().setRawMode?.(false);
    release?.();
    release = undefined;
  };

  // The process is ending (exit, a stop signal): no answer may come any more, and a resumed input must not keep it waiting.
  const abandon = (): void => {
    current = undefined;
    pending.length = 0;
    rawOff();
    input().pause();
  };

  const rawOn = (): void => {
    raw = true;
    input().setRawMode?.(true);
    release = terminal.trap(abandon);
  };

  const settle = (answer: string, echo?: string): void => {
    const done = current;
    current = undefined;
    rawOff();
    if (echo !== undefined) terminal.write(`${echo}\n`);
    done?.resolve(answer);
    next();
  };

  function next(): void {
    if (current) return;
    const head = pending.shift();
    if (!head) {
      input().pause();
      return;
    }
    current = head;
    if (lines.length > 0) return settle(lines.shift()!);
    if (closed) return settle('');
    if (canReadKeys(head.choice)) rawOn();
    input().resume();
  }

  const onKeys = (text: string, choice: KeyChoice): void => {
    // An escape sequence (an arrow, a function key) is one chunk: none of it answers.
    if (text.startsWith(ESCAPE)) return;
    for (const character of text) {
      if (character === CTRL_C) {
        current = undefined;
        rawOff();
        terminal.write('\n');
        terminal.interrupt();
        next();
        return;
      }
      if (character === '\r' || character === '\n') {
        if (choice.enter !== undefined) return settle('', choice.enter);
        continue;
      }
      const key = character.toLowerCase();
      if (choice.keys.includes(key)) return settle(key, key);
    }
  };

  const onData = (chunk: Buffer | string): void => {
    const text = String(chunk);
    if (current && raw) return onKeys(text, current.choice!);
    partial += text;
    const parts = partial.split(/\r?\n/);
    partial = parts.pop() ?? '';
    lines.push(...parts);
    if (current && lines.length > 0) settle(lines.shift()!);
  };

  const onEnd = (): void => {
    if (closed) return;
    closed = true;
    if (partial !== '') {
      lines.push(partial);
      partial = '';
    }
    if (!current) return;
    if (raw) return settle('', '');
    settle(lines.length > 0 ? lines.shift()! : '');
  };

  const ask = (question: string, choice?: KeyChoice): Promise<string> => {
    terminal.write(question);
    if (!attached) {
      attached = true;
      input().setEncoding?.('utf8');
      input().on('data', onData);
      input().on('end', onEnd);
      input().on('close', onEnd);
    }
    return new Promise((resolve) => {
      pending.push({ choice, resolve });
      next();
    });
  };

  return {
    ask,
    confirm: async (question, options) => {
      const hint = options.allowAll ? (options.defaultYes ? '[Y/n/a]' : '[y/N/a]') : options.defaultYes ? '[Y/n]' : '[y/N]';
      const keys = options.allowAll ? ['y', 'n', 'a'] : ['y', 'n'];
      const answer = (await ask(`${question} ${hint} `, { keys, enter: options.defaultYes ? 'y' : 'n' })).trim().toLowerCase();
      if (answer === '') return options.defaultYes ? 'yes' : 'no';
      if (options.allowAll && (answer === 'a' || answer === 'all')) return 'all';
      return answer === 'y' || answer === 'yes' ? 'yes' : 'no';
    },
  };
}
