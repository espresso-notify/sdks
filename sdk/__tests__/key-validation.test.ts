// feature: registration.initialize
//
// The shared key rule (NPA-11, Q23): every row of the key-validation fixture is read, nothing is typed here.
// refuse = the constructor throws; warn = it does not throw and logs a warning; accept = it neither throws nor warns.
import { PushClient } from '../src/index';

jest.mock('expo-notifications', () => ({}), { virtual: true });

const fixture = require('./fixtures/key-validation.json') as {
  rows: { key: string; outcome: 'accept' | 'warn' | 'refuse' }[];
};

describe('project key validation (shared fixture)', () => {
  it('the fixture has rows for all three outcomes', () => {
    const outcomes = new Set(fixture.rows.map((r) => r.outcome));
    expect([...outcomes].sort()).toEqual(['accept', 'refuse', 'warn']);
  });

  for (const row of fixture.rows) {
    it(`${row.outcome}: ${JSON.stringify(row.key)}`, () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation();
      try {
        if (row.outcome === 'refuse') {
          expect(() => new PushClient({ projectId: row.key })).toThrow();
          return;
        }
        expect(() => new PushClient({ projectId: row.key })).not.toThrow();
        if (row.outcome === 'warn') expect(warn).toHaveBeenCalled();
        else expect(warn).not.toHaveBeenCalled();
      } finally {
        warn.mockRestore();
      }
    });
  }

  it('the error for a secret key says the key belongs on the server and where to copy the public key', () => {
    let message = '';
    try {
      new PushClient({ projectId: 'sk_live_0123456789abcdef0123456789abcdef' });
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toContain('pk_');
    expect(message).toContain('server');
    expect(message).toContain('dashboard, under your project, API keys');
    expect(message).not.toContain('Project Settings');
    expect(message).not.toContain('sk_live_0123456789');
  });
});
