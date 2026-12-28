const { test } = require('node:test');
const assert = require('node:assert/strict');
const { clean, cnt, materializeTracks, parseLinks, parseTrackInput, pc, serializeTrackForShare, slugify } =
  require('../src/renderer/tracks');
const { compareVersions } = require('../src/main/version');

const track = {
  id: 'abc',
  name: 'DSA',
  color: '#7aa2f7',
  sections: [
    { title: 'Arrays', collapsed: true, items: [{ text: 'Two Sum', num: '1', done: true, links: [{ t: 'Problem', u: 'https://example.com/1' }] }] }
  ]
};

test('a shared track holds no progress', () => {
  const [cleaned] = clean({ tracks: [track] }).tracks;
  const shared = JSON.stringify(serializeTrackForShare(cleaned));
  assert.doesNotMatch(shared, /"(done|collapsed|id)"/);
  assert.match(shared, /example\.com/);
});

test('a shared track comes back the same, with nothing done', () => {
  const shared = serializeTrackForShare(clean({ tracks: [track] }).tracks[0]);
  const parsed = parseTrackInput(shared);
  assert.equal(parsed.kind, 'track');
  const [added] = materializeTracks(parsed.tracks, { resetProgress: true });
  assert.deepEqual(serializeTrackForShare(added), shared);
  assert.deepEqual(cnt(added), { d: 0, n: 1 });
});

test('a backup keeps its progress', () => {
  const parsed = parseTrackInput({ tracks: [track] });
  assert.equal(parsed.kind, 'backup');
  assert.deepEqual(cnt(materializeTracks(parsed.tracks)[0]), { d: 1, n: 1 });
});

test('accepts simpler lists', () => {
  assert.equal(parseTrackInput(['One', 'Two'], 'Topics.json').tracks[0].name, 'Topics');
  assert.equal(parseTrackInput([{ title: 'A', topics: ['x'] }]).tracks[0].sections[0].items[0].text, 'x');
  assert.equal(parseTrackInput({ title: 'T', categories: [] }).tracks[0].name, 'T');
});

test('refuses anything else', () => {
  for (const input of [null, 5, 'text', [], {}, { tracks: [] }]) assert.equal(parseTrackInput(input), null);
});

test('drops links that are not web addresses', () => {
  const [item] = parseTrackInput([{ text: 'x', links: [{ t: 'bad', u: 'javascript:alert(1)' }, 'https://ok.example'] }]).tracks[0].sections[0].items;
  assert.deepEqual(item.links.map((l) => l.u), ['https://ok.example/']);
  assert.deepEqual(parseLinks('Docs | example.com\njavascript:alert(1)\n\n'), [{ t: 'Docs', u: 'https://example.com/' }]);
});

test('drops colours that are not colours', () => {
  assert.match(clean({ tracks: [{ name: 'x', color: 'red;background:url(x)' }] }).tracks[0].color, /^#[0-9a-f]{6}$/);
});

test('small helpers', () => {
  assert.equal(pc(1, 3), 33);
  assert.equal(pc(0, 0), 0);
  assert.equal(slugify('C++ & DSA!'), 'c-dsa');
  assert.equal(compareVersions('v1.10.0', '1.9.9'), 1);
  assert.equal(compareVersions('1.0', '1.0.0'), 0);
  assert.equal(compareVersions('1.0.0', '2'), -1);
});
