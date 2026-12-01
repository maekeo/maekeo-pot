// 매커랩 익명 사용 통계 수집 (Cloudflare Pages Functions + D1)
// - 이름·IP·기기 정보 원문을 저장하지 않는다 (기기별 무작위 번호 aid만 사용)
// - 바인딩: env.DB (D1 데이터베이스)
const RULES = {
  visit:   /^(-|direct|app|c-[a-z0-9]{3,12}|r-[a-z0-9-]{2,20})$/,  // 유입 경로: 전용링크(c-코드)·사이트(r-이름)·직접·앱
  tab:     /^(grind|timer|history|fix)$/,
  banner:  /^event$/,
  cal:     /^(timer|history|end)$/,  // 커피 달력 열기: 타이머 도장줄 / 기록 탭 / 추출 종료 직후
  story:   /^(open|reserve)$/,  // 매커포트 개발 이야기: 열기 / 예약하기 버튼
  ev:      /^(limited|preorder|sets|beans)$/,
  verify:  /^(ok|fail)$/,
  go:      /^(limited|preorder|setmid|setlarge|beans|container|gamemodal|game1|game2)$/,
  reserve: /^(limited|preorder|onecup|boiler|container)$/,
  store:   /^(open|beans|parts)$/,
  install: /^android$/,
  en:      /^(view|order)$/,  // 영문 상품소개: 방문 / 주문 메일 클릭
  guide:   /^[ol]-[a-z0-9]{1,8}$/,
  brew:    /^[a-z0-9]{2,12}_[0-9.]{1,6}_[12]_[0-9]{2,3}_[gob]$/,  // 그라인더_설정_컵_추출초_맛평가(g좋음/o보통/b아쉬움)
  gset:    /^[a-z0-9]{2,12}_[0-9.]{1,6}_[0-9]{2,4}$/,             // 그라인더_설정_실측μm (분쇄분석AI)  // 가이드: o-항목 펼침 / l-링크·버튼 클릭 (문구 해시)
};
const DEVICES = /^(ios|android|pc|other)$/;
const MODES = /^(app|web)$/;
const AID = /^[a-z0-9]{8,16}$/;

let ready = false;
export async function ensure(db) {
  if (ready) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS ev (day TEXT NOT NULL, type TEXT NOT NULL, detail TEXT NOT NULL, device TEXT NOT NULL, mode TEXT NOT NULL, aid TEXT NOT NULL, ts INTEGER NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS ev_day ON ev(day)'),
    db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS ev_uniq ON ev(aid, ts, type, detail)'),
    db.prepare('CREATE TABLE IF NOT EXISTS links (code TEXT PRIMARY KEY, label TEXT NOT NULL, type TEXT NOT NULL, created TEXT NOT NULL)'),
  ]);
  ready = true;
}

const ok = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
const kstDate = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);

export async function onRequestPost({ request, env }) {
  let d;
  try { d = JSON.parse(await request.text() || '{}'); } catch (e) { return ok(); }
  const type = String(d.t || ''), detail = String(d.d || '-');
  const device = String(d.dv || 'other'), mode = String(d.m || 'web'), aid = String(d.a || '');
  if (!RULES[type] || !RULES[type].test(detail) || !DEVICES.test(device) || !MODES.test(mode) || !AID.test(aid)) return ok();
  try {
    await ensure(env.DB);
    await env.DB.prepare('INSERT INTO ev (day, type, detail, device, mode, aid, ts) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(kstDate(), type, detail, device, mode, aid, Date.now()).run();
  } catch (e) {
    // 통계 실패는 앱 사용에 영향 주지 않음
  }
  return ok();
}
