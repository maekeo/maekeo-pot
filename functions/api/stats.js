// 매커랩 통계 조회 (관리자 전용, Cloudflare Pages Functions + D1)
// - 요청 헤더 x-stats-pass 가 환경변수 STATS_PASSWORD 와 같아야 함
// - 바인딩: env.DB (D1), 환경변수: STATS_PASSWORD
import { ensure } from './track.js';

// 한글 자판(두벌식) 상태로 입력된 글자를 실제 누른 영문 키로 되돌림
const KEY = { 'ㄱ':'r','ㄲ':'r','ㄴ':'s','ㄷ':'e','ㄸ':'e','ㄹ':'f','ㅁ':'a','ㅂ':'q','ㅃ':'q','ㅅ':'t','ㅆ':'t','ㅇ':'d','ㅈ':'w','ㅉ':'w','ㅊ':'c','ㅋ':'z','ㅌ':'x','ㅍ':'v','ㅎ':'g',
  'ㅏ':'k','ㅐ':'o','ㅑ':'i','ㅒ':'o','ㅓ':'j','ㅔ':'p','ㅕ':'u','ㅖ':'p','ㅗ':'h','ㅘ':'hk','ㅙ':'ho','ㅚ':'hl','ㅛ':'y','ㅜ':'n','ㅝ':'nj','ㅞ':'np','ㅟ':'nl','ㅠ':'b','ㅡ':'m','ㅢ':'ml','ㅣ':'l',
  'ㄳ':'rt','ㄵ':'sw','ㄶ':'sg','ㄺ':'fr','ㄻ':'fa','ㄼ':'fq','ㄽ':'ft','ㄾ':'fx','ㄿ':'fv','ㅀ':'fg','ㅄ':'qt' };
const L = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const V = ['ㅏ','ㅐ','ㅑ','ㅒ','ㅓ','ㅔ','ㅕ','ㅖ','ㅗ','ㅘ','ㅙ','ㅚ','ㅛ','ㅜ','ㅝ','ㅞ','ㅟ','ㅠ','ㅡ','ㅢ','ㅣ'];
const T = ['','ㄱ','ㄲ','ㄳ','ㄴ','ㄵ','ㄶ','ㄷ','ㄹ','ㄺ','ㄻ','ㄼ','ㄽ','ㄾ','ㄿ','ㅀ','ㅁ','ㅂ','ㅄ','ㅅ','ㅆ','ㅇ','ㅈ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ'];
function toKeys(str) {
  let out = '';
  for (const ch of String(str).normalize('NFC')) {
    const c = ch.charCodeAt(0);
    if (c >= 0xAC00 && c <= 0xD7A3) {
      const n = c - 0xAC00;
      out += KEY[L[Math.floor(n / 588)]] + KEY[V[Math.floor((n % 588) / 28)]] + (T[n % 28] ? KEY[T[n % 28]] : '');
    } else out += KEY[ch] || ch;
  }
  return out.replace(/\s+/g, '').toLowerCase();
}

const H = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: H });

async function same(a, b) {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([a, b].map(v => crypto.subtle.digest('SHA-256', enc.encode(String(v)))));
  const p = new Uint8Array(x), q = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < p.length; i++) diff |= p[i] ^ q[i];
  return diff === 0;
}
function kstDay(offset) {
  return new Date(Date.now() + 9 * 3600 * 1000 - offset * 86400000).toISOString().slice(0, 10);
}
function randCode() {
  const b = new Uint8Array(4); crypto.getRandomValues(b);
  return Array.from(b, x => x.toString(16).padStart(2, '0')).join('').slice(0, 6);
}

