import { spawnSync } from 'node:child_process';

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function runStep(label, cmd, args, opts = {}) {
  console.log(`\n=== ${label} ===`);
  const res = spawnSync(cmd, args, { stdio: 'inherit', ...opts });
  if (res.error) return res;
  if (res.status !== 0) {
    console.error(`[VERIFY FAIL] ${label} exited with code ${res.status}`);
    process.exit(res.status || 1);
  }
  return res;
}

runStep('Vitest Unit & DOM Tests', npmCmd, ['test'], { shell: true });
runStep('Vite Production Build', npmCmd, ['run', 'build'], { shell: true });

let secRes = runStep('Secrets & Privacy Scan', 'python', ['scripts/check_secrets.py']);
if (secRes.error && secRes.error.code === 'ENOENT') {
  secRes = runStep('Secrets & Privacy Scan (python3)', 'python3', ['scripts/check_secrets.py']);
}
if (secRes.error) {
  console.error(`[VERIFY FAIL] Python check_secrets error: ${secRes.error.message}`);
  process.exit(1);
}

let docRes = runStep('Documentation Link Check', 'python', ['scripts/verify_docs.py']);
if (docRes.error && docRes.error.code === 'ENOENT') {
  docRes = runStep('Documentation Link Check (python3)', 'python3', ['scripts/verify_docs.py']);
}
if (docRes.error) {
  console.error(`[VERIFY FAIL] Python verify_docs error: ${docRes.error.message}`);
  process.exit(1);
}

console.log('\n[VERIFY PASS] All tests, build, secret scan, and doc link checks succeeded.');
