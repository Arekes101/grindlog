const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const { JsonStore } = require('../src/main/store');

let folder;
let file;
let store;

beforeEach(async () => {
  folder = await fsp.mkdtemp(path.join(os.tmpdir(), 'grindlog-'));
  file = path.join(folder, 'tracker-data.json');
  store = new JsonStore(() => file, (data) => Array.isArray(data?.tracks));
});
afterEach(() => fsp.rm(folder, { recursive: true }));

test('saves and loads', async () => {
  assert.equal((await store.load()).status, 'missing');
  assert.equal(await store.save({ tracks: [1] }), true);
  assert.deepEqual(await store.load(), { status: 'ok', data: { tracks: [1] } });
});

test('many saves at once all succeed and the last one wins', async () => {
  const results = await Promise.all(Array.from({ length: 50 }, (_, n) => store.save({ tracks: [n] })));
  assert.ok(results.every(Boolean));
  assert.deepEqual((await store.load()).data, { tracks: [49] });
  assert.deepEqual(await fsp.readdir(folder), ['tracker-data.json']);
});

for (const [name, contents] of [['cut off', '{"tracks":[{"na'], ['empty', ''], ['of the wrong kind', '[]']]) {
  test(`keeps a file that is ${name}`, async () => {
    await fsp.writeFile(file, contents);
    const result = await store.load();
    assert.equal(result.status, 'damaged');
    await store.save({ tracks: [] });
    assert.equal(await fsp.readFile(result.keptAs, 'utf8'), contents);
  });
}

test('does not save over a file that cannot be opened', async () => {
  await fsp.mkdir(file);
  assert.equal((await store.load()).status, 'unavailable');
  assert.equal(await store.save({ tracks: [] }), false);
  assert.ok((await fsp.stat(file)).isDirectory());
});

test('refuses to save something that is not track data', async () => {
  assert.equal(await store.save(null), false);
});
