// Preloaded with `node -r`: records every child process the script opens into the file named by SPY_LOG.
const fs = require('node:fs');
const cp = require('node:child_process');
for (const name of ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork']) {
  const original = cp[name];
  cp[name] = function spied(...args) {
    fs.appendFileSync(process.env.SPY_LOG, `${name} ${String(args[0])}\n`);
    return original.apply(this, args);
  };
}
