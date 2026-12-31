// Canonical test report: the ONLY source for test counts quoted anywhere in the docs.
// usage: node tools/test-report.mjs [--e2e]     (--e2e also runs the browser suite; needs Playwright, see tools/e2e-web.cjs)
import { spawnSync } from 'node:child_process';
const run = (cmd, args, env = {}) => spawnSync(cmd, args, { encoding: 'utf8', env: { ...process.env, ...env } });
const files = (await import('node:fs')).readdirSync('tests').filter((f) => f.endsWith('.test.js')).map((f) => `tests/${f}`);
const r = run('node', ['--test', ...files]);
const get = (k) => Number((r.stdout.match(new RegExp(`^# ${k} (\\d+)`, 'm')) || [])[1]);
console.log(`unit/integration: ${get('tests')} tests, ${get('pass')} pass, ${get('fail')} fail, ${get('skipped')} skipped (files: ${files.length})`);
let bad = get('fail') > 0 || get('tests') === 0;
if (process.argv.includes('--e2e')) {
  const npmRoot = run('npm', ['root', '-g']).stdout.trim();
  const e = run('node', ['tools/e2e-web.cjs'], { NODE_PATH: npmRoot });
  const pass = (e.stdout.match(/^PASS /gm) || []).length, fail = (e.stdout.match(/^FAIL /gm) || []).length;
  console.log(`browser e2e: ${pass} checks pass, ${fail} fail`);
  bad ||= fail > 0 || pass === 0;
}
process.exit(bad ? 1 : 0);
