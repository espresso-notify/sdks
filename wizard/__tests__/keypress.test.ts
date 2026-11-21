import { EventEmitter } from 'events';
import { createPrompter, type Terminal } from '../src/keypress';

/** A fake terminal: `tty` decides whether the input has `setRawMode`; every call is recorded in order. */
function fake(tty: boolean) {
  const events: string[] = [];
  const written: string[] = [];
  const emitter = new EventEmitter();
  const input = Object.assign(emitter, {
    isTTY: tty,
    setEncoding: jest.fn(),
    pause: jest.fn(() => void events.push('pause')),
    resume: jest.fn(() => void events.push('resume')),
    ...(tty ? { setRawMode: jest.fn((mode: boolean) => void events.push(`raw:${mode}`)) } : {}),
  });
  const traps: (() => void)[] = [];
  const terminal: Terminal = {
    input,
    write: (text) => {
      written.push(text);
      events.push(`write:${text}`);
    },
    interrupt: jest.fn(() => void events.push('interrupt')),
    trap: jest.fn((restore: () => void) => {
      traps.push(restore);
      events.push('trap');
      return () => {
        traps.splice(traps.indexOf(restore), 1);
        events.push('untrap');
      };
    }),
  };
  const send = (text: string) => input.emit('data', Buffer.from(text));
  return { input, terminal, events, written, traps, send, prompter: createPrompter(terminal) };
}

/** Lets the pending promise callbacks run. */
const tick = () => new Promise((resolve) => setImmediate(resolve));

describe('a choice question on a terminal', () => {
  it('turns raw mode on for the question only and answers on the key, without Enter (WSK-01)', async () => {
    const t = fake(true);
    const answer = t.prompter.ask('Go on? [Y/n] ', { keys: ['y', 'n'], enter: 'y' });
    await tick();
    expect(t.input.setRawMode).toHaveBeenCalledTimes(1);
    expect(t.input.setRawMode).toHaveBeenLastCalledWith(true);
    t.send('n');
    await expect(answer).resolves.toBe('n');
    expect(t.input.setRawMode).toHaveBeenLastCalledWith(false);
    expect(t.input.setRawMode).toHaveBeenCalledTimes(2);
  });

  it('turns raw mode off before it echoes the answer and a line break (WSK-02)', async () => {
    const t = fake(true);
    const answer = t.prompter.confirm('Write it?', { defaultYes: true });
    t.send('y');
    await expect(answer).resolves.toBe('yes');
    expect(t.written).toEqual(['Write it? [Y/n] ', 'y\n']);
    const off = t.events.indexOf('raw:false');
    expect(off).toBeGreaterThan(-1);
    expect(off).toBeLessThan(t.events.indexOf('write:y\n'));
  });

  it('ignores a key that is not an answer, and an arrow, and keeps the question open (WSK-03)', async () => {
    const t = fake(true);
    let settled = false;
    const answer = t.prompter.ask('Pick [y/n/e] ', { keys: ['y', 'n', 'e'], enter: 'y' }).then((a) => {
      settled = true;
      return a;
    });
    t.send('x');
    t.send('\u001b[A');
    t.send('\u001b[B');
    t.send('7');
    await tick();
    expect(settled).toBe(false);
    expect(t.events.filter((e) => e === 'raw:false')).toEqual([]);
    expect(t.written).toEqual(['Pick [y/n/e] ']);
    t.send('e');
    await expect(answer).resolves.toBe('e');
  });

  it('ignores an arrow on the per-file question, though its last byte is the letter of "all" (WSK-03)', async () => {
    const t = fake(true);
    let settled = false;
    const answer = t.prompter.confirm('Write App.tsx?', { defaultYes: true, allowAll: true }).then((a) => {
      settled = true;
      return a;
    });
    t.send('\u001b[A');
    await tick();
    expect(settled).toBe(false);
    expect(t.written).toEqual(['Write App.tsx? [Y/n/a] ']);
    t.send('n');
    await expect(answer).resolves.toBe('no');
  });

  it('answers the default on Enter and echoes it (WSK-04)', async () => {
    const t = fake(true);
    const yes = t.prompter.confirm('Write it?', { defaultYes: true });
    t.send('\r');
    await expect(yes).resolves.toBe('yes');
    const no = t.prompter.confirm('Continue anyway?', { defaultYes: false });
    t.send('\r');
    await expect(no).resolves.toBe('no');
    expect(t.written).toEqual(['Write it? [Y/n] ', 'y\n', 'Continue anyway? [y/N] ', 'n\n']);
  });

  it('ignores Enter on a question without a default', async () => {
    const t = fake(true);
    let settled = false;
    const answer = t.prompter.ask('Pick ', { keys: ['1', '2'] }).then((a) => {
      settled = true;
      return a;
    });
    t.send('\r');
    await tick();
    expect(settled).toBe(false);
    t.send('2');
    await expect(answer).resolves.toBe('2');
    expect(t.written).toEqual(['Pick ', '2\n']);
  });

  it('on Ctrl+C turns raw mode off, accepts nothing and raises the interrupt (WSK-05)', async () => {
    const t = fake(true);
    let settled = false;
    void t.prompter.confirm('Write it?', { defaultYes: true }).then(() => {
      settled = true;
    });
    t.send('\u0003');
    await tick();
    expect(settled).toBe(false);
    expect(t.terminal.interrupt).toHaveBeenCalledTimes(1);
    expect(t.input.setRawMode).toHaveBeenLastCalledWith(false);
    expect(t.events.indexOf('raw:false')).toBeLessThan(t.events.indexOf('interrupt'));
    expect(t.traps).toHaveLength(0);
    // A key pressed after the interrupt answers nothing.
    t.send('y');
    await tick();
    expect(settled).toBe(false);
  });

  it('holds the exit and SIGTERM trap only while raw mode is on, and the trap turns raw mode off (WSK-06)', async () => {
    const t = fake(true);
    const first = t.prompter.ask('Pick ', { keys: ['y'] });
    await tick();
    expect(t.traps).toHaveLength(1);
    t.send('y');
    await first;
    expect(t.traps).toHaveLength(0);
    void t.prompter.ask('Again ', { keys: ['y'] });
    await tick();
    expect(t.traps).toHaveLength(1);
    // The process exits (or gets SIGTERM) with the question open.
    t.traps[0]();
    expect(t.input.setRawMode).toHaveBeenLastCalledWith(false);
    expect(t.events.filter((e) => e === 'raw:false')).toHaveLength(2);
  });

  it('drops the open question when the trap runs, and pauses the input so nothing keeps the process waiting (WSK-06)', async () => {
    const t = fake(true);
    let settled = false;
    void t.prompter.ask('Pick ', { keys: ['y'], enter: 'y' }).then(() => {
      settled = true;
    });
    await tick();
    t.traps[0]();
    expect(t.events.slice(-2)).toEqual(['untrap', 'pause']);
    // Neither a key nor a whole line typed after it answers the dropped question.
    t.send('y');
    t.send('y\n');
    await tick();
    expect(settled).toBe(false);
    expect(t.written).toEqual(['Pick ']);
    expect(t.input.setRawMode).toHaveBeenCalledTimes(2);
  });

  it('accepts an upper-case key as its lower-case answer (WSK-07)', async () => {
    const t = fake(true);
    const answer = t.prompter.confirm('Write each?', { defaultYes: true, allowAll: true });
    t.send('A');
    await expect(answer).resolves.toBe('all');
    expect(t.written[1]).toBe('a\n');
  });

  it('takes the first accepted key of a chunk and ignores the rest', async () => {
    const t = fake(true);
    const answer = t.prompter.ask('Pick ', { keys: ['y', 'n'] });
    t.send('xny');
    await expect(answer).resolves.toBe('n');
    expect(t.written).toEqual(['Pick ', 'n\n']);
  });

  it('turns raw mode off and answers an empty string when the input closes', async () => {
    const t = fake(true);
    const answer = t.prompter.ask('Pick ', { keys: ['y', 'n'], enter: 'y' });
    await tick();
    t.input.emit('end');
    await expect(answer).resolves.toBe('');
    expect(t.input.setRawMode).toHaveBeenLastCalledWith(false);
    expect(t.traps).toHaveLength(0);
  });

  it('reads a free-text question as a line ended by Enter, without raw mode (WSK-09)', async () => {
    const t = fake(true);
    const answer = t.prompter.ask('Address of your site: ');
    t.send('https://');
    t.send('example.com\n');
    await expect(answer).resolves.toBe('https://example.com');
    expect(t.input.setRawMode).not.toHaveBeenCalled();
  });
});

