# MAEKEO LAB (매커랩) 작업 규칙

매커포트(MAEKEO POT) 사용자용 PWA. 분쇄도 분석·추출 타이머·커피 달력·예약 안내·커피 게임 소개.
운영자: 준맥스 (매커). **모든 답변은 한국어로.** 냉정하게 사업·구조·디자인·확장성·수익 관점에서 분석하고, 위험하면 반대 의견과 대안을 낼 것.

## 구조
- `index.html` 한 파일 앱 (HTML+CSS+JS). `sw.js` 서비스워커(업데이트 팝업 방식), `manifest.json`
- `en.html` 영문 상품소개(이미지 `en/*.jpg`), `stats.html` 관리자 통계
- 서버 기능
  - Netlify: `netlify/functions/` (track, stats, version, verify-event + buyer-hashes.json), 저장소 Netlify Blobs
  - Cloudflare Pages: `functions/api/` (track, stats, version), 저장소 D1 바인딩 `DB`, 환경변수 `STATS_PASSWORD`
  - 앱은 항상 `/api/track`, `/api/stats`, `/api/version` 을 호출. Netlify는 `netlify.toml` 리다이렉트로 연결
- 통계 이벤트를 새로 추가하면 `track.js`의 RULES(Netlify·Cloudflare 둘 다)와 `stats.html` 행을 함께 고칠 것

## 배포
- `main` 푸시 = 실제 배포 (Netlify 자동 배포, **배포 1회 = 15 크레딧**). Cloudflare Pages도 `main`을 자동 배포
- **수정은 `preview/*` 브랜치에 모았다가, 준맥스가 "배포해/등록해" 하면 한 번에 main에 반영** (크레딧 절약)
- 버전 올리기 (4곳 동시):
  `sed -i "s/v3\.2\.N/v3.2.M/g" index.html sw.js netlify/functions/version.js functions/api/version.js`
- 배포 전 검사: index.html의 `<script>` 블록을 뽑아 `node --check`, Playwright로 화면 확인(필요하면 안드로이드 UA)
- 커밋 메시지는 한국어로 무엇을 바꿨는지

## 보안·개인정보 (절대 규칙)
- 고객 개인정보(이름·전화번호·주소·원본 아이디)를 코드·저장소·로그에 넣지 않는다
- 구매자 아이디는 HMAC-SHA256 해시로만 저장 (키는 Netlify 환경변수 BUYER_HASH_KEY, 키 문자열을 UTF-8 그대로 HMAC 키로 사용)
- 비밀값(BUYER_HASH_KEY, STATS_PASSWORD, VAPID_PRIVATE_KEY)은 호스팅 환경변수에만. 저장소에 커밋 금지
- 문구에 "취소 불가" 금지(전자상거래법 청약철회). 구글 플레이 배지는 공식 이미지 그대로

## 현재 상태 (2026-12-01, main = v3.2.85)
- 모델명 변경 배포됨: 기존 2컵 → **매커포트 M3(3컵)**, 기존 1컵 → **매커포트 M2(2컵)**
- 2컵(M3) 예약: 27년 2월말 발송분, goodsNo=1000000060, 한정 100개 문구, 가격 문구 없음
- 발송 일정: 3컵 매커포트 M3 12월 28~31일 발송 예정 / M2 27년 1월~3월
- 1주년 한정판 화면 제거됨 (서버 verify-event·해시는 보존)
- 게임 팝업: 골목 카페 일기 + 머지 커피집: 골목 끝 (안드로이드에서만 홈 배너 노출)

## 진행 중 / 대기
1. **Cloudflare 이전** (브랜치 `preview/cloudflare`, 아직 main 미반영)
   - 준맥스가 Cloudflare에서 할 일: D1 `maekeo-stats` 생성 → Pages 프로젝트 maekeo-pot에 바인딩 `DB`(Production·Preview) → Secret `STATS_PASSWORD`(Netlify와 같은 값) → 커스텀 도메인 `lab.maekeo.kr`
   - 도메인: maekeo.kr 등록은 (주)후이즈, DNS는 고도몰(sns1/sns2.nsgodo.com) → 고도몰에 `lab` CNAME `maekeo-pot.pages.dev` 추가 요청
   - 전환 순서: lab.maekeo.kr 확인 → 이 브랜치를 main에 반영 + `index.html`의 `MOVE_TO = 'https://lab.maekeo.kr'` 설정해 배포 → 새 주소 stats.html에서 [이전 서버 통계 가져오기] → 이후 Netlify 빌드 중지(netlify.toml `[build] ignore = "exit 0"` 또는 Netlify 화면에서 Stop builds)
   - Netlify 크레딧을 0까지 쓰면 사이트 전체가 멈춤 → 약 50 남았을 때 전환
2. **컵 수별 추출 정보 분리**: 타이머 1컵/2컵 버튼·물 사용량·권장 시간·가이드 문구가 아직 옛 기준. 준맥스가 모델별 정보를 줄 예정
3. **웹 푸시** (브랜치 `preview/push`, 옛 버전 기반): VAPID_PRIVATE_KEY 환경변수 필요. 이전 후 Cloudflare 방식으로 다시 맞춰야 함
4. 무상 점검 접수 팝업: 고도몰 접수 상품 링크 대기
