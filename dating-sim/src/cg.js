// 이벤트 CG: 풀스크린 시네마틱 연출 + 갤러리(해금)
// 캐릭터 초상화를 확대해 쓰고, 배경 · 색보정 · 입자 효과 · 소품 일러스트 · "선배" 실루엣을 겹쳐 한 장의 CG처럼 보여 준다.
const SAVE_KEY = 'dating-cg-v1'
const ALL = ['daeun', 'seojun', 'ria', 'eunseo', 'haram']
const NAME = { daeun: '다은', seojun: '서준', ria: '리아', eunseo: '은서', haram: '하람' }

export const CGS = [
  { id: 'daeun1', title: '한 우산 아래', chars: ['daeun'], bg: 'rain', fx: ['rain'], prop: 'umbrella', grade: 'rgba(70,110,190,0.38)', accent: '#7aa8ff', lines: [['다은', '진짜요? 좋아요! …근데 왜 귀까지 빨개요, 선배?']] },
  { id: 'daeun2', title: '몰래 찍은 사진', chars: ['daeun'], bg: 'festival', fx: ['fireworks'], prop: 'polaroid', grade: 'rgba(255,150,90,0.28)', accent: '#ffb36a', lines: [['다은', '이거예요. 선배가 웃는 거, 처음으로 제대로 찍혔더라고요.']] },
  { id: 'seojun1', title: '새벽의 책상', chars: ['seojun'], bg: 'study', fx: ['lamp'], prop: 'laptop', grade: 'rgba(255,190,100,0.25)', accent: '#ffcf7a', lines: [['서준', '…고맙다. 네가 옆에 있으니까, 이상하게 덜 막막하네.']] },
  { id: 'seojun2', title: '옥상의 밤바람', chars: ['seojun'], bg: 'rooftop', fx: ['stars'], prop: null, grade: 'rgba(40,60,140,0.4)', accent: '#9ab8ff', lines: [['서준', '…나 원래 이런 말 잘 못 하는데. 네가 있어서 이번 학기가 안 외로웠어.']] },
  { id: 'ria1', title: '무대 뒤의 심호흡', chars: ['ria'], bg: 'backstage', fx: ['spot'], prop: 'notes', grade: 'rgba(255,90,140,0.3)', accent: '#ff8ab0', lines: [['리아', '선배가 앞에서 보고 있으면… 이상하게 하나도 안 떨려요.']] },
  { id: 'ria2', title: '앙코르', chars: ['ria'], bg: 'stage', fx: ['spot', 'confetti'], prop: 'notes', grade: 'rgba(255,170,80,0.3)', accent: '#ffc86a', lines: [['리아', '들었어요? 다들 우리 노래를 따라 불렀어요! 선배, 이건 우리 둘이 만든 거예요!']] },
  { id: 'eunseo1', title: '스터디룸의 온기', chars: ['eunseo'], bg: 'study', fx: ['bokeh'], prop: 'cup', grade: 'rgba(255,200,130,0.28)', accent: '#ffd9a0', lines: [['은서', '…선배가 옆에 앉아 있어 주는 것만으로도, 문제가 덜 무서워요.']] },
  { id: 'eunseo2', title: '마지막 한 권', chars: ['eunseo'], bg: 'bookcafe', fx: ['petals'], prop: 'book', grade: 'rgba(255,170,110,0.3)', accent: '#ffc08a', lines: [['은서', '이 책, 안 팔려서 다행이에요. 선배한테 주고 싶었거든요.']] },
  { id: 'haram1', title: '편집실의 새벽', chars: ['haram'], bg: 'study', fx: ['sparkle'], prop: 'laptop', grade: 'rgba(90,150,255,0.3)', accent: '#8ab8ff', lines: [['하람', '선배가 봐 주니까… 다시 만들고 싶어졌어요. 고마워요, 진짜로.']] },
  { id: 'haram2', title: '런웨이 직전', chars: ['haram'], bg: 'runway', fx: ['spot', 'sparkle'], prop: null, grade: 'rgba(255,120,200,0.28)', accent: '#ff9ad8', lines: [['하람', '선배, 손 좀 잡아 줄래요? 딱 3초만… 그럼 걸어 나갈 수 있어요.']] },
  { id: 'camp', title: '모닥불 곁의 밤', chars: ALL, layout: 'group', bg: 'camp', fx: ['embers'], prop: 'fire', grade: 'rgba(255,130,60,0.3)', accent: '#ffa860', lines: [['선배', '"나도 이 동아리가 없어지는 건 싫어. 너희가 있어서 매일이 즐거웠어."'], ['모두', '(타닥, 모닥불이 튀는 소리만 한참 이어졌다.)']] },
  { id: 'rainday', title: '비 오는 날의 약속', chars: ALL, layout: 'group', bg: 'rain', fx: ['rain'], prop: 'umbrella', grade: 'rgba(70,110,190,0.36)', accent: '#7aa8ff', lines: [['모두', '…이번엔 우리가 지켜요, 선배. 비 따위에 질 수 없어요.']] },
  { id: 'fest', title: '축제의 불꽃', chars: ALL, layout: 'group', bg: 'festival', fx: ['fireworks'], prop: 'lanterns', grade: 'rgba(255,150,90,0.26)', accent: '#ffc070', lines: [['모두', '(밤하늘에 불꽃이 터지는 동안, 아무도 말이 없었다.)']] },
  { id: 'end_daeun', title: '엔딩 — 한 장의 사진', chars: ['daeun'], bg: 'festival', fx: ['fireworks', 'hearts'], prop: 'polaroid', grade: 'rgba(255,140,170,0.3)', accent: '#ff9ac0', ending: true, lines: [['다은', '이 사진, 선배한테 주고 싶어서 인화해 놨어요. …계속 옆에 있어 줄래요?']] },
  { id: 'end_seojun', title: '엔딩 — 조용한 밤', chars: ['seojun'], bg: 'rooftop', fx: ['stars', 'hearts'], prop: null, grade: 'rgba(50,70,160,0.4)', accent: '#a8c0ff', ending: true, lines: [['서준', '…근데 혹시, 다음 학기도 이 옥상에 같이 올라올 생각 있어?']] },
  { id: 'end_ria', title: '엔딩 — 너를 위한 곡', chars: ['ria'], bg: 'stage', fx: ['spot', 'hearts'], prop: 'notes', grade: 'rgba(255,100,150,0.32)', accent: '#ff8ab0', ending: true, lines: [['리아', '이 곡은 선배 거예요. 제목? …"우리"로 할래요.']] },
  { id: 'end_eunseo', title: '엔딩 — 다음 챕터', chars: ['eunseo'], bg: 'bookcafe', fx: ['petals', 'hearts'], prop: 'book', grade: 'rgba(255,170,120,0.3)', accent: '#ffc08a', ending: true, lines: [['은서', '저랑 다음 챕터도 같이 읽을래요?']] },
  { id: 'end_haram', title: '엔딩 — 런웨이의 끝', chars: ['haram'], bg: 'runway', fx: ['spot', 'sparkle', 'hearts'], prop: null, grade: 'rgba(255,120,200,0.3)', accent: '#ff9ad8', ending: true, lines: [['하람', '이 무대는 끝나도, 선배랑 걷는 길은 계속되면 좋겠어요.']] },
  { id: 'end_club', title: '엔딩 — 동아리는 계속된다', chars: ALL, layout: 'group', bg: 'clubroom', fx: ['petals', 'confetti'], prop: 'lanterns', grade: 'rgba(255,200,140,0.26)', accent: '#ffd08a', ending: true, lines: [['모두', '동아리방의 불은 내일도 켜져 있을 거예요. 우리 모두의 이름으로.']] },
]
const BY_ID = Object.fromEntries(CGS.map((c) => [c.id, c]))

