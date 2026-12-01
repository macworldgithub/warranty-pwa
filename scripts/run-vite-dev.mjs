// Starts the PWA dev server from the repo root (used by .claude/launch.json).
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pwaDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const child = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', '5173', '--strictPort'], { cwd: pwaDir, stdio: 'inherit' });
child.on('exit', (code) => process.exit(code ?? 0));
