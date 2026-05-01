import { spawn } from 'node:child_process';

function getConfig() {
  return {
    scriptPath: process.env.KOEC_SCRIPT_PATH || '/app/submit.py',
    timeoutMs: parseInt(process.env.SUBMIT_TIMEOUT_MS || '30000', 10),
  };
}

/**
 * Spawn `python3 <KOEC_SCRIPT_PATH> ...args`. Inherits process.env, so
 * KOEC_ACCOUNT and KOEC_LOG_PATH automatically reach the child.
 *
 * Resolves with { exitCode, stdout, stderr, timedOut } regardless of success.
 * Never rejects.
 */
export function runScript(args) {
  const { scriptPath, timeoutMs } = getConfig();
  return new Promise((resolve) => {
    const child = spawn('python3', [scriptPath, ...args], {
      env: process.env,
    });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);
    child.stdout.on('data', (d) => {
      stdout += d.toString();
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ exitCode: code ?? -1, stdout, stderr, timedOut });
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({
        exitCode: -1,
        stdout,
        stderr: stderr + `\n${err.message}`,
        timedOut: false,
      });
    });
  });
}

export function runCheck() {
  return runScript(['--check']);
}

export function runSubmit(reading) {
  return runScript(['--yes', String(reading)]);
}
