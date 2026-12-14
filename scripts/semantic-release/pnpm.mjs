import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);

export function runPnpm(
  args,
  { cwd = process.cwd(), env = process.env, stdout = process.stdout, stderr = process.stderr } = {},
) {
  const platform = `${process.platform}-${process.arch}`;
  // The standalone platform package contains only the native publisher and its notices.
  const manifest = require.resolve(`@pnpm/exe.${platform}/package.json`);
  const executable = join(dirname(manifest), process.platform === 'win32' ? 'pnpm.exe' : 'pnpm');

  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.pipe(stdout, { end: false });
    child.stderr.pipe(stderr, { end: false });
    child.on('error', reject);
    child.on('close', (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`pnpm ${args[0]} exited with ${signal ?? code}`));
    });
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await runPnpm(process.argv.slice(2));
}
