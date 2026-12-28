/* Track data: cleaning, importing and sharing. No page or Electron code, so Node can test it. */
(function (root) {
  const COLORS = ['#7aa2f7', '#6fd3b0', '#e6b46a', '#c79bea', '#ef8fa0', '#6cc8e0'];
  const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);


  /* Clean data from files, which may be old, shared or edited by hand */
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

  function parseTrackInput(raw, fallbackName = 'Imported Track', trackCount = 0) {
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
        const trackObj = cleanTrack({ name: baseName, sections: raw }, trackCount);
        return trackObj ? { kind: 'track', tracks: [trackObj] } : null;
      }
      const items = raw.map(cleanItem).filter(Boolean);
      if (items.length) {
        return {
          kind: 'track',
          tracks: [cleanTrack({ name: baseName, sections: [{ title: 'Topics', items }] }, trackCount)]
        };
      }
      return null;
    }

    if (Array.isArray(raw.sections) || Array.isArray(raw.categories)) {
      const t = cleanTrack({ ...raw, name: raw.name || raw.title || baseName }, trackCount);
      return t ? { kind: 'track', tracks: [t] } : null;
    }

    if (Array.isArray(raw.items) || Array.isArray(raw.topics) || Array.isArray(raw.problems)) {
      const sec = cleanSection(raw);
      if (!sec) return null;
      return {
        kind: 'track',
        tracks: [cleanTrack({ name: baseName, sections: [sec] }, trackCount)]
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

  function slugify(name) {
    return String(name || 'track')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'track';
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

  const api = { COLORS, uid, clean, parseTrackInput, materializeTracks, serializeTrackForShare, parseLinks, slugify, cnt, pc };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GrindLogTracks = api;
})(typeof window === 'object' ? window : globalThis);
