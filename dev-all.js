import { spawn } from 'child_process';

const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

const serverProc = spawn('node', ['server/index.js'], { stdio: 'inherit' });
const viteProc = spawn(npmCmd, ['run', 'dev:client'], { stdio: 'inherit', shell: isWin });

function shutdown() {
  serverProc.kill('SIGINT');
  viteProc.kill('SIGINT');
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
