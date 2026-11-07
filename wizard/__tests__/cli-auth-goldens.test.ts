// feature: platform.installer
// The wizard tests read the answers of the sign-in server from text copies in __tests__/fixtures/cli-auth, so they run in the public
// mirror, where the backend is not. Here, in the monorepo, the copies must be the files the backend tests compare its answers with.
import { existsSync, readdirSync, readFileSync } from 'fs';
import path from 'path';

const COPIES = path.join(__dirname, 'fixtures', 'cli-auth');
const BACKEND = path.join(__dirname, '..', '..', 'backend', 'internal', 'api', 'testdata', 'cli_auth');

describe('the copies of the sign-in answers (SWS-14)', () => {
  it('are valid JSON objects', () => {
    const names = readdirSync(COPIES);
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) {
      expect(name).toMatch(/\.json$/);
      expect(typeof JSON.parse(readFileSync(path.join(COPIES, name), 'utf8'))).toBe('object');
    }
  });

  (existsSync(BACKEND) ? it : it.skip)('are byte for byte the files the backend compares its answers with', () => {
    expect(readdirSync(COPIES).sort()).toEqual(readdirSync(BACKEND).sort());
    for (const name of readdirSync(BACKEND)) {
      expect(readFileSync(path.join(COPIES, name), 'utf8')).toBe(readFileSync(path.join(BACKEND, name), 'utf8'));
    }
  });
});