export async function onRequest({ request, env }) {
  const pass = toKeys(env.STATS_PASSWORD || '');
  if (!pass) return json({ error: 'not_configured' }, 503);
  let given = request.headers.get('x-stats-pass') || '';
  try { given = decodeURIComponent(given); } catch (e) {}
  if (!(await same(toKeys(given), pass))) {
    await new Promise(r => setTimeout(r, 600));
    return json({ error: 'unauthorized' }, 401);
  }
  const db = env.DB;
  await ensure(db);

  if (request.method === 'POST') {
    let b = {};
    try { b = await request.json(); } catch (e) {}
    if (b.action === 'createLink') {
      const label = String(b.label || '').trim().slice(0, 40);
      const type = String(b.type || '기타').trim().slice(0, 12);
      if (!label) return json({ error: 'label' }, 400);
      const code = randCode();
      await db.prepare('INSERT INTO links (code, label, type, created) VALUES (?, ?, ?, ?)').bind(code, label, type, kstDay(0)).run();
      return json({ code });
    }
    if (b.action === 'deleteLink' && /^[a-z0-9]{3,12}$/.test(String(b.code || ''))) {
      await db.prepare('DELETE FROM links WHERE code = ?').bind(b.code).run();
      return json({});
    }
    // 이전 서버(Netlify) 통계 가져오기: rows = [[day,type,detail,device,mode,aid,ts], ...]
    if (b.action === 'import' && Array.isArray(b.rows)) {
      const rows = b.rows.filter(r => Array.isArray(r) && r.length === 7 && /^\d{4}-\d{2}-\d{2}$/.test(r[0])).slice(0, 5000);
      const st = db.prepare('INSERT OR IGNORE INTO ev (day, type, detail, device, mode, aid, ts) VALUES (?, ?, ?, ?, ?, ?, ?)');
      for (let i = 0; i < rows.length; i += 100) await db.batch(rows.slice(i, i + 100).map(r => st.bind(...r.slice(0, 6).map(String), Number(r[6]) || 0)));
      if (Array.isArray(b.links)) for (const l of b.links.slice(0, 200)) {
        if (l && /^[a-z0-9]{3,12}$/.test(String(l.code || ''))) await db.prepare('INSERT OR IGNORE INTO links (code, label, type, created) VALUES (?, ?, ?, ?)').bind(String(l.code), String(l.label || '').slice(0, 40), String(l.type || '기타').slice(0, 12), String(l.created || '')).run();
      }
      return json({ imported: rows.length });
    }
    return json({}, 400);
  }

  const url = new URL(request.url);
  const days = Math.min(Math.max(parseInt(url.searchParams.get('days'), 10) || 14, 1), 60);
  const dates = Array.from({ length: days }, (_, i) => kstDay(i)).reverse();
  const { results } = await db.prepare('SELECT day, type, detail, device, mode, aid FROM ev WHERE day >= ? AND day <= ?').bind(dates[0], dates[dates.length - 1]).all();
  const byDay = {};
  for (const r of results) (byDay[r.day] = byDay[r.day] || []).push(['', r.type, r.detail, r.device, r.mode, r.aid].join('/'));
  const lists = dates.map(day => byDay[day] || []);

  const all = { visitors: new Set(), appUsers: new Set(), device: {}, counts: {}, source: {}, brews: [], gsets: [] };
  const daily = dates.map((day, i) => {
    const v = new Set(), app = new Set();
    let visits = 0;
    for (const key of lists[i]) {
      const [, type, detail, device, mode, aid] = key.split('/');
      if (type === 'brew' || type === 'gset') { (type === 'brew' ? all.brews : all.gsets).push(detail); continue; }
      if (type === 'visit') {
        visits++; v.add(aid); all.visitors.add(aid);
        if (mode === 'app') { app.add(aid); all.appUsers.add(aid); }
        all.device[device] = all.device[device] || new Set();
        all.device[device].add(aid);
        all.source[detail] = all.source[detail] || new Set();
        all.source[detail].add(aid);
      } else {
        const k = type + ':' + detail;
        all.counts[k] = (all.counts[k] || 0) + 1;
      }
    }
    return { date: day, visitors: v.size, appVisitors: app.size, visits };
  });

  const device = {};
  for (const [k, s] of Object.entries(all.device)) device[k] = s.size;
  const source = {};
  for (const [k, s] of Object.entries(all.source)) source[k] = s.size;

  // 그라인더별 매커포트 설정 집계
  const median = arr => { const a = arr.slice().sort((x, y) => x - y); const n = a.length; return n ? (n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2) : null; };
  const gb = {};
  for (const d of all.brews) {
    const [g, setting, cups, sec, rate] = d.split('_');
    const k = g + '_' + cups;
    const o = gb[k] = gb[k] || { grinder: g, cups: +cups, n: 0, good: 0, settings: {}, goodSecs: [] };
    o.n++;
    if (rate === 'g') { o.good++; o.settings[setting] = (o.settings[setting] || 0) + 1; o.goodSecs.push(+sec); }
  }
  const grinders = Object.values(gb).map(o => ({
    grinder: o.grinder, cups: o.cups, n: o.n, good: o.good,
    topSettings: Object.entries(o.settings).sort((a, b) => b[1] - a[1]).slice(0, 3),
    goodMedianSec: median(o.goodSecs),
  })).sort((a, b) => b.n - a.n);
  const gs = {};
  for (const d of all.gsets) {
    const [g, setting, um] = d.split('_');
    const k = g + '_' + setting;
    (gs[k] = gs[k] || { grinder: g, setting, ums: [] }).ums.push(+um);
  }
  const grindMeasure = Object.values(gs).map(o => ({ grinder: o.grinder, setting: o.setting, n: o.ums.length, medianUm: Math.round(median(o.ums)) }))
    .sort((a, b) => a.grinder.localeCompare(b.grinder) || parseFloat(a.setting) - parseFloat(b.setting));

  const { results: linkRows } = await db.prepare('SELECT code, label, type, created FROM links ORDER BY created DESC').all();
  const links = linkRows;

  return json({
    days, from: dates[0], to: dates[dates.length - 1],
    visitors: all.visitors.size, appUsers: all.appUsers.size,
    device, source, links, grinders, grindMeasure, counts: all.counts, daily,
  });
}
