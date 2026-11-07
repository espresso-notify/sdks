// feature: platform.installer
// SW2-10.6 (T59): the options, the variable and the exit codes of the reference page are the ones `--help` prints.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { HELP_TEXT } from '../src/args';

const DOCS = path.resolve(__dirname, '..', '..', 'docs-site', 'content', 'docs');
const LOCALES = ['en', 'pt', 'es'] as const;
// The public mirror holds the wizard but not the documentation site: there the pages are not read and the cases are skipped.
const HAS_DOCS = existsSync(path.join(DOCS, 'en', 'react-native', 'reference.mdx'));

const help = HELP_TEXT('0.0.0');

/** The `Options:` block of the help, as "`-i`, `--integration <name>`" cells in the form the page writes them. */
function helpOptionCells(): string[] {
  const block = help.split('\nOptions:\n')[1].split('\n\n')[0];
  return block.split('\n').map((line) => {
    const match = /^ {2}(?:(-\w), )?(--[\w-]+)(?: (<[^>]+>))?\s{2,}\S/.exec(line);
    if (!match) throw new Error(`unreadable help line: ${line}`);
    const [, short, long, placeholder] = match;
    const longCell = `\`${long}${placeholder ? ` ${placeholder}` : ''}\``;
    return short ? `\`${short}\`, ${longCell}` : longCell;
  });
}

const helpVariables = (): string[] => {
  const block = help.split('\nEnvironment:\n')[1].split('\n\n')[0];
  return block.split('\n').map((line) => /^ {2}(\w+)\s/.exec(line)![1]);
};

const helpExitCodes = (): string[] => {
  const block = help.split('\nExit codes:\n')[1];
  return block.split('\n').flatMap((line) => {
    const match = /^ {2}(\d) {2}/.exec(line);
    return match ? [match[1]] : [];
  });
};

/** The rows of the first table that follows a heading, as arrays of cells (an escaped bar `\|` is one bar). */
function tableAfter(page: string, heading: RegExp): string[][] {
  const lines = page.split('\n');
  const at = lines.findIndex((line) => heading.test(line));
  expect(at).toBeGreaterThanOrEqual(0);
  const rows: string[][] = [];
  for (let i = at + 1; i < lines.length; i += 1) {
    if (rows.length > 0 && !lines[i].startsWith('|')) break;
    if (!lines[i].startsWith('|')) continue;
    const cells = lines[i].replace(/^\| /, '').replace(/ \|$/, '').split(/(?<!\\) \| /).map((cell) => cell.trim().replace(/\\\|/g, '|'));
    rows.push(cells);
  }
  return rows.slice(2); // the header and its separator
}

(HAS_DOCS ? describe : describe.skip).each(LOCALES)('reference page of the wizard, %s (SW2-10.6)', (locale) => {
  const whole = HAS_DOCS ? readFileSync(path.join(DOCS, locale, 'react-native', 'reference.mdx'), 'utf8') : '';
  // The section of the wizard is the last one of the page; the page has other tables with the same headings.
  const page = whole.slice(whole.search(/^## (Setup wizard|Asistente de instalación|Assistente de instalação)$/m));

  it('lists exactly the options of --help, in the same order and with the same placeholders', () => {
    const heading = locale === 'en' ? /^### Options$/ : /^### (Opciones|Opções)$/;
    const cells = tableAfter(page, heading).map((row) => row[0]);
    expect(cells).toEqual(helpOptionCells());
  });

  it('lists the variable of --help, with the two variables that skip the git check', () => {
    const heading = locale === 'en' ? /^### Environment$/ : /^### (Ambiente|Entorno)$/;
    const names = tableAfter(page, heading).map((row) => row[0].replace(/`/g, ''));
    expect(names).toEqual([...helpVariables(), 'ESPRESSO_NO_GIT_STATUS', 'EXPO_NO_GIT_STATUS']);
  });

  it('has one row for each exit code of --help and no other', () => {
    const heading = locale === 'en' ? /^### Exit codes$/ : /^### Códigos de (saída|salida)$/;
    const codes = tableAfter(page, heading).map((row) => row[0].replace(/`/g, ''));
    expect(codes).toEqual(helpExitCodes());
    expect(codes).toEqual(['0', '1', '2']);
  });

  it('says that a native file left to the person ends with exit code 2 and that --pods exists', () => {
    const heading = locale === 'en' ? /^### Exit codes$/ : /^### Códigos de (saída|salida)$/;
    const rows = tableAfter(page, heading);
    expect(rows[2][1]).toMatch(/native|nativo/);
    expect(helpOptionCells()).toContain('`--pods`');
  });

  it('cites no file of the old setup command', () => {
    expect(whole).not.toContain('sdk/bin');
    expect(whole).not.toContain('react-native@latest setup');
  });
});