describe('without a terminal', () => {
  it('reads a choice question as a line and never calls setRawMode (WSK-08)', async () => {
    const t = fake(false);
    const answer = t.prompter.confirm('Write it?', { defaultYes: false });
    t.send('yes\n');
    await expect(answer).resolves.toBe('yes');
    expect(t.terminal.trap).not.toHaveBeenCalled();
  });

  it('keeps the line answers of today: all, each, numbers, an empty line for the default', async () => {
    const t = fake(false);
    const first = t.prompter.confirm('Write a?', { defaultYes: true, allowAll: true });
    t.send('all\neach\n2\n\n');
    await expect(first).resolves.toBe('all');
    await expect(t.prompter.ask('Plan? ', { keys: ['y', 'n', 'e'], enter: 'y' })).resolves.toBe('each');
    await expect(t.prompter.ask('App [1-3] ', { keys: ['1', '2', '3'], enter: '' })).resolves.toBe('2');
    await expect(t.prompter.confirm('Write b?', { defaultYes: true })).resolves.toBe('yes');
    // No echo: the line the person typed is already on the screen.
    expect(t.written).toEqual(['Write a? [Y/n/a] ', 'Plan? ', 'App [1-3] ', 'Write b? [Y/n] ']);
  });

  it('answers a choice key typed on a line with Enter, and a closed input with the default', async () => {
    const t = fake(false);
    const first = t.prompter.ask('Pick ', { keys: ['y', 'n'] });
    t.send('n\r\n');
    await expect(first).resolves.toBe('n');
    const second = t.prompter.confirm('Again?', { defaultYes: true });
    t.input.emit('end');
    await expect(second).resolves.toBe('yes');
  });

  it('keeps the last line of a closed input that has no line break', async () => {
    const t = fake(false);
    const answer = t.prompter.ask('Key: ');
    t.send('pk_test_abc');
    t.input.emit('end');
    await expect(answer).resolves.toBe('pk_test_abc');
  });
});

describe('the input between questions', () => {
  it('pauses the input when no question waits, so a command run in the same terminal gets the keys (WSK-11)', async () => {
    const t = fake(true);
    const answer = t.prompter.ask('Pick ', { keys: ['y'] });
    await tick();
    expect(t.events.lastIndexOf('resume')).toBeGreaterThan(-1);
    t.send('y');
    await answer;
    expect(t.events[t.events.length - 1]).toBe('pause');
  });

  it('answers the next question with a line typed ahead', async () => {
    const t = fake(true);
    const first = t.prompter.ask('Name: ');
    t.send('app\ny\n');
    await expect(first).resolves.toBe('app');
    await expect(t.prompter.ask('Pick ', { keys: ['y', 'n'] })).resolves.toBe('y');
    expect(t.input.setRawMode).not.toHaveBeenCalled();
  });
});
