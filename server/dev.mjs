import { spawn } from 'node:child_process';

const apiPort = process.env.API_PORT || '3002';
const webPort = process.env.PORT || '5173';

const api = spawn(process.execPath, ['--no-warnings', 'server/index.mjs'], {
  stdio: 'inherit',
  env: { ...process.env, PORT: apiPort },
});

const vite = spawn('npx', ['vite', '--host', '--port', webPort], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, API_PORT: apiPort },
});

function cleanup(code = 0) {
  api.kill('SIGTERM');
  vite.kill('SIGTERM');
  process.exit(code);
}

api.on('exit', (code) => {
  if (code && code !== 0) cleanup(code);
});

vite.on('exit', (code) => {
  cleanup(code ?? 0);
});

process.on('SIGINT', () => cleanup(0));
process.on('SIGTERM', () => cleanup(0));