let ctxApi = { portraits: {}, backgrounds: {}, sfx: null }
export function initCG(api) { ctxApi = { ...ctxApi, ...api }; injectStyle() }

// ---------- 해금 ----------
function loadUnlocked() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || [] } catch { return [] } }
export function isUnlocked(id) { return loadUnlocked().includes(id) }
export function unlockCG(id) {
  const u = loadUnlocked()
  if (u.includes(id)) return false
  u.push(id)
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(u)) } catch { /* noop */ }
  return true
}
export function cgCount() { const u = loadUnlocked(); return `${CGS.filter((c) => u.includes(c.id)).length}/${CGS.length}` }

// ---------- 스타일 ----------
function injectStyle() {
  if (document.getElementById('cg-style')) return
  const st = document.createElement('style')
  st.id = 'cg-style'
  st.textContent = `
  .cg{position:fixed;inset:0;z-index:200;background:#05060c;overflow:hidden;cursor:pointer;user-select:none;font-family:inherit}
  .cg *{pointer-events:none}
  .cg-bg{position:absolute;inset:-6%;filter:blur(7px) brightness(.8) saturate(1.25);transform:scale(1.1);animation:cgbg 14s ease-out forwards}
  .cg-bg>*{position:absolute;inset:0}
  @keyframes cgbg{from{transform:scale(1.1)}to{transform:scale(1.2)}}
  .cg-grade{position:absolute;inset:0;mix-blend-mode:soft-light}
  .cg-glow{position:absolute;inset:0;opacity:.55;mix-blend-mode:screen}
  .cg-stage{position:absolute;inset:0;animation:cgkb 11s ease-out forwards;transform-origin:60% 30%}
  @keyframes cgkb{from{transform:scale(1)}to{transform:scale(1.1) translateY(-1.5%)}}
  .cg-char{position:absolute;bottom:auto;filter:drop-shadow(0 0 22px var(--acc)) drop-shadow(0 12px 18px rgba(0,0,0,.55));opacity:0;animation:cgin .9s .1s ease-out forwards}
  @keyframes cgin{from{opacity:0;transform:translateX(-50%) translateY(3%)}to{opacity:1;transform:translateX(-50%) translateY(0)}}
  .cg-sil{position:absolute;left:-3vw;bottom:-6vh;height:64vh;width:auto;filter:blur(1.2px) drop-shadow(0 0 16px var(--acc));opacity:0;animation:cgsil 1.2s .5s ease-out forwards}
  @keyframes cgsil{to{opacity:.94}}
  .cg-prop{position:absolute;inset:0;width:100%;height:100%;opacity:0;animation:cgprop 1s .5s ease-out forwards}
  @keyframes cgprop{to{opacity:1}}
  .cg-fx{position:absolute;inset:0;width:100%;height:100%}
  .cg-vig{position:absolute;inset:0;background:radial-gradient(ellipse at 55% 45%,rgba(0,0,0,0) 45%,rgba(0,0,0,.72) 100%)}
  .cg-grain{position:absolute;inset:0;opacity:.09;mix-blend-mode:overlay;background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2'/></filter><rect width='160' height='160' filter='url(%23n)'/></svg>");animation:cggrain .4s steps(2) infinite}
  @keyframes cggrain{50%{transform:translate(-3%,2%)}}
  .cg-bar{position:absolute;left:0;right:0;background:#000;height:0;animation:cgbar .9s ease-out forwards}
  .cg-bar.top{top:0}.cg-bar.bottom{bottom:0}
  @keyframes cgbar{to{height:7vh}}
  .cg-title{position:absolute;left:4vw;top:11vh;color:#fff;opacity:0;animation:cgtitle 4.2s .6s ease-out forwards;text-shadow:0 2px 12px #000}
  .cg-title small{display:block;letter-spacing:.4em;font-size:max(11px,1.1vh);color:var(--acc);margin-bottom:.3em}
  .cg-title b{font-size:max(22px,4.2vh);letter-spacing:.06em;font-weight:800}
  @keyframes cgtitle{0%{opacity:0;transform:translateX(-24px)}12%{opacity:1;transform:none}80%{opacity:1}100%{opacity:0}}
  .cg-new{position:absolute;right:4vw;top:11vh;background:linear-gradient(90deg,#ff7a9a,#ffb36a);color:#fff;font-weight:800;padding:.35em 1em;border-radius:99px;letter-spacing:.1em;opacity:0;animation:cgnew 3.4s 1s ease-out forwards;box-shadow:0 0 22px rgba(255,150,120,.7)}
  @keyframes cgnew{0%{opacity:0;transform:scale(.6)}10%{opacity:1;transform:scale(1.1)}18%{transform:scale(1)}85%{opacity:1}100%{opacity:0}}
  .cg-cap{position:absolute;left:50%;bottom:9.5vh;transform:translateX(-50%);width:min(900px,92vw);background:rgba(8,10,20,.72);border:1px solid rgba(255,255,255,.25);border-radius:14px;padding:.9em 1.2em 1em;color:#fff;backdrop-filter:blur(4px);opacity:0;animation:cgcap .6s 1.4s ease-out forwards}
  @keyframes cgcap{from{opacity:0;transform:translateX(-50%) translateY(14px)}to{opacity:1;transform:translateX(-50%)}}
  .cg-cap .who{color:var(--acc);font-weight:800;margin-bottom:.2em}
  .cg-cap p{margin:0;font-size:max(15px,2.3vh);line-height:1.7;min-height:1.7em}
  .cg-hint{position:absolute;right:2.5vw;bottom:8vh;color:rgba(255,255,255,.7);font-size:max(11px,1.5vh);animation:cgblink 1.4s infinite;z-index:2}
  @keyframes cgblink{50%{opacity:.25}}
  .cg-flash{position:absolute;inset:0;background:#fff;opacity:.9;animation:cgflash .9s ease-out forwards}
  @keyframes cgflash{to{opacity:0}}
  .flick{animation:cgflick .5s ease-in-out infinite alternate;transform-origin:50% 100%}
  @keyframes cgflick{from{opacity:.82;transform:scale(1,.96)}to{opacity:1;transform:scale(1.03,1.06)}}
  .floatn{animation:cgfloat 4s ease-in-out infinite}
  @keyframes cgfloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-22px)}}
  .cgg{position:fixed;inset:0;z-index:150;background:rgba(10,8,20,.94);overflow:auto;padding:4vh 4vw}
  .cgg h2{color:#fff;margin:0 0 .3em}
  .cgg .sub{color:#c9b8e8;margin-bottom:1em}
  .cgg .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px}
  .cgg .card{position:relative;height:130px;border-radius:12px;overflow:hidden;border:2px solid #4a3a6a;cursor:pointer;background:#1a1530;color:#fff}
  .cgg .card.lock{cursor:default;display:grid;place-items:center;color:#7a6a9a}
  .cgg .card .bgp{position:absolute;inset:0;filter:brightness(.8)}
  .cgg .card img{position:absolute;height:240%;top:-8%;left:50%;transform:translateX(-50%);filter:drop-shadow(0 4px 6px rgba(0,0,0,.5))}
  .cgg .card .cap{position:absolute;left:0;right:0;bottom:0;padding:.3em .6em;background:linear-gradient(transparent,rgba(0,0,0,.8));font-size:.85rem;font-weight:700}
  .cgg .card:hover:not(.lock){border-color:#ffb3e0}
  .cgg .x{position:fixed;right:3vw;top:3vh;padding:.5em 1em;border-radius:10px;border:0;background:#fff;color:#333;font-weight:700;cursor:pointer;z-index:2}
  `
  document.head.appendChild(st)
}

