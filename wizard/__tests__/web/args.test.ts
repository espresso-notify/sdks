// feature: platform.installer
import { HELP_TEXT, parseArgs } from '../../src/args';
import { chooseIntegration, RESERVED_INTEGRATIONS } from '../../src/integrations';

describe('--origin (SWW-04.2, SWW-04.3)', () => {
  it.each([
    [[], []],
    [['--origin', 'https://www.example.com'], ['https://www.example.com']],
    [['--origin=https://www.example.com'], ['https://www.example.com']],
    [['--origin', 'https://a.example.com', '--yes', '--origin', 'http://localhost:5173'], ['https://a.example.com', 'http://localhost:5173']],
    [['--origin=https://a.example.com', '--origin', 'https://b.example.com'], ['https://a.example.com', 'https://b.example.com']],
  ])('gathers %j into %j', (argv, expected) => {
    const options = parseArgs(argv);
    expect(options.origins).toEqual(expected);
    expect(options.error).toBeUndefined();
  });

  it.each([
    [['--origin']],
    [['--origin', '--yes']],
    [['--origin=']],
    [['--origin', '-y']],
  ])('%j says the value is missing', (argv) => {
    expect(parseArgs(argv).error).toBe('`--origin` needs a value after it.');
  });

  it('keeps the other options when --origin is repeated between them', () => {
    expect(parseArgs(['--pm', 'pnpm', '--origin', 'https://a.example.com', '--dry-run'])).toMatchObject({ pm: 'pnpm', dryRun: true, origins: ['https://a.example.com'] });
  });
});

describe('the web platform in the registry (SWW-04.2, SWW-08.3)', () => {
  it('-i web is no longer a reserved name (the integration itself is registered with the closing of the flow)', () => {
    expect((RESERVED_INTEGRATIONS as readonly string[]).includes('web')).toBe(false);
  });

  it('--help lists --origin and the -i option, and names no internal version', () => {
    const help = HELP_TEXT('0.2.0');
    expect(help).toContain('--origin <url>');
    expect(help).toContain('-i, --integration <name>');
    expect(help).not.toMatch(/\bv\d\b|\bphase\b|setup-wizard|\bfase\b/i);
  });

  it('a name the registry does not hold still exits 1 through chooseIntegration', () => {
    expect(chooseIntegration({ integration: 'flutter' })).toMatchObject({ ok: false, code: 1 });
  });
});
