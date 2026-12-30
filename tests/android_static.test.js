import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../android/app/src/main/${p}`, import.meta.url), 'utf8');

test('Android manifest: offline by construction (only VIBRATE), no backup, no cleartext, single launcher activity', () => {
  const m = read('AndroidManifest.xml').replace(/<!--[\s\S]*?-->/g, ''); // comments may mention forbidden names
  const perms = [...m.matchAll(/<uses-permission[^>]*android:name="([^"]+)"/g)].map((x) => x[1]);
  assert.deepEqual(perms, ['android.permission.VIBRATE']);
  assert.ok(!/INTERNET|ACCESS_NETWORK|READ_EXTERNAL|WRITE_EXTERNAL|CAMERA|RECORD_AUDIO|LOCATION/.test(m));
  assert.match(m, /android:allowBackup="false"/);
  assert.match(m, /android:usesCleartextTraffic="false"/);
  assert.equal((m.match(/<activity[\s>]/g) || []).length, 1);
  assert.match(m, /android\.intent\.category\.LAUNCHER/);
});

test('MainActivity: WebView locked down, bridge limited to vibrate/exit, no Java 8 language features (the dex step does not desugar)', () => {
  const j = read('java/app/rightofway/game/MainActivity.java');
  for (const must of ['setAllowFileAccess(false)', 'setAllowUniversalAccessFromFileURLs(false)', 'file:///android_asset/index.html', 'shouldOverrideUrlLoading', 'onBackPressed', '__rowBack'])
    assert.ok(j.includes(must), `missing ${must}`);
  const bridge = [...j.matchAll(/@JavascriptInterface\s+public \w+ (\w+)/g)].map((x) => x[1]).sort();
  assert.deepEqual(bridge, ['exit', 'vibrate']);
  assert.ok(!/->|::/.test(j.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')), 'lambda / method reference found');
  assert.ok(!/setJavaScriptEnabled\(false\)/.test(j));
  assert.ok(!/loadUrl\("http/.test(j), 'must not load remote pages');
});

test('web app uses the native bridge names the Activity exposes', () => {
  const app = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  assert.ok(app.includes('RowNative.vibrate') && app.includes('window.__rowBack'));
});