// ---------- 소품 일러스트 (viewBox 1600x900, 화면에 맞춰 잘림) ----------
const PROPS = {
  umbrella: () => `<g transform="translate(0 -150) scale(1 0.9)"><path d="M120 330 C260 20 560 -70 800 -70 C1040 -70 1340 20 1480 330 Q1405 262 1330 330 Q1255 262 1180 330 Q1105 262 1030 330 Q955 262 880 330 Q805 262 730 330 Q655 262 580 330 Q505 262 430 330 Q355 262 280 330 Q205 262 120 330Z" fill="#ff6b8a" fill-opacity=".95" stroke="#8a2a46" stroke-width="6"/>
    ${[280, 430, 580, 730, 880, 1030, 1180, 1330].map((x) => `<path d="M800 -70 Q${(800 + x) / 2} 90 ${x} 330" stroke="#8a2a46" stroke-width="3" fill="none" opacity=".6"/>`).join('')}
    <path d="M800 -70 L800 -120" stroke="#444" stroke-width="12"/></g>`,
  polaroid: () => `<g transform="translate(1180 520) rotate(-9)"><rect x="-10" y="-10" width="340" height="410" fill="#000" opacity=".35" transform="translate(14 20)"/><rect width="340" height="410" fill="#fbf8f0"/><defs><linearGradient id="ph" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffcf8a"/><stop offset="1" stop-color="#ff7a9a"/></linearGradient></defs><rect x="22" y="22" width="296" height="296" fill="url(#ph)"/><circle cx="170" cy="150" r="44" fill="#ffe3c8"/><path d="M95 318 Q170 190 245 318Z" fill="#7a4a6a"/><path d="M150 160 Q170 182 190 160" stroke="#8a3a4a" stroke-width="5" fill="none" stroke-linecap="round"/><text x="170" y="372" text-anchor="middle" font-size="34" fill="#6a5a4a" font-family="cursive">our summer ♡</text></g>`,
  laptop: () => `<g><defs><linearGradient id="lp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8ab8ff" stop-opacity=".95"/><stop offset="1" stop-color="#3a5aa0" stop-opacity=".9"/></linearGradient><radialGradient id="lg" cx=".5" cy=".6" r=".6"><stop offset="0" stop-color="#8ab8ff" stop-opacity=".55"/><stop offset="1" stop-color="#8ab8ff" stop-opacity="0"/></radialGradient></defs><ellipse cx="800" cy="760" rx="760" ry="260" fill="url(#lg)"/><path d="M420 900 L520 640 L1080 640 L1180 900Z" fill="url(#lp)" stroke="#10182c" stroke-width="10"/>${[0, 1, 2, 3, 4].map((i) => `<rect x="${580 + i * 20}" y="${680 + i * 30}" width="${380 - i * 30}" height="10" rx="5" fill="#fff" opacity=".55"/>`).join('')}<rect x="360" y="880" width="880" height="60" fill="#10182c"/></g>`,
  notes: () => `<g fill="#fff" font-size="90" font-family="serif">${[[1240, 220, 0], [1360, 380, 1.1], [200, 300, 0.6], [330, 160, 1.8]].map(([x, y, d]) => `<text class="floatn" style="animation-delay:${d}s" x="${x}" y="${y}" opacity=".85">${d > 1 ? '♫' : '♪'}</text>`).join('')}</g>`,
  cup: () => `<g transform="translate(1180 640)"><ellipse cx="90" cy="150" rx="150" ry="30" fill="#000" opacity=".35"/><path d="M20 20 H160 V90 Q160 150 90 150 Q20 150 20 90Z" fill="#fbf4ea" stroke="#c9a888" stroke-width="6"/><path d="M160 40 Q215 40 215 85 Q215 120 155 118" fill="none" stroke="#c9a888" stroke-width="12"/><ellipse cx="90" cy="22" rx="70" ry="12" fill="#a86a3a"/>${[50, 90, 130].map((x, i) => `<path class="floatn" style="animation-delay:${i * 0.5}s" d="M${x} 0 Q${x - 18} -40 ${x} -80 Q${x + 18} -120 ${x} -150" stroke="#fff" stroke-width="8" fill="none" opacity=".4" stroke-linecap="round"/>`).join('')}</g>`,
  book: () => `<g transform="translate(420 700)"><path d="M0 120 L380 40 L380 200 L0 280Z" fill="#fbf4e8" stroke="#a88a5a" stroke-width="6"/><path d="M760 120 L380 40 L380 200 L760 280Z" fill="#f4ead8" stroke="#a88a5a" stroke-width="6"/>${[0, 1, 2, 3, 4].map((i) => `<path d="M${40} ${140 + i * 24} L${340} ${80 + i * 24}" stroke="#8a7a6a" stroke-width="4" opacity=".5"/><path d="M${420} ${80 + i * 24} L${720} ${140 + i * 24}" stroke="#8a7a6a" stroke-width="4" opacity=".5"/>`).join('')}</g>`,
  fire: () => `<g><defs><radialGradient id="fg" cx=".5" cy=".9" r=".6"><stop offset="0" stop-color="#ff9a3a" stop-opacity=".7"/><stop offset="1" stop-color="#ff5a1a" stop-opacity="0"/></radialGradient></defs><ellipse cx="800" cy="860" rx="560" ry="300" fill="url(#fg)"/><g transform="translate(800 880)"><path d="M-150 20 L150 -20 M-150 -20 L150 20" stroke="#5a3a1a" stroke-width="26" stroke-linecap="round"/><g class="flick"><path d="M0 -10 Q-70 -80 -30 -170 Q-10 -110 20 -150 Q60 -90 40 -40 Q90 -80 70 -10Z" fill="#ff8a2a"/><path d="M0 -10 Q-40 -60 -10 -120 Q10 -80 30 -100 Q50 -50 30 -10Z" fill="#ffd36a"/></g></g></g>`,
  lanterns: () => `<g><path d="M-20 90 Q800 250 1620 90" stroke="#3a2a1a" stroke-width="5" fill="none"/>${Array.from({ length: 11 }, (_, i) => { const x = 60 + i * 150; const y = 90 + Math.sin(((i + 0.5) / 11) * Math.PI) * 150; return `<g class="flick" style="animation-delay:${(i % 4) * 0.12}s" transform="translate(${x} ${y})"><circle r="34" fill="#ffd98a" opacity=".28"/><rect x="-14" y="0" width="28" height="36" rx="8" fill="${['#ff8a6a', '#ffd36a', '#ff7aa8', '#8ad8ff'][i % 4]}"/></g>` }).join('')}</g>`,
}
// 선배(플레이어) 실루엣
const SIL = `<svg class="cg-sil" viewBox="0 0 400 500"><ellipse cx="190" cy="480" rx="250" ry="190" fill="#080c1a"/><rect x="150" y="210" width="80" height="90" fill="#080c1a"/><ellipse cx="190" cy="160" rx="78" ry="86" fill="#080c1a"/><path d="M110 120 Q130 60 200 62 Q270 66 280 130 Q240 96 190 104 Q140 108 110 120Z" fill="#05070f"/></svg>`

