import { planIos, readUtf8 } from '../../src/bare/native';
import { rig } from '../helpers/io';
import { rnFixture } from '../helpers/rn';

const MB = 1024 * 1024;
const ROOT = '/work/app';

/** A Podfile of the template padded with comment lines to exactly `size` bytes. */
function podfileOf(size: number): string {
  const base = rnFixture('0.87.1', 'ios/Podfile');
  const pad = size - Buffer.byteLength(base);
  return pad === 0 ? base : `${base}${'#'.repeat(Math.max(0, pad - 1))}\n`;
}

describe('a native file above 1 MB, or that is not UTF-8, is not edited (SW2-05.8)', () => {
  it('a file of exactly 1 MB is read', () => {
    const text = podfileOf(MB);
    expect(Buffer.byteLength(text)).toBe(MB);
    const r = rig({ files: { [`${ROOT}/Podfile`]: text } });
    expect(readUtf8(r.io, `${ROOT}/Podfile`)).toEqual({ text });
  });

  it('a file of 1 MB and one byte is skipped, with the reason', () => {
    const r = rig({ files: { [`${ROOT}/Podfile`]: podfileOf(MB + 1) } });
    expect(readUtf8(r.io, `${ROOT}/Podfile`)).toEqual({ why: expect.stringContaining('larger than 1 MB') });
  });

  it('a file that is not valid UTF-8 is skipped, with the reason', () => {
    const r = rig({ files: {} });
    r.fs.files.set(`${ROOT}/Podfile`, Buffer.from([0x70, 0xff, 0xfe, 0x0a]));
    expect(readUtf8(r.io, `${ROOT}/Podfile`)).toEqual({ why: expect.stringContaining('not saved as UTF-8') });
  });

  it('a file that is missing is reported with the code of the error', () => {
    expect(readUtf8(rig().io, `${ROOT}/nothing`)).toEqual({ why: expect.stringContaining('ENOENT') });
  });

  it('the Podfile of 1 MB + 1 is a step for the person, and the one of 1 MB is edited', () => {
    const files = (size: number): Record<string, string> => ({ [`${ROOT}/ios/Podfile`]: podfileOf(size), [`${ROOT}/ios/HelloWorld.xcodeproj/project.pbxproj`]: rnFixture('0.87.1', 'ios/HelloWorld.xcodeproj/project.pbxproj') });
    const podfile = (size: number) => planIos(rig({ files: files(size) }).io, ROOT, 26).parts.find((part) => part.id === 'ios-podfile')!;
    expect(podfile(MB).result.kind).toBe('edit');
    const big = podfile(MB + 1);
    expect(big.result.kind).toBe('manual');
    if (big.result.kind === 'manual') expect(big.result.why).toContain('larger than 1 MB');
  });
});
