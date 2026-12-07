(() => {
  const KEY = 'grindlog:v1';
  const LEGACY_KEY = 'study-tracker:v2';
  const COLORS = ['#7aa2f7', '#6fd3b0', '#e6b46a', '#c79bea', '#ef8fa0', '#6cc8e0'];
  const TAGS = ['', 'Easy', 'Medium', 'Hard', 'Core', 'Advanced'];
  const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);

  const app = document.getElementById('app');
  const toastEl = document.getElementById('toast');
  const fsB = document.getElementById('fs');

  let ok = true;
  let state = { tracks: [] };
  let ui = { id: null, edit: false, filter: 'all', q: '' };

  function h(tag, a, ...kids) {
    const e = document.createElement(tag);
    let val;
    for (const k in a || {}) {
      const v = a[k];
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'style') e.style.cssText = v;
      else if (k === 'value') val = v;
      else if (k === 'checked') e.checked = !!v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) {
      if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
    }
    if (val !== undefined) e.value = val;
    return e;
  }

  const P = {
    check: 'M5 12.5l4.5 4.5L19 7.5',
    chev: 'M6 9l6 6 6-6',
    x: 'M6 6l12 12M18 6L6 18',
    up: 'M6 15l6-6 6 6',
    link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1',
    fs: 'M8 3H5a2 2 0 00-2 2v3M16 3h3a2 2 0 012 2v3M8 21H5a2 2 0 01-2-2v-3M16 21h3a2 2 0 002-2v-3',
    fsx: 'M9 3v4a2 2 0 01-2 2H3M15 3v4a2 2 0 002 2h4M9 21v-4a2 2 0 00-2-2H3M15 21v-4a2 2 0 012-2h4',
    back: 'M15 6l-6 6 6 6',
    search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM21 21l-4.3-4.3',
    share: 'M4 12v7a2 2 0 002 2h12a2 2 0 002-2v-7M16 6l-4-4-4 4M12 2v13',
    trash: 'M3 6h18M8 6V4a1 1 0 011-1h6a1 1 0 011 1v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6'
  };

  function ic(n, s = 18, w = 2) {
    const d = document.createElement('span');
    d.style.display = 'grid';
    d.innerHTML = `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"><path d="${P[n]}"/></svg>`;
    return d.firstChild;
  }

  function ring(p, col, s = 84, w = 7) {
    const r = (s - w) / 2;
    const c = 2 * Math.PI * r;
    const d = h('div', { class: 'ring', style: `width:${s}px;height:${s}px` });
    d.innerHTML = `<svg width="${s}" height="${s}"><circle cx="${s / 2}" cy="${s / 2}" r="${r}" fill="none" stroke="#262a34" stroke-width="${w}"/><circle cx="${s / 2}" cy="${s / 2}" r="${r}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p / 100)}" transform="rotate(-90 ${s / 2} ${s / 2})"/></svg><span>${p}%</span>`;
    return d;
  }

  /* Data normalization & persistence */
  function normalizeLinks(rawLinks, singleUrl) {
    const out = [];
    const list = Array.isArray(rawLinks) ? rawLinks : [];
    for (const l of list) {
      if (!l) continue;
      if (typeof l === 'string' && /^https?:\/\//i.test(l.trim())) {
        try {
          const u = new URL(l.trim());
          out.push({ t: u.hostname.replace(/^www\./, ''), u: u.href });
        } catch {}
      } else if (typeof l === 'object' && typeof l.u === 'string' && /^https?:\/\//i.test(l.u)) {
        out.push({ t: String(l.t || l.u).slice(0, 80), u: String(l.u).slice(0, 500) });
      } else if (typeof l === 'object' && typeof l.url === 'string' && /^https?:\/\//i.test(l.url)) {
        out.push({ t: String(l.title || l.t || l.url).slice(0, 80), u: String(l.url).slice(0, 500) });
      }
    }
    if (typeof singleUrl === 'string' && /^https?:\/\//i.test(singleUrl.trim())) {
      try {
        const u = new URL(singleUrl.trim());
        if (!out.some((x) => x.u === u.href)) {
          out.push({ t: u.hostname.replace(/^www\./, ''), u: u.href });
        }
      } catch {}
    }
    return out.slice(0, 20);
  }

  function cleanItem(x) {
    if (typeof x === 'string') {
      const text = x.slice(0, 300).trim();
      return text ? { id: uid(), text, tag: '', num: '', done: false, links: [] } : null;
    }
    if (!x || typeof x !== 'object') return null;
    const str = (v, m = 300) => String(v == null ? '' : v).slice(0, m);
    const id = (v) => (typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : uid());
    const text = str(x.text ?? x.title ?? x.name ?? '').trim();
    if (!text) return null;
    return {
      id: id(x.id),
      text,
      tag: str(x.tag ?? x.difficulty ?? x.category ?? '', 20),
      num: str(x.num ?? x.number ?? '', 10),
      done: !!x.done,
      links: normalizeLinks(x.links, x.url || x.link)
    };
  }

  function cleanSection(c) {
    if (!c || typeof c !== 'object') return null;
    const str = (v, m = 300) => String(v == null ? '' : v).slice(0, m);
    const id = (v) => (typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : uid());
    const arr = (v) => (Array.isArray(v) ? v : []);
    return {
      id: id(c.id),
      title: str(c.title ?? c.name ?? 'Untitled', 140) || 'Untitled',
      collapsed: !!c.collapsed,
      items: arr(c.items ?? c.topics ?? c.problems).map(cleanItem).filter(Boolean)
    };
  }

  function cleanTrack(t, idx = 0) {
    if (!t || typeof t !== 'object') return null;
    const str = (v, m = 300) => String(v == null ? '' : v).slice(0, m);
    const id = (v) => (typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : uid());
    const arr = (v) => (Array.isArray(v) ? v : []);
    return {
      id: id(t.id),
      name: str(t.name ?? t.title ?? 'Untitled', 80) || 'Untitled',
      sub: str(t.sub ?? t.description ?? '', 140),
      color: /^#[0-9a-f]{6}$/i.test(t.color) ? t.color : COLORS[idx % COLORS.length],
      showNum: typeof t.showNum === 'boolean' ? t.showNum : undefined,
      sections: arr(t.sections ?? t.categories).map(cleanSection).filter(Boolean)
    };
  }

  function clean(s) {
    if (!s || !Array.isArray(s.tracks)) return null;
    return {
      tracks: s.tracks.map((t, i) => cleanTrack(t, i)).filter(Boolean)
    };
  }

  function parseTrackInput(raw, fallbackName = 'Imported Track') {
    const baseName = fallbackName.replace(/\.json$/i, '').trim() || 'Imported Track';
    if (!raw || typeof raw !== 'object') return null;

    if (Array.isArray(raw.tracks)) {
      const cleaned = clean(raw);
      return cleaned && cleaned.tracks.length ? { kind: 'backup', tracks: cleaned.tracks } : null;
    }

    if (Array.isArray(raw)) {
      if (!raw.length) return null;
      if (raw[0] && typeof raw[0] === 'object' && Array.isArray(raw[0].sections || raw[0].categories)) {
        const tracks = raw.map((t, i) => cleanTrack(t, i)).filter(Boolean);
        return tracks.length ? { kind: 'tracks', tracks } : null;
      }
      if (raw[0] && typeof raw[0] === 'object' && Array.isArray(raw[0].items || raw[0].topics || raw[0].problems)) {
        const trackObj = cleanTrack({ name: baseName, sections: raw }, state.tracks.length);
        return trackObj ? { kind: 'track', tracks: [trackObj] } : null;
      }
      const items = raw.map(cleanItem).filter(Boolean);
      if (items.length) {
        return {
          kind: 'track',
          tracks: [cleanTrack({ name: baseName, sections: [{ title: 'Topics', items }] }, state.tracks.length)]
        };
      }
      return null;
    }

    if (Array.isArray(raw.sections) || Array.isArray(raw.categories)) {
      const t = cleanTrack({ ...raw, name: raw.name || raw.title || baseName }, state.tracks.length);
      return t ? { kind: 'track', tracks: [t] } : null;
    }

    if (Array.isArray(raw.items) || Array.isArray(raw.topics) || Array.isArray(raw.problems)) {
      const sec = cleanSection(raw);
      if (!sec) return null;
      return {
        kind: 'track',
        tracks: [cleanTrack({ name: baseName, sections: [sec] }, state.tracks.length)]
      };
    }

    return null;
  }

  function materializeTracks(tracks, { resetProgress = false, startIdx = 0 } = {}) {
    return tracks.map((t, i) => ({
      ...t,
      id: uid(),
      color: t.color || COLORS[(startIdx + i) % COLORS.length],
      sections: t.sections.map((s, si) => ({
        ...s,
        id: uid(),
        collapsed: resetProgress ? si > 0 : !!s.collapsed,
        items: s.items.map((it) => ({
          ...it,
          id: uid(),
          done: resetProgress ? false : !!it.done
        }))
      }))
    }));
  }

  /* Clean shareable JSON — NO progress (no done state, no collapsed state, no personal IDs) */
  function serializeTrackForShare(t) {
    const out = {
      name: t.name,
      sub: t.sub || '',
      color: t.color
    };
    if (typeof t.showNum === 'boolean') out.showNum = t.showNum;
    out.sections = t.sections.map((s) => ({
      title: s.title,
      items: s.items.map((i) => ({
        text: i.text,
        tag: i.tag || '',
        num: i.num || '',
        links: (i.links || []).map((l) => ({ t: l.t, u: l.u }))
      }))
    }));
    return out;
  }

  async function load() {
    if (window.desktopAPI) {
      try {
        const r = await window.desktopAPI.loadData();
        const s = clean(r);
        if (s) {
          ok = true;
          return s;
        }
      } catch {
        ok = false;
      }
    }
    try {
      const r = localStorage.getItem(KEY) || localStorage.getItem(LEGACY_KEY);
      if (r) {
        const s = clean(JSON.parse(r));
        if (s) return s;
      }
    } catch {
      ok = false;
    }
    return { tracks: [] };
  }

  function save() {
    if (window.desktopAPI) {
      window.desktopAPI
        .saveData(state)
        .then((res) => {
          ok = res !== false;
        })
        .catch(() => {
          ok = false;
        });
    }
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      if (!window.desktopAPI) ok = false;
    }
  }

  const cnt = (t) => {
    let d = 0;
    let n = 0;
    t.sections.forEach((s) =>
      s.items.forEach((i) => {
        n++;
        if (i.done) d++;
      })
    );
    return { d, n };
  };
  const pc = (d, n) => (n ? Math.round((d / n) * 100) : 0);
  const tagCls = (t) => 'tag t-' + t.toLowerCase().replace(/[^a-z]/g, '');

  function openUrl(url) {
    if (window.desktopAPI) {
      window.desktopAPI.openExternal(url);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  /* UI helpers */
  let tt;
  function toast(m) {
    toastEl.textContent = m;
    toastEl.classList.add('show');
    clearTimeout(tt);
    tt = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  function ask({ title, text, fields = [], ok: okTxt = 'Save', danger }) {
    return new Promise((res) => {
      const dlg = h('dialog');
      const f = h(
        'form',
        null,
        h('h2', null, title),
        text && h('p', null, text),
        fields.map((x) =>
          h(
            'label',
            { class: 'fld' },
            x.label,
            x.area
              ? h('textarea', {
                  class: 'field',
                  name: x.name,
                  rows: x.rows || 6,
                  value: x.value || '',
                  spellcheck: 'false',
                  placeholder: x.placeholder ?? 'Title | https://example.com'
                })
              : h('input', {
                  class: 'field',
                  name: x.name,
                  value: x.value || '',
                  required: x.req,
                  maxlength: x.max || 140,
                  autocomplete: 'off',
                  placeholder: x.placeholder || ''
                })
          )
        ),
        h(
          'div',
          { class: 'act' },
          h('button', { class: 'btn', type: 'button', onclick: () => dlg.close('no') }, 'Cancel'),
          h('button', { class: 'btn ' + (danger ? 'delf' : 'pri'), type: 'submit' }, okTxt)
        )
      );
      f.onsubmit = (e) => {
        e.preventDefault();
        dlg.close('ok');
      };
      dlg.onclose = () => {
        const o = {};
        if (dlg.returnValue === 'ok') {
          fields.forEach((x) => (o[x.name] = f.elements[x.name].value.trim()));
        }
        dlg.remove();
        res(dlg.returnValue === 'ok' ? o : null);
      };
      dlg.append(f);
      document.body.append(dlg);
      dlg.showModal();
      (f.querySelector('input,textarea') || f.querySelector('.act .btn:last-child')).focus();
    });
  }

  function askChoice({ title, text, choices = [] }) {
    return new Promise((res) => {
      const dlg = h('dialog');
      let chosen = null;
      const box = h(
        'div',
        null,
        h('h2', null, title),
        text && h('p', null, text),
        h(
          'div',
          { class: 'act' },
          choices.map((c) =>
            h(
              'button',
              {
                class: 'btn ' + (c.cls || ''),
                type: 'button',
                onclick: () => {
                  chosen = c.value;
                  dlg.close();
                }
              },
              c.label
            )
          )
        )
      );
      dlg.onclose = () => {
        dlg.remove();
        res(chosen);
      };
      dlg.append(box);
      document.body.append(dlg);
      dlg.showModal();
    });
  }

  function downloadJson(obj, filename) {
    const a = h('a', {
      href: URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' })),
      download: filename
    });
    document.body.append(a);
    a.click();
    a.remove();
  }

  function slugify(name) {
    return String(name || 'track')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'track';
  }

  /* Share Track Modal (topics, categories & resource links only — no progress) */
  function openShareDialog(t) {
    const payload = serializeTrackForShare(t);
    const jsonText = JSON.stringify(payload, null, 2);
    const topicCount = payload.sections.reduce((acc, s) => acc + s.items.length, 0);
    const linkCount = payload.sections.reduce((acc, s) => acc + s.items.reduce((a, i) => a + i.links.length, 0), 0);

    const dlg = h('dialog');
    const pre = h('pre', { class: 'share-pre' }, jsonText);

    const box = h(
      'div',
      null,
      h('h2', null, 'Share "' + t.name + '"'),
      h(
        'p',
        null,
        `${payload.sections.length} categories, ${topicCount} topics, ${linkCount} resource links. Your personal progress is NOT included.`
      ),
      pre,
      h(
        'div',
        { class: 'act' },
        h('button', { class: 'btn', type: 'button', onclick: () => dlg.close() }, 'Close'),
        h(
          'button',
          {
            class: 'btn',
            type: 'button',
            onclick: async () => {
              try {
                await navigator.clipboard.writeText(jsonText);
                toast('Track JSON copied — ready to paste & send');
              } catch {
                toast('Could not access clipboard');
              }
            }
          },
          'Copy JSON'
        ),
        h(
          'button',
          {
            class: 'btn pri',
            type: 'button',
            onclick: () => {
              downloadJson(payload, `${slugify(t.name)}.json`);
              toast('Shared track JSON downloaded');
            }
          },
          'Download .json'
        )
      )
    );

    dlg.onclose = () => dlg.remove();
    dlg.append(box);
    document.body.append(dlg);
    dlg.showModal();
  }

  /* Add Track from JSON (File or Paste) */
  async function handleImportedRaw(parsedRaw, sourceName = 'Imported Track', { isBackupFlow = false } = {}) {
    const parsed = parseTrackInput(parsedRaw, sourceName);
    if (!parsed || !parsed.tracks.length) {
      toast('That JSON is not a valid track or backup');
      return false;
    }

    if (isBackupFlow && state.tracks.length > 0) {
      const okReplace = await ask({
        title: 'Import backup',
        text: 'This replaces all tracks and progress currently saved.',
        ok: 'Replace',
        danger: true
      });
      if (!okReplace) return false;
      state = { tracks: materializeTracks(parsed.tracks, { resetProgress: false, startIdx: 0 }) };
      save();
      location.hash = '#/';
      home();
      toast('Backup restored');
      return true;
    }

    if (parsed.kind === 'backup' && state.tracks.length > 0) {
      const mode = await askChoice({
        title: 'Upload JSON',
        text: `Found ${parsed.tracks.length} tracks in this backup. Add them as new tracks or replace everything?`,
        choices: [
          { label: 'Cancel', value: null },
          { label: 'Replace all', value: 'replace', cls: 'delf' },
          { label: 'Add tracks', value: 'add', cls: 'pri' }
        ]
      });
      if (!mode) return false;
      if (mode === 'replace') {
        state = { tracks: materializeTracks(parsed.tracks, { resetProgress: false, startIdx: 0 }) };
        save();
        route();
        toast('Backup restored');
        return true;
      }
    }

    const added = materializeTracks(parsed.tracks, {
      resetProgress: parsed.kind !== 'backup',
      startIdx: state.tracks.length
    });
    state.tracks.push(...added);
    save();
    if (added.length === 1) {
      ui.edit = false;
      location.hash = '#/t/' + added[0].id;
    } else {
      route();
    }
    toast(`Added ${added.length} track${added.length > 1 ? 's' : ''}`);
    return true;
  }

  const impTrack = h('input', {
    type: 'file',
    accept: '.json,application/json',
    style: 'display:none',
    onchange: async (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      let raw = null;
      try {
        raw = JSON.parse(await f.text());
      } catch {}
      await handleImportedRaw(raw, f.name, { isBackupFlow: false });
    }
  });
  document.body.append(impTrack);

  const impBackup = h('input', {
    type: 'file',
    accept: '.json,application/json',
    style: 'display:none',
    onchange: async (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      let raw = null;
      try {
        raw = JSON.parse(await f.text());
      } catch {}
      await handleImportedRaw(raw, f.name, { isBackupFlow: true });
    }
  });
  document.body.append(impBackup);

  async function openAddJsonDialog() {
    const dlg = h('dialog');
    const ta = h('textarea', {
      class: 'field',
      rows: 7,
      spellcheck: 'false',
      placeholder: 'Paste shared track JSON here...'
    });
    const box = h(
      'div',
      null,
      h('h2', null, 'Add track from JSON'),
      h('p', null, 'Upload a .json file shared with you, or paste copied track JSON below.'),
      h('label', { class: 'fld' }, 'Paste track JSON', ta),
      h(
        'div',
        { class: 'act' },
        h('button', { class: 'btn', type: 'button', onclick: () => dlg.close() }, 'Cancel'),
        h(
          'button',
          {
            class: 'btn',
            type: 'button',
            onclick: () => {
              dlg.close();
              impTrack.click();
            }
          },
          'Choose .json file'
        ),
        h(
          'button',
          {
            class: 'btn pri',
            type: 'button',
            onclick: async () => {
              const txt = ta.value.trim();
              if (!txt) return ta.focus();
              let raw = null;
              try {
                raw = JSON.parse(txt);
              } catch {}
              if (!raw) return toast('Invalid JSON text');
              dlg.close();
              await handleImportedRaw(raw, 'Shared Track', { isBackupFlow: false });
            }
          },
          'Add pasted JSON'
        )
      )
    );
    dlg.onclose = () => dlg.remove();
    dlg.append(box);
    document.body.append(dlg);
    dlg.showModal();
  }

  function downloadSampleJson() {
    const sample = {
      name: 'My Study Track',
      sub: 'Topics, categories and resource links',
      color: '#7aa2f7',
      sections: [
        {
          title: 'Category 1: Fundamentals',
          items: [
            {
              text: 'First Topic',
              tag: 'Core',
              num: '',
              links: [{ t: 'Guide', u: 'https://example.com/guide' }]
            },
            {
              text: 'Two Sum',
              tag: 'Easy',
              num: '1',
              links: [{ t: 'Problem', u: 'https://leetcode.com/problems/two-sum/' }]
            }
          ]
        }
      ]
    };
    downloadJson(sample, 'sample-track.json');
    toast('Sample track JSON downloaded');
  }

  /* Updates & App Info dialog */
  async function openUpdatesDialog() {
    const info = window.desktopAPI
      ? await window.desktopAPI.getAppInfo()
      : { name: 'GrindLog', version: '1.0.0', dataPath: 'Local Browser Storage', defaultUpdateSource: 'Arekes101/grindlog' };
    const settings = window.desktopAPI
      ? await window.desktopAPI.loadSettings()
      : { updateSource: info.defaultUpdateSource || 'Arekes101/grindlog' };

    const dlg = h('dialog');
    const srcInp = h('input', {
      class: 'field',
      value: settings.updateSource || info.defaultUpdateSource || 'Arekes101/grindlog',
      placeholder: 'Arekes101/grindlog',
      autocomplete: 'off'
    });
    const statusEl = h(
      'div',
      { class: 'upd-status' },
      'Installing a newer GrindLog Setup .exe updates the app while keeping all your tracks and progress safe.'
    );
    const dlBtn = h('button', { class: 'btn pri', type: 'button', style: 'display:none' }, 'Download update');

    const checkBtn = h(
      'button',
      {
        class: 'btn pri',
        type: 'button',
        onclick: async () => {
          const val = srcInp.value.trim();
          if (window.desktopAPI) {
            await window.desktopAPI.saveSettings({ ...settings, updateSource: val });
          }
          if (!window.desktopAPI) {
            statusEl.className = 'upd-status err';
            statusEl.textContent = 'Update checking works in the desktop app.';
            return;
          }
          if (!val) {
            statusEl.className = 'upd-status err';
            statusEl.textContent = 'Enter a GitHub repository (owner/repo) or a version JSON URL.';
            return;
          }
          checkBtn.disabled = true;
          checkBtn.textContent = 'Checking...';
          dlBtn.style.display = 'none';
          const res = await window.desktopAPI.checkUpdate(val);
          checkBtn.disabled = false;
          checkBtn.textContent = 'Check for updates';

          if (!res.ok) {
            statusEl.className = 'upd-status err';
            statusEl.textContent = res.error || 'Update check failed.';
            return;
          }
          if (res.hasUpdate) {
            statusEl.className = 'upd-status ok';
            statusEl.textContent = `Update available: v${res.latestVersion} (current: v${res.currentVersion})${res.notes ? '\n' + res.notes : ''}`;
            if (res.downloadUrl) {
              dlBtn.style.display = 'inline-flex';
              dlBtn.onclick = () => openUrl(res.downloadUrl);
            }
          } else {
            statusEl.className = 'upd-status ok';
            statusEl.textContent = res.notes
              ? `Current version: v${res.currentVersion}. ${res.notes}`
              : `You are on the latest version (v${res.currentVersion}).`;
          }
        }
      },
      'Check for updates'
    );

    const box = h(
      'div',
      null,
      h(
        'div',
        { class: 'upd-head' },
        h('img', { src: 'assets/logo.png', alt: 'GrindLog' }),
        h('div', null, h('h2', { style: 'margin:0' }, `${info.name} v${info.version}`), h('div', { class: 'mu', style: 'font-size:13px' }, 'Desktop Progress Tracker'))
      ),
      h('div', { class: 'fld' }, 'Data file location', h('div', { class: 'path-box' }, info.dataPath)),
      h('label', { class: 'fld' }, 'Update source (GitHub owner/repo or version.json URL)', srcInp),
      statusEl,
      h('div', { class: 'act' }, h('button', { class: 'btn', type: 'button', onclick: () => dlg.close() }, 'Close'), dlBtn, checkBtn)
    );

    dlg.onclose = () => dlg.remove();
    dlg.append(box);
    document.body.append(dlg);
    dlg.showModal();
  }

  /* Home */
  function home() {
    ui.id = null;
    document.title = 'GrindLog';
    let D = 0;
    let N = 0;
    state.tracks.forEach((t) => {
      const c = cnt(t);
      D += c.d;
      N += c.n;
    });

    const bar = h('div', { class: 'bar' }, h('i'));
    bar.firstChild.style.setProperty('background', 'var(--tx)');

    app.replaceChildren(
      ...[
        !ok && h('div', { class: 'note' }, 'GrindLog is not saving data right now. Use Export backup below to keep your progress.'),
        h('div', { class: 'top' }, h('h1', null, 'Your progress'), h('p', { class: 'mu' }, `${D} of ${N} topics done`), bar),
        state.tracks.length === 0 &&
          h(
            'div',
            { class: 'empty-home' },
            h('h2', null, 'No tracks yet'),
            h('p', null, 'Create a new track manually or add a shared JSON track (topics, categories, and resource links) to start tracking.'),
            h(
              'div',
              { class: 'empty-home-actions' },
              h('button', { class: 'btn pri', onclick: newTrack }, '+ New track'),
              h('button', { class: 'btn', onclick: openAddJsonDialog }, 'Add track (JSON)'),
              h('button', { class: 'btn', onclick: downloadSampleJson }, 'Sample JSON')
            )
          ),
        h(
          'div',
          { class: 'grid' },
          state.tracks.map((t) => {
            const { d, n } = cnt(t);
            const p = pc(d, n);
            return h(
              'div',
              { class: 'card-wrap' },
              h(
                'a',
                { class: 'card', href: '#/t/' + t.id },
                h('div', null, h('h2', null, t.name), t.sub && h('p', null, t.sub), h('div', { class: 'n' }, h('b', null, d), ` / ${n} done`)),
                ring(p, t.color)
              ),
              h(
                'div',
                { class: 'card-actions' },
                h(
                  'button',
                  {
                    class: 'ib',
                    title: 'Share track JSON (no progress)',
                    'aria-label': 'Share track',
                    onclick: (e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      openShareDialog(t);
                    }
                  },
                  ic('share', 15)
                ),
                h(
                  'button',
                  {
                    class: 'ib del',
                    title: 'Delete track',
                    'aria-label': 'Delete track',
                    onclick: async (e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (
                        await ask({
                          title: 'Delete track',
                          text: `"${t.name}" and all its progress will be removed.`,
                          ok: 'Delete',
                          danger: true
                        })
                      ) {
                        state.tracks.splice(state.tracks.indexOf(t), 1);
                        save();
                        home();
                        toast('Track deleted');
                      }
                    }
                  },
                  ic('trash', 15)
                )
              )
            );
          }),
          h('button', { class: 'card add', onclick: newTrack }, '+ New track')
        ),
        h(
          'div',
          { class: 'foot' },
          h('button', { onclick: openAddJsonDialog }, 'Add track (JSON)'),
          h('button', { onclick: exportData }, 'Export backup'),
          h('button', { onclick: () => impBackup.click() }, 'Import backup'),
          h('button', { onclick: downloadSampleJson }, 'Sample JSON'),
          h('button', { onclick: openUpdatesDialog }, 'Updates'),
          state.tracks.length > 0 && h('button', { onclick: clearAll }, 'Clear all')
        )
      ].filter(Boolean)
    );

    requestAnimationFrame(() => (bar.firstChild.style.width = pc(D, N) + '%'));
  }

  async function newTrack() {
    const r = await ask({
      title: 'New track',
      ok: 'Create',
      fields: [
        { name: 'name', label: 'Name', req: true },
        { name: 'sub', label: 'Short description (optional)' }
      ]
    });
    if (!r) return;
    const t = {
      id: uid(),
      name: r.name,
      sub: r.sub,
      color: COLORS[state.tracks.length % COLORS.length],
      sections: []
    };
    state.tracks.push(t);
    save();
    ui.edit = true;
    location.hash = '#/t/' + t.id;
  }

  function exportData() {
    downloadJson(state, `grindlog-backup-${new Date().toISOString().slice(0, 10)}.json`);
    toast('Backup downloaded');
  }

  async function clearAll() {
    if (
      await ask({
        title: 'Clear all tracks',
        text: 'All tracks, topics, links, and progress will be erased.',
        ok: 'Clear all',
        danger: true
      })
    ) {
      state = { tracks: [] };
      save();
      home();
      toast('All tracks cleared');
    }
  }

  /* Track */
  function track(t) {
    if (ui.id !== t.id) ui = { id: t.id, edit: false, filter: 'all', q: '' };
    document.title = t.name + ' · GrindLog';
    const root = h('div', { class: 'track-root', style: `--c:${t.color};--brand:${t.color}` });
    const edit = ui.edit;
    const hasNum = typeof t.showNum === 'boolean' ? t.showNum : t.sections.some((s) => s.items.some((i) => i.num));

    const lkBtn = (i) =>
      h(
        'button',
        {
          class: 'ib lkb' + (i.links && i.links.length ? ' has' : ''),
          'aria-label': 'Resource links',
          title: 'Resource links',
          onclick: async () => {
            const r = await ask({
              title: 'Resources',
              text: i.text,
              ok: 'Save',
              fields: [
                {
                  name: 'l',
                  label: 'One per line: Title | link (title is optional)',
                  area: true,
                  value: (i.links || []).map((x) => x.t + ' | ' + x.u).join('\n')
                }
              ]
            });
            if (!r) return;
            i.links = parseLinks(r.l);
            save();
            drawList();
          }
        },
        ic('link', 16)
      );

    const mv = (a, x, d) => {
      const k = a.indexOf(x);
      const j = k + d;
      if (j < 0 || j >= a.length) return;
      [a[k], a[j]] = [a[j], a[k]];
      save();
      drawList();
    };

    const pctEl = h('div', { class: 'pct' });
    const metaEl = h('div', { class: 'mu' });
    const fill = h('i');
    const stats = h('div', { class: 'hs' });
    const list = h('div');
    const hero = h('section', { class: 'hero' }, h('div', { class: 'hl' }, pctEl, metaEl), h('div', { class: 'bar' }, fill), stats);

    function top() {
      const { d, n } = cnt(t);
      const p = pc(d, n);
      const full = t.sections.filter((s) => s.items.length && s.items.every((i) => i.done)).length;
      const tg = {};
      t.sections.forEach((s) =>
        s.items.forEach((i) => {
          if (i.tag) {
            (tg[i.tag] = tg[i.tag] || { d: 0, n: 0 }).n++;
            if (i.done) tg[i.tag].d++;
          }
        })
      );
      pctEl.replaceChildren(String(p), h('small', null, '%'));
      metaEl.replaceChildren(h('b', { style: 'color:var(--tx)' }, d), ` of ${n} done`);
      fill.style.width = p + '%';

      const orderedTags = [...TAGS.filter((x) => x && tg[x]), ...Object.keys(tg).filter((x) => !TAGS.includes(x))];
      stats.replaceChildren(
        h('span', null, h('b', null, n - d), ' remaining'),
        h('span', null, h('b', null, full + '/' + t.sections.length), ' sections finished'),
        ...orderedTags.map((x) => h('span', null, x + ' ', h('b', null, tg[x].d + '/' + tg[x].n)))
      );
    }

    const match = (i) =>
      (ui.filter === 'all' || (ui.filter === 'done') === i.done) &&
      (!ui.q || (i.text + ' ' + i.num + ' ' + i.tag).toLowerCase().includes(ui.q));
    const filtering = () => ui.q || ui.filter !== 'all';

    function secProg(el, s) {
      const d = s.items.filter((i) => i.done).length;
      const n = s.items.length;
      el.querySelector('.sc').textContent = d + '/' + n;
      el.querySelector('.bar i').style.width = pc(d, n) + '%';
      el.classList.toggle('full', n > 0 && d === n);
    }

    function drawList() {
      const els = t.sections.map((s, si) => secEl(s, si)).filter(Boolean);
      list.replaceChildren(
        ...(els.length
          ? els
          : [
              h(
                'div',
                { class: 'empty' },
                edit
                  ? 'No categories yet. Add one below.'
                  : filtering()
                  ? 'Nothing matches.'
                  : 'This track is empty. Press Edit to add categories and topics.'
              )
            ])
      );
      syncAll();
    }

    const tagSel = (v, fn) => {
      const opts = TAGS.includes(v) ? TAGS : [...TAGS, v];
      return h(
        'select',
        { class: 'field', 'aria-label': 'Tag', value: v, onchange: (e) => fn(e.target.value) },
        opts.map((x) => h('option', { value: x }, x || 'No tag'))
      );
    };

    function secEl(s, si) {
      const items = s.items.filter(match);
      if (!edit && filtering() && !items.length) return null;
      const el = h('section', { class: 'sec' + (!s.collapsed || ui.q ? ' open' : '') });
      const tog = () => {
        s.collapsed = !s.collapsed;
        save();
        el.classList.toggle('open', !s.collapsed || !!ui.q);
        syncAll();
      };
      const head = h(
        'div',
        {
          class: 'sh',
          tabindex: 0,
          role: 'button',
          onclick: tog,
          onkeydown: (e) => {
            if (e.target === head && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              tog();
            }
          }
        },
        h('span', { class: 'ix' }, si + 1),
        edit
          ? h('input', {
              class: 'field',
              'aria-label': 'Category name',
              value: s.title,
              onclick: (e) => e.stopPropagation(),
              onchange: (e) => {
                s.title = e.target.value.trim() || s.title;
                e.target.value = s.title;
                save();
              }
            })
          : h('div', { class: 'st' }, h('b', null, s.title), h('div', { class: 'bar' }, h('i'))),
        !edit && h('span', { class: 'sc' }),
        edit &&
          h(
            'button',
            {
              class: 'ib',
              'aria-label': 'Move category up',
              onclick: (e) => {
                e.stopPropagation();
                mv(t.sections, s, -1);
              }
            },
            ic('up')
          ),
        edit &&
          h(
            'button',
            {
              class: 'ib',
              'aria-label': 'Move category down',
              onclick: (e) => {
                e.stopPropagation();
                mv(t.sections, s, 1);
              }
            },
            ic('chev')
          ),
        edit &&
          h(
            'button',
            {
              class: 'ib del',
              'aria-label': 'Delete category',
              onclick: async (e) => {
                e.stopPropagation();
                if (
                  await ask({
                    title: 'Delete category',
                    text: `"${s.title}" and its ${s.items.length} topics will be removed.`,
                    ok: 'Delete',
                    danger: true
                  })
                ) {
                  t.sections.splice(t.sections.indexOf(s), 1);
                  save();
                  drawList();
                  top();
                }
              }
            },
            ic('x')
          ),
        h('span', { class: 'chev' }, ic('chev'))
      );

      const ul = h(
        'ul',
        { class: 'its' },
        items.map((i) =>
          edit
            ? h(
                'li',
                { class: 'item ed' },
                hasNum &&
                  h('input', {
                    class: 'field num',
                    'aria-label': 'Number',
                    value: i.num,
                    maxlength: 10,
                    onchange: (e) => {
                      i.num = e.target.value.trim();
                      save();
                    }
                  }),
                h('input', {
                  class: 'field txt',
                  'aria-label': 'Topic',
                  value: i.text,
                  onchange: (e) => {
                    const v = e.target.value.trim();
                    if (v) {
                      i.text = v;
                      save();
                    } else e.target.value = i.text;
                  }
                }),
                tagSel(i.tag, (v) => {
                  i.tag = v;
                  save();
                  top();
                }),
                lkBtn(i),
                h('button', { class: 'ib', 'aria-label': 'Move up', onclick: () => mv(s.items, i, -1) }, ic('up')),
                h('button', { class: 'ib', 'aria-label': 'Move down', onclick: () => mv(s.items, i, 1) }, ic('chev')),
                h(
                  'button',
                  {
                    class: 'ib del',
                    'aria-label': 'Remove topic',
                    onclick: () => {
                      s.items.splice(s.items.indexOf(i), 1);
                      save();
                      drawList();
                      top();
                    }
                  },
                  ic('x')
                )
              )
            : h(
                'li',
                { class: 'item' + (i.done ? ' done' : '') },
                h(
                  'div',
                  { class: 'line' },
                  h(
                    'label',
                    { class: 'row chk' },
                    h('input', {
                      type: 'checkbox',
                      checked: i.done,
                      onchange: (e) => {
                        i.done = e.target.checked;
                        save();
                        e.target.closest('.item').classList.toggle('done', i.done);
                        secProg(el, s);
                        top();
                        if (ui.filter !== 'all') setTimeout(drawList, 450);
                      }
                    }),
                    h('span', { class: 'box' }, ic('check', 14, 3)),
                    h(
                      'span',
                      { class: 'tx' },
                      i.num &&
                        h(
                          'a',
                          {
                            href: 'https://leetcode.com/problemset/?search=' + encodeURIComponent(i.num),
                            title: 'Search #' + i.num + ' online',
                            onclick: (e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              openUrl('https://leetcode.com/problemset/?search=' + encodeURIComponent(i.num));
                            }
                          },
                          '#' + i.num
                        ),
                      i.text
                    ),
                    i.tag && h('span', { class: tagCls(i.tag) }, i.tag)
                  ),
                  lkBtn(i)
                ),
                i.links && i.links.length
                  ? h(
                      'div',
                      { class: 'lks' },
                      i.links.map((x) =>
                        h(
                          'a',
                          {
                            href: x.u,
                            title: x.u,
                            onclick: (e) => {
                              e.preventDefault();
                              openUrl(x.u);
                            }
                          },
                          x.t
                        )
                      )
                    )
                  : null
              )
        )
      );

      if (edit) {
        const numI = hasNum && h('input', { class: 'field num', placeholder: '#', 'aria-label': 'Number', maxlength: 10 });
        const inp = h('input', { class: 'field txt', placeholder: 'Add a topic', 'aria-label': 'New topic', maxlength: 300 });
        const sel = tagSel(s.items.length ? s.items[s.items.length - 1].tag : '', () => {});
        const go = () => {
          const v = inp.value.trim();
          if (!v) return inp.focus();
          s.items.push({
            id: uid(),
            text: v,
            tag: sel.value,
            num: numI ? numI.value.trim() : '',
            done: false,
            links: []
          });
          s.collapsed = false;
          save();
          drawList();
          top();
          const n = [...list.querySelectorAll('.sec')][si];
          n && n.querySelector('.add .txt').focus();
        };
        inp.onkeydown = (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            go();
          }
        };
        ul.append(h('li', { class: 'add' }, numI, inp, sel, h('button', { class: 'btn', onclick: go }, 'Add')));
      }

      el.append(head, ul);
      return el;
    }

    function syncAll() {
      const secs = t.sections.filter((s) => edit || !filtering() || s.items.some(match));
      [...list.querySelectorAll('.sec')].forEach((el, k) => {
        if (!edit && secs[k]) secProg(el, secs[k]);
      });
      exp.textContent = t.sections.some((s) => s.collapsed) ? 'Expand all' : 'Collapse all';
    }

    const exp = h('button', {
      class: 'btn',
      onclick: () => {
        const open = t.sections.some((s) => s.collapsed);
        t.sections.forEach((s) => (s.collapsed = !open));
        save();
        drawList();
      }
    });

    const search = h('input', {
      class: 'field',
      type: 'search',
      placeholder: 'Search topics',
      'aria-label': 'Search topics',
      value: ui.q,
      oninput: (e) => {
        ui.q = e.target.value.trim().toLowerCase();
        drawList();
      }
    });

    const seg = h(
      'div',
      { class: 'seg' },
      [
        ['all', 'All'],
        ['pending', 'Pending'],
        ['done', 'Done']
      ].map(([k, l]) =>
        h(
          'button',
          {
            class: ui.filter === k ? 'on' : '',
            onclick: (e) => {
              ui.filter = k;
              seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === e.target));
              drawList();
            }
          },
          l
        )
      )
    );

    root.append(
      h('a', { class: 'back', href: '#/' }, ic('back'), 'All tracks'),
      h(
        'div',
        { class: 'trow' },
        edit
          ? h(
              'div',
              { class: 'tedit' },
              h('input', {
                class: 'field',
                style: 'font-size:20px;font-weight:600',
                'aria-label': 'Track name',
                value: t.name,
                onchange: (e) => {
                  t.name = e.target.value.trim() || t.name;
                  e.target.value = t.name;
                  save();
                }
              }),
              h('input', {
                class: 'field',
                placeholder: 'Description',
                'aria-label': 'Description',
                value: t.sub,
                onchange: (e) => {
                  t.sub = e.target.value.trim();
                  save();
                }
              }),
              h(
                'div',
                { class: 'color-row' },
                COLORS.map((col) =>
                  h('button', {
                    type: 'button',
                    class: 'swatch' + (t.color.toLowerCase() === col ? ' on' : ''),
                    style: `background:${col}`,
                    'aria-label': 'Track color ' + col,
                    onclick: () => {
                      t.color = col;
                      save();
                      track(t);
                    }
                  })
                ),
                h(
                  'label',
                  { class: 'chk-inline' },
                  h('input', {
                    type: 'checkbox',
                    checked: hasNum,
                    onchange: (e) => {
                      t.showNum = e.target.checked;
                      save();
                      track(t);
                    }
                  }),
                  'Show # numbers'
                )
              )
            )
          : h('div', null, h('h1', null, t.name), t.sub && h('p', { class: 'mu' }, t.sub)),
        h(
          'div',
          { class: 'trow-actions' },
          !edit &&
            h(
              'button',
              {
                class: 'btn',
                title: 'Copy or download track JSON without progress',
                onclick: () => openShareDialog(t)
              },
              ic('share', 16),
              'Share'
            ),
          h(
            'button',
            {
              class: 'btn' + (edit ? ' pri' : ''),
              onclick: () => {
                ui.edit = !edit;
                track(t);
              }
            },
            edit ? 'Done' : 'Edit'
          )
        )
      ),
      ...(edit
        ? [h('p', { class: 'mu', style: 'font-size:13px;margin-top:12px' }, 'Everything is editable: rename, reorder, delete or add categories, topics & links.')]
        : []),
      hero,
      h('div', { class: 'tb' }, h('div', { class: 'sr' }, ic('search', 18), search), seg, exp),
      list
    );

    if (edit) {
      root.append(
        h(
          'div',
          { class: 'ed-foot' },
          h(
            'button',
            {
              class: 'btn pri',
              onclick: async () => {
                const r = await ask({
                  title: 'New category',
                  ok: 'Add',
                  fields: [{ name: 'title', label: 'Category name', req: true }]
                });
                if (!r) return;
                t.sections.push({ id: uid(), title: r.title, collapsed: false, items: [] });
                save();
                drawList();
                top();
                const l = [...list.querySelectorAll('.sec')].pop();
                l && (l.querySelector('.add .txt').focus(), l.scrollIntoView({ block: 'center' }));
              }
            },
            '+ Add category'
          ),
          h(
            'button',
            {
              class: 'btn del',
              onclick: async () => {
                if (
                  await ask({
                    title: 'Delete track',
                    text: `"${t.name}" and all its progress will be removed.`,
                    ok: 'Delete',
                    danger: true
                  })
                ) {
                  state.tracks.splice(state.tracks.indexOf(t), 1);
                  save();
                  ui.edit = false;
                  location.hash = '#/';
                  toast('Track deleted');
                }
              }
            },
            'Delete track'
          )
        )
      );
    }

    app.replaceChildren(
      ...[!ok && h('div', { class: 'note' }, 'GrindLog is not saving data right now. Use Export backup on the home page to keep your progress.'), root].filter(Boolean)
    );
    top();
    drawList();
  }

  function parseLinks(txt) {
    return txt
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        let t = '';
        let u = l;
        const k = l.lastIndexOf('|');
        if (k > -1) {
          t = l.slice(0, k).trim();
          u = l.slice(k + 1).trim();
        }
        if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u;
        try {
          const o = new URL(u);
          if (!/^https?:$/.test(o.protocol)) return null;
          return { t: t || o.hostname.replace(/^www\./, ''), u: o.href };
        } catch {
          return null;
        }
      })
      .filter(Boolean)
      .slice(0, 20);
  }

  function route() {
    const m = location.hash.match(/^#\/t\/([\w-]+)/);
    const t = m && state.tracks.find((x) => x.id === m[1]);
    t ? track(t) : home();
    document.getElementById('trackerPane')?.scrollTo(0, 0);
  }

  function setupFullscreen() {
    if (window.desktopAPI) {
      const renderFsIcon = (fs) => {
        fsB.replaceChildren(ic(fs ? 'fsx' : 'fs', 20));
      };
      window.desktopAPI.isFullscreen().then(renderFsIcon);
      window.desktopAPI.onFullscreenChange(renderFsIcon);
      fsB.onclick = () => window.desktopAPI.toggleFullscreen();
      addEventListener('keydown', (e) => {
        if (e.key === 'f' && !e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) {
          window.desktopAPI.toggleFullscreen();
        }
      });
      return;
    }

    const FS = () => document.fullscreenElement || document.webkitFullscreenElement;
    const toggleFS = () => {
      try {
        const d = document.documentElement;
        Promise.resolve(
          FS()
            ? (document.exitFullscreen || document.webkitExitFullscreen).call(document)
            : (d.requestFullscreen || d.webkitRequestFullscreen).call(d)
        ).catch(() => {});
      } catch {}
    };
    const fsIcon = () => fsB.replaceChildren(ic(FS() ? 'fsx' : 'fs', 20));
    if (document.fullscreenEnabled || document.webkitFullscreenEnabled) {
      fsIcon();
      fsB.onclick = toggleFS;
      ['fullscreenchange', 'webkitfullscreenchange'].forEach((n) => document.addEventListener(n, fsIcon));
      addEventListener('keydown', (e) => {
        if (e.key === 'f' && !e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) {
          toggleFS();
        }
      });
    } else {
      fsB.style.display = 'none';
    }
  }

  async function init() {
    setupFullscreen();
    state = await load();
    addEventListener('hashchange', route);
    route();
  }

  init();
})();
