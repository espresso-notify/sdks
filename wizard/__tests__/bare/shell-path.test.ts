import { spawnSync } from 'node:child_process';
import { planPodfile } from '../../src/bare/ios/podfile';
import { applySplices } from '../../src/engine/splice';
import { safeTerminal, shellPath } from '../../src/engine/shell-path';
import { undo } from '../../src/engine/undo';
import '../helpers/owned';
import { rig } from '../helpers/io';
import { rnFixture } from '../helpers/rn';

/** The 21 characters that cmd.exe or PowerShell read as more than a name. */
const WINDOWS_UNSAFE = ['&', '|', '<', '>', '^', '(', ')', '$', '`', '"', "'", '%', '!', ';', '‘', '’', '‚', '‛', '“', '”', '„'];

describe('a path in a printed command (SW2-07)', () => {
  it.each(['linux', 'darwin', 'win32'])('a path of letters, digits and _ + = : . / - is printed as it is on %s', (platform) => {
    expect(shellPath('ios/HelloWorld/Info.plist', platform)).toBe('ios/HelloWorld/Info.plist');
    expect(shellPath('a_b+c=d:e.f/g-h', platform)).toBe('a_b+c=d:e.f/g-h');
  });

  it('POSIX: every hostile path goes in single quotes, and a real shell gives it back byte for byte', () => {
    const hostile = ['my app/Info.plist', "it's/x", 'a$(whoami)b', 'a`id`b', 'a;b', 'a&b|c', 'a b%c@d,e!f(g)', 'ünï/cødé', '-rf'];
    for (const name of hostile) {
      const quoted = shellPath(name, 'linux');
      expect(quoted).not.toBeNull();
      const answer = spawnSync('sh', ['-c', `printf %s ${quoted}`], { encoding: 'utf8' });
      expect(answer.stdout).toBe(name);
    }
  });

  it('Windows: a name with a space goes in double quotes, safe in cmd.exe and in PowerShell', () => {
    expect(shellPath('my app/Info.plist', 'win32')).toBe('"my app/Info.plist"');
  });

  it.each(WINDOWS_UNSAFE)('Windows: a name with %j gets no command, because cmd.exe or PowerShell would read it', (character) => {
    expect(shellPath(`a${character}b`, 'win32')).toBeNull();
  });

  it('Windows: the guard refuses exactly the 21 characters above, and no other character of the first 64K code points', () => {
    const refused: string[] = [];
    for (let code = 0x20; code <= 0xffff; code += 1) {
      if (code >= 0xd800 && code <= 0xdfff) continue; // lone surrogates are not text
      const character = String.fromCharCode(code);
      if (/[*?[\\]/.test(character) || /[\u007f-\u009f\u2028\u2029]/.test(character)) continue; // refused on every platform
      if (shellPath(`a${character}b`, 'win32') === null) refused.push(character);
    }
    expect(refused.sort()).toEqual([...WINDOWS_UNSAFE].sort());
  });

  it.each(['*', '?', '[', '\\'])('a name with %j gets no command on any platform, because Git reads it as a pattern', (character) => {
    for (const platform of ['linux', 'darwin', 'win32']) expect(shellPath(`a${character}b`, platform)).toBeNull();
  });

  it('a line break or another control character gives no command on any platform', () => {
    for (const platform of ['linux', 'win32']) for (const name of ['a\nb', 'a\rb', 'a\tb', 'a\u001bb', 'a\u0007b', 'a\u0085b', 'a\u2028b']) expect(shellPath(name, platform)).toBeNull();
  });
});

describe('what reaches the terminal (SW2-07)', () => {
  it('shows a control sequence as ? and keeps the layout characters', () => {
    expect(safeTerminal('a\u001b[2Kb\u0007c\u001b]52;c;eA==\u0007d')).toBe('a?[2Kb?c?]52;c;eA==?d');
    expect(safeTerminal('line one\n\tline two\r\n')).toBe('line one\n\tline two\r\n');
    expect(safeTerminal('ünï cødé ✓')).toBe('ünï cødé ✓');
  });
});

describe('the summary of --undo prints a command only for names that can be written safely (SW2-07)', () => {
  // A root component the wizard set up: its edits are recognised from the code wherever the file is.
  const edited = (name: string, platform = 'linux') => {
    const text = "import { usePushNotifications } from '@espresso-notify/react-native/hooks';\nimport { ESPRESSO_PUBLIC_KEY } from './config/espresso-notify';\n\nexport default function App() {\n  usePushNotifications({ projectId: ESPRESSO_PUBLIC_KEY });\n  return null;\n}\n";
    const r = rig({ files: { '/work/app/package.json': '{}', [`/work/app/${name}`]: text }, tty: true, cwd: '/work/app', platform });
    r.confirms.push('yes');
    return r;
  };

  it('a plain name is in the git checkout line', async () => {
    const r = edited('src/App.tsx');
    r.fs.files.set('/work/app/.git/HEAD', Buffer.from('ref'));
    await undo(r.io, { yes: false, dryRun: false });
    expect(r.out.join('')).toContain('`git checkout -- src/App.tsx`');
  });

  it('a name with a space is quoted for the shell of the platform', async () => {
    const r = edited('my src/App.tsx');
    r.fs.files.set('/work/app/.git/HEAD', Buffer.from('ref'));
    await undo(r.io, { yes: false, dryRun: false });
    expect(r.out.join('')).toContain("`git checkout -- 'my src/App.tsx'`");
    const w = edited('my src/App.tsx', 'win32');
    w.fs.files.set('/work/app/.git/HEAD', Buffer.from('ref'));
    await undo(w.io, { yes: false, dryRun: false });
    expect(w.out.join('')).toContain('`git checkout -- "my src/App.tsx"`');
  });

  it('a name that no command can hold gives a plain note, not a command', async () => {
    const r = edited('src*/App.tsx');
    r.fs.files.set('/work/app/.git/HEAD', Buffer.from('ref'));
    await undo(r.io, { yes: false, dryRun: false });
    const said = r.out.join('');
    expect(said).not.toContain('git checkout --');
    expect(said).toContain('no safe `git checkout` line');
  });
});
