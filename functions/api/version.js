// 매커랩 최신 버전 (버전 올릴 때 index.html·sw.js·netlify/functions/version.js 와 함께 변경)
export function onRequestGet() {
  return new Response(JSON.stringify({ version: 'v3.2.85' }), {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache, no-store, must-revalidate', 'Access-Control-Allow-Origin': '*' },
  });
}