// ---------- 입자 효과 ----------
function makeFx(type, w, h) {
  const R = (a, b) => a + Math.random() * (b - a)
  const arr = (n, f) => Array.from({ length: n }, f)
  if (type === 'rain') {
    const d = arr(260, () => ({ x: R(-100, w), y: R(0, h), l: R(14, 34), v: R(900, 1500) }))
    return (dt, c) => { c.strokeStyle = 'rgba(200,225,255,0.5)'; c.lineWidth = 1.3; for (const p of d) { p.y += p.v * dt; p.x -= 150 * dt; if (p.y > h) { p.y = -30; p.x = R(0, w + 100) } c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x + 5, p.y + p.l); c.stroke() } }
  }
  if (type === 'petals') {
    const d = arr(55, () => ({ x: R(0, w), y: R(-h, h), r: R(5, 11), rot: R(0, 6), vr: R(-2, 2), vx: R(-30, 30), vy: R(40, 90), c: Math.random() < 0.7 ? 'rgba(255,190,210,0.85)' : 'rgba(255,255,255,0.8)' }))
    return (dt, c) => { for (const p of d) { p.y += p.vy * dt; p.x += p.vx * dt + Math.sin(p.y / 60) * 0.6; p.rot += p.vr * dt; if (p.y > h + 20) { p.y = -20; p.x = R(0, w) } c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillStyle = p.c; c.beginPath(); c.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, 7); c.fill(); c.restore() } }
  }
  if (type === 'fireworks') {
    const bursts = []
    let next = 0.2
    return (dt, c, t) => {
      next -= dt
      if (next <= 0) { next = R(0.7, 1.4); const x = R(w * 0.12, w * 0.88), y = R(h * 0.12, h * 0.45), hue = R(0, 360); bursts.push({ ps: arr(70, () => { const a = R(0, 6.283), s = R(80, 260); return { x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: R(0.9, 1.6) } }), hue, age: 0 }) }
      c.globalCompositeOperation = 'lighter'
      for (let i = bursts.length - 1; i >= 0; i--) { const b = bursts[i]; b.age += dt; let alive = false; for (const p of b.ps) { p.life -= dt; if (p.life <= 0) continue; alive = true; p.vy += 140 * dt; p.vx *= 0.985; p.x += p.vx * dt; p.y += p.vy * dt; c.fillStyle = `hsla(${b.hue},95%,65%,${Math.min(1, p.life)})`; c.beginPath(); c.arc(p.x, p.y, 2.6, 0, 7); c.fill(); c.fillStyle = `hsla(${b.hue},95%,70%,${Math.min(0.4, p.life * 0.4)})`; c.beginPath(); c.arc(p.x - p.vx * 0.02, p.y - p.vy * 0.02, 1.6, 0, 7); c.fill() } if (!alive) bursts.splice(i, 1) }
      c.globalCompositeOperation = 'source-over'
    }
  }
  if (type === 'stars') {
    const s = arr(150, () => ({ x: R(0, w), y: R(0, h * 0.75), r: R(0.6, 2.2), ph: R(0, 6) }))
    let shoot = null, nextS = 1.5
    return (dt, c, t) => {
      for (const p of s) { c.fillStyle = `rgba(255,255,255,${0.35 + 0.65 * Math.abs(Math.sin(t * 1.5 + p.ph))})`; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill() }
      nextS -= dt
      if (nextS <= 0 && !shoot) { shoot = { x: R(w * 0.3, w), y: R(0, h * 0.3), life: 0.9 }; nextS = R(2.5, 4.5) }
      if (shoot) { shoot.life -= dt; shoot.x -= 900 * dt; shoot.y += 520 * dt; const g = c.createLinearGradient(shoot.x, shoot.y, shoot.x + 200, shoot.y - 116); g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.strokeStyle = g; c.lineWidth = 3; c.beginPath(); c.moveTo(shoot.x, shoot.y); c.lineTo(shoot.x + 200, shoot.y - 116); c.stroke(); if (shoot.life <= 0) shoot = null }
    }
  }
  if (type === 'lamp') {
    const m = arr(60, () => ({ x: R(0, w), y: R(0, h), r: R(1, 3.2), vx: R(-8, 8), vy: R(-14, -3), ph: R(0, 6) }))
    return (dt, c, t) => {
      const g = c.createRadialGradient(w * 0.12, 0, 10, w * 0.12, 0, w * 0.75); g.addColorStop(0, 'rgba(255,220,150,0.4)'); g.addColorStop(1, 'rgba(255,220,150,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h)
      for (const p of m) { p.x += p.vx * dt; p.y += p.vy * dt; if (p.y < -10) { p.y = h + 10; p.x = R(0, w) } c.fillStyle = `rgba(255,235,190,${0.25 + 0.4 * Math.abs(Math.sin(t + p.ph))})`; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill() }
    }
  }
  if (type === 'spot') {
    return (dt, c, t) => {
      c.globalCompositeOperation = 'lighter'
      for (let i = 0; i < 3; i++) { const ang = Math.sin(t * 0.7 + i * 2.1) * 0.4; const cx = w * (0.2 + i * 0.3); c.save(); c.translate(cx, -20); c.rotate(ang); const g = c.createLinearGradient(0, 0, 0, h * 1.1); g.addColorStop(0, `hsla(${[330, 45, 200][i]},100%,75%,0.38)`); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(-14, 0); c.lineTo(14, 0); c.lineTo(190, h * 1.1); c.lineTo(-190, h * 1.1); c.closePath(); c.fill(); c.restore() }
      c.globalCompositeOperation = 'source-over'
    }
  }
  if (type === 'confetti') {
    const d = arr(80, () => ({ x: R(0, w), y: R(-h, h), w: R(6, 12), h: R(4, 8), rot: R(0, 6), vr: R(-6, 6), vy: R(80, 190), vx: R(-40, 40), c: `hsl(${R(0, 360)},90%,65%)` }))
    return (dt, c) => { for (const p of d) { p.y += p.vy * dt; p.x += p.vx * dt; p.rot += p.vr * dt; if (p.y > h + 20) { p.y = -20; p.x = R(0, w) } c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillStyle = p.c; c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); c.restore() } }
  }
  if (type === 'bokeh') {
    const d = arr(20, () => ({ x: R(0, w), y: R(0, h), r: R(24, 80), vx: R(-10, 10), vy: R(-8, 8), a: R(0.08, 0.2), c: Math.random() < 0.5 ? '255,220,160' : '255,190,200' }))
    return (dt, c) => { for (const p of d) { p.x += p.vx * dt; p.y += p.vy * dt; if (p.x < -90) p.x = w + 90; if (p.x > w + 90) p.x = -90; if (p.y < -90) p.y = h + 90; if (p.y > h + 90) p.y = -90; const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r); g.addColorStop(0, `rgba(${p.c},${p.a * 1.6})`); g.addColorStop(0.8, `rgba(${p.c},${p.a})`); g.addColorStop(1, `rgba(${p.c},0)`); c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill() } }
  }
  if (type === 'sparkle') {
    const d = arr(46, () => ({ x: R(0, w), y: R(0, h), r: R(5, 14), ph: R(0, 6), sp: R(1, 3) }))
    return (dt, c, t) => { c.fillStyle = '#fff'; for (const p of d) { const k = Math.max(0, Math.sin(t * p.sp + p.ph)); if (k < 0.05) continue; c.globalAlpha = k; c.save(); c.translate(p.x, p.y); c.scale(k, k); c.beginPath(); c.moveTo(0, -p.r); c.quadraticCurveTo(0, 0, p.r, 0); c.quadraticCurveTo(0, 0, 0, p.r); c.quadraticCurveTo(0, 0, -p.r, 0); c.quadraticCurveTo(0, 0, 0, -p.r); c.fill(); c.restore() } c.globalAlpha = 1 }
  }
  if (type === 'hearts') {
    const d = arr(26, () => ({ x: R(0, w), y: R(0, h), s: R(10, 26), vy: R(-60, -25), ph: R(0, 6), a: R(0.45, 0.9) }))
    return (dt, c, t) => { for (const p of d) { p.y += p.vy * dt; if (p.y < -40) { p.y = h + 40; p.x = R(0, w) } const x = p.x + Math.sin(t * 1.2 + p.ph) * 22; c.fillStyle = `rgba(255,120,160,${p.a})`; c.save(); c.translate(x, p.y); c.scale(p.s / 20, p.s / 20); c.beginPath(); c.moveTo(0, 6); c.bezierCurveTo(-18, -8, -10, -22, 0, -10); c.bezierCurveTo(10, -22, 18, -8, 0, 6); c.fill(); c.restore() } }
  }
  if (type === 'embers') {
    const d = arr(90, () => ({ x: R(w * 0.3, w * 0.7), y: R(h * 0.6, h), r: R(1, 3.4), vy: R(-130, -40), vx: R(-20, 20), ph: R(0, 6) }))
    return (dt, c, t) => { c.globalCompositeOperation = 'lighter'; for (const p of d) { p.y += p.vy * dt; p.x += p.vx * dt + Math.sin(t * 2 + p.ph) * 0.5; if (p.y < -10) { p.y = h + 10; p.x = R(w * 0.3, w * 0.7) } c.fillStyle = `rgba(255,${Math.round(R(130, 200))},60,${0.5 + 0.4 * Math.abs(Math.sin(t * 3 + p.ph))})`; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill() } c.globalCompositeOperation = 'source-over' }
  }
  return () => {}
}

