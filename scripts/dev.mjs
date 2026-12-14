import { spawn } from 'node:child_process';
import http from 'node:http';

const VITE_URL = 'http://localhost:5173';
const isWindows = process.platform === 'win32';

function waitForServer(url, timeoutMs = 30000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      const req = http.get(url, (res) => {
        res.resume();
        resolve();
      });
      req.on('error', () => {
        if (Date.now() - start > timeoutMs) {
          reject(new Error(`Timed out waiting for ${url}`));
        } else {
          setTimeout(check, 300);
        }
      });
    };
    check();
  });
}

function runSyncCompile() {
  return new Promise((resolve, reject) => {
    const tsc = spawn(isWindows ? 'npx.cmd' : 'npx', ['tsc', '-p', 'tsconfig.electron.json'], {
      stdio: 'inherit',
      shell: isWindows,
    });
    tsc.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`tsc exited with code ${code}`));
    });
  });
}

async function main() {
  console.log('[dev] Compiling Electron main & preload...');
  await runSyncCompile();

  console.log('[dev] Starting Vite dev server...');
  const viteProc = spawn(isWindows ? 'npx.cmd' : 'npx', ['vite'], {
    stdio: 'inherit',
    shell: isWindows,
  });

  const cleanup = () => {
    if (!viteProc.killed) viteProc.kill();
  };
  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);

  await waitForServer(VITE_URL);
  console.log('[dev] Vite ready. Launching Electron...');

  const electronArgs = ['.'];
  if (process.platform === 'linux' && process.env.ELECTRON_NO_SANDBOX === '1') {
    electronArgs.unshift('--no-sandbox');
  }

  const electronProc = spawn(
    isWindows ? 'npx.cmd' : 'npx',
    ['electron', ...electronArgs],
    {
      stdio: 'inherit',
      shell: isWindows,
      env: {
        ...process.env,
        VITE_DEV_SERVER_URL: VITE_URL,
      },
    }
  );

  electronProc.on('exit', (code) => {
    cleanup();
    process.exit(code ?? 0);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
