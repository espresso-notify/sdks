/**
 * Text of the project that reaches the terminal. A file name is the person's, and it can hold what a shell, Git or a terminal
 * reads as more than a name:
 *
 *   `shellPath`     a path as it is pasted into a command, or `null` when no safe command can hold it;
 *   `safeTerminal`  a text with the control characters that move a terminal (escape, bell, and the like) shown as `?`.
 */

/** A character that ends a line or controls a terminal: a path with one is never put in a printed command. */
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

/** `*`, `?`, `[` and `\`: Git reads them in a pathspec (`git checkout -- 'a*b'` restores every file that matches), on every platform. */
const GIT_GLOB = /[*?[\\]/;

/** In a path for Windows: a character that `cmd.exe` or PowerShell reads as more than a name, in or out of quotes. */
const WINDOWS_UNSAFE = /[&|<>^()$`"'%!;‘’‚‛“”„]/;

/**
 * A path as a person pastes it into a command, or `null` when no command is printed for it.
 *   - only letters, digits and `_ + = : . / -`: unchanged (nothing in it means something to a shell);
 *   - a control character or a line break: `null` (the line would break, or the terminal would obey it);
 *   - `*`, `?`, `[` or `\`: `null` on every platform (Git would read them as a pattern and the command could touch other files);
 *   - POSIX: in single quotes, where a shell expands nothing (a `'` inside becomes `'\''`);
 *   - Windows: `cmd.exe` and PowerShell quote in different ways, so a name with any character that either one reads gets
 *     `null`, and every other name goes in double quotes, which are safe in both.
 */
export function shellPath(rel: string, platform: string): string | null {
  if (CONTROL.test(rel) || GIT_GLOB.test(rel)) return null;
  if (/^[\w+=:./-]+$/.test(rel)) return rel;
  if (platform === 'win32') return WINDOWS_UNSAFE.test(rel) ? null : `"${rel}"`;
  return `'${rel.replace(/'/g, "'\\''")}'`;
}

/** Tab, line feed and carriage return stay: they are how text is laid out. Every other control character shows as `?`. */
// eslint-disable-next-line no-control-regex
const MOVES_TERMINAL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u2028\u2029]/g;

export const safeTerminal = (text: string): string => text.replace(MOVES_TERMINAL, '?');