// ---------- 재생 ----------
let current = null
function closeCG() {
  if (!current) return
  cancelAnimationFrame(current.raf)
  clearInterval(current.typer)
  window.removeEventListener('keydown', current.key, true)
  current.el.remove()
  const done = current.onDone
  current = null
  if (done) done()
}
export function playCG(id, { onDone } = {}) {
  const cg = BY_ID[id]
  if (!cg) { if (onDone) onDone(); return }
  if (current) closeCG()
  const isNew = unlockCG(id)
  const { portraits, backgrounds, sfx } = ctxApi
  const bgDef = backgrounds[cg.bg] || backgrounds.clubroom || { gradient: '#223', decor: '' }
  const el = document.createElement('div')
  el.className = 'cg'
  el.style.setProperty('--acc', cg.accent || '#ffe')
  const imgs = cg.chars.map((cid) => portraits[cid] && portraits[cid].soft ? portraits[cid].soft : '')
  let charsHtml = ''
  if (cg.layout === 'group') {
    const xs = [16, 33, 50, 67, 84], hs = [112, 118, 128, 118, 112]
    const order = [0, 4, 1, 3, 2] // 가운데가 가장 위
    charsHtml = order.map((i) => `<img class="cg-char" style="left:${xs[i]}%;top:${i === 2 ? 6 : 12 + Math.abs(i - 2) * 3}vh;height:${hs[i]}vh;animation-delay:${0.15 + Math.abs(i - 2) * 0.12}s" src="${imgs[i]}" alt="">`).join('')
  } else {
    charsHtml = `<img class="cg-char" style="left:60%;top:-3vh;height:192vh" src="${imgs[0]}" alt="">`
  }
  const propHtml = cg.prop && PROPS[cg.prop] ? `<svg class="cg-prop" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">${PROPS[cg.prop]()}</svg>` : ''
  el.innerHTML = `<div class="cg-bg" style="background:${bgDef.gradient}">${bgDef.decor || ''}</div>
    <div class="cg-grade" style="background:${cg.grade}"></div>
    <div class="cg-stage">${charsHtml}</div>
    ${cg.layout === 'group' ? '' : SIL}
    ${propHtml}
    <canvas class="cg-fx"></canvas>
    <div class="cg-glow" style="background:radial-gradient(circle at 70% 25%,${cg.accent}55,transparent 60%)"></div>
    <div class="cg-vig"></div><div class="cg-grain"></div>
    <div class="cg-bar top"></div><div class="cg-bar bottom"></div>
    <div class="cg-title"><small>${cg.ending ? 'ENDING CG' : 'EVENT CG'}</small><b>${cg.title}</b></div>
    ${isNew ? '<div class="cg-new">NEW CG 해금!</div>' : ''}
    <div class="cg-cap"><div class="who"></div><p></p></div>
    <div class="cg-hint">클릭 / Enter ▶</div>
    <div class="cg-flash"></div>`
  document.body.appendChild(el)
  if (sfx) (cg.ending ? sfx.fanfare : sfx.good)()
  const canvas = el.querySelector('.cg-fx')
  const c = canvas.getContext('2d')
  const resize = () => { canvas.width = el.clientWidth; canvas.height = el.clientHeight }
  resize()
  const fxs = cg.fx.map((t) => makeFx(t, canvas.width, canvas.height))
  let last = performance.now(), t0 = last
  const st = { el, onDone, raf: 0, typer: 0, key: null, line: 0, typing: false, full: '' }
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (canvas.width !== el.clientWidth) resize()
    c.clearRect(0, 0, canvas.width, canvas.height)
    for (const f of fxs) f(dt, c, (now - t0) / 1000)
    st.raf = requestAnimationFrame(loop)
  }
  st.raf = requestAnimationFrame(loop)
  const who = el.querySelector('.who'), p = el.querySelector('.cg-cap p')
  const showLine = () => {
    const [w, text] = cg.lines[st.line]
    who.textContent = w
    st.full = text
    st.typing = true
    let i = 0
    p.textContent = ''
    clearInterval(st.typer)
    st.typer = setInterval(() => { i += 1; p.textContent = text.slice(0, i); if (i >= text.length) { clearInterval(st.typer); st.typing = false } }, 45)
  }
  setTimeout(() => { if (current === st) showLine() }, 1500)
  const advance = () => {
    if (st.typing) { clearInterval(st.typer); p.textContent = st.full; st.typing = false; return }
    if (!p.textContent) return // 아직 시작 전
    if (st.line < cg.lines.length - 1) { st.line++; showLine(); return }
    closeCG()
  }
  st.key = (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); advance() }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeCG() }
    else e.stopPropagation()
  }
  window.addEventListener('keydown', st.key, true)
  el.addEventListener('click', advance)
  current = st
}

