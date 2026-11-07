import { main } from './cli';
import { ENDPOINTS } from './constants';
import { nodeIo } from './spawn';

/** Waits until what was written to a stream has gone out. */
const flushed = (stream: NodeJS.WriteStream): Promise<void> => new Promise((resolve) => stream.write('', () => resolve()));

/** Ends the process once the output is out; a poll timer still waiting must not keep a finished run alive. */
async function leave(code: number): Promise<void> {
  await Promise.all([flushed(process.stdout), flushed(process.stderr)]);
  process.exit(code);
}

main(process.argv.slice(2), nodeIo(), ENDPOINTS).then(
  (code) => leave(code),
  (error: unknown) => {
    process.stderr.write(`[espresso-notify] The wizard stopped: ${error instanceof Error ? error.message : String(error)}\n`);
    return leave(2);
  },
);