// ---------- 갤러리 ----------
export function openGallery(onClose) {
  injectStyle()
  const { portraits, backgrounds } = ctxApi
  const un = loadUnlocked()
  const root = document.createElement('div')
  root.className = 'cgg'
  root.innerHTML = `<button class="x">닫기 (Esc)</button><h2>🖼 CG 갤러리</h2><div class="sub">해금한 CG ${cgCount()} — 좋은 선택을 하면 장면 CG가 열려요. 눌러서 다시 볼 수 있어요.</div><div class="grid">${CGS.map((cg) => {
    if (!un.includes(cg.id)) return `<div class="card lock">🔒 ???</div>`
    const bg = backgrounds[cg.bg] || { gradient: '#223' }
    const thumbs = cg.layout === 'group' ? '' : `<img src="${(portraits[cg.chars[0]] || {}).soft || ''}" alt="">`
    return `<div class="card" data-id="${cg.id}"><div class="bgp" style="background:${bg.gradient}"></div><div class="bgp" style="background:${cg.grade}"></div>${thumbs}<div class="cap">${cg.title}</div></div>`
  }).join('')}</div>`
  document.body.appendChild(root)
  const close = () => { window.removeEventListener('keydown', onKey, true); root.remove(); if (onClose) onClose() }
  const onKey = (e) => { if (e.key === 'Escape' && !current) { e.preventDefault(); close() } }
  window.addEventListener('keydown', onKey, true)
  root.querySelector('.x').onclick = close
  root.querySelectorAll('.card[data-id]').forEach((el) => { el.onclick = () => playCG(el.dataset.id) })
  root.querySelectorAll('.card *').forEach((x) => { x.style.pointerEvents = 'none' })
}
