#!/usr/bin/env python3
"""공통 내비(SITENAV) + 탭 아이콘·설명 메타를 모든 앱 index.html 에 넣거나 갱신한다.
앱 정보(이름·설명·아이콘)는 local-site/list.html 의 GAMES 목록에서 읽는다.
사용: python3 shared/inline-sitenav.py"""
import re, html, json
ROOT = __file__.rsplit('/shared/', 1)[0]
DIRS = {'': '.', 'dating/': 'dating-sim', 'sailing/': 'sailing-sim', 'brawler/': 'brawler', 'island/': 'island-life', 'city/': 'city-builder',
        'daughter/': 'daughter-sim', 'job/': 'job-sim', 'strategy/': 'sengoku-strategy', 'detective/': 'detective-game', 'robot/': 'robot-sim',
        '3d/': '3d-prototype', 'learn2d/': 'learn-2d', 'learn3d/': 'learn-3d', 'relay/': 'last-relay', 'topview/': 'topview-adventure',
        'tunguska/': 'tunguska', 'robotbuilder/': 'robot-builder', 'f1/': 'f1-racing', 'f1-3d/': 'f1-racing-3d', 'fps/': 'fps-arena',
        'moba/': 'moba-arena', 'starshard/': 'starshard', 'track/': 'track-field', 'career/': 'racing-career', 'shmup/': 'side-shooter', 'fight/': 'fighter',
        'engine/': 'engine2d', 'loan/': 'loan-office', 'todo/': 'app-todo', 'budget/': 'app-budget', 'timer/': 'app-timer'}
# 휴대폰 세로로 보면 너무 작아지는 가로 화면 게임
PORTRAIT_OK = {'todo/', 'budget/', 'timer/', 'career/', 'loan/', 'robotbuilder/', 'daughter/'}
# 휴대폰 화면 맞춤: 키보드 설명 글을 숨기고 게임 화면을 화면 높이에 맞춘다 (휴대폰에서만 적용)
FIT_BASE = 'html,body{padding:0!important;gap:0!important}#hint,.hint{display:none!important}canvas#game{max-height:100dvh!important;max-width:100vw!important;border-radius:0!important}'
FIT = {
    '': 'main>h1,.controls,.save-note{display:none!important}canvas{max-height:calc(100dvh - 62px)!important;width:auto!important}main{padding-top:4px!important;padding-bottom:0!important}',
    'sailing/': FIT_BASE, 'brawler/': FIT_BASE, 'island/': FIT_BASE, 'detective/': FIT_BASE, 'relay/': FIT_BASE,
    'learn2d/': FIT_BASE + 'canvas#game{max-height:calc(100dvh - 12px)!important}', 'f1/': FIT_BASE,
    'topview/': FIT_BASE + '#pad{position:fixed!important;left:0;right:0;bottom:8px;max-width:none!important;padding:0 12px;box-sizing:border-box;pointer-events:none;z-index:50}#pad button{pointer-events:auto;background:rgba(20,20,40,.45)!important}',
    'city/': FIT_BASE + '#stage{max-width:min(100vw,calc(100dvh*900/608))!important;border-radius:0!important}',
    'daughter/': 'html,body{padding:0!important}body>div[style]{display:none!important}#app{max-width:min(860px,calc(100dvh*800/576))!important;border-radius:0!important}',
    'job/': 'html,body{padding:0!important}#hint2{display:none!important}#app{max-width:min(860px,calc(100dvh*800/576))!important;border-radius:0!important}',
    'dating/': 'html,body{padding:0!important}#app{max-width:min(920px,calc(100dvh*4/3))!important;border-radius:0!important}',
    'tunguska/': '#app{max-width:100%!important}',
}
# 키보드가 필요한데 화면 버튼이 없던 게임: 방향 패드(arrows/wasd, lr=좌우만) + 행동 버튼 [이름, 키]
PAD = {
    '': {'dpad': 'arrows', 'btns': [['결정', 'Enter'], ['뒤로', 'Escape'], ['약초', 'q'], ['저장', 'p']]},
    'sailing/': {'dpad': 'arrows', 'lr': True, 'btns': [['정박\nE', 'e'], ['포격', 'Space'], ['부스터', 'Shift']]},
    'brawler/': {'dpad': 'wasd', 'btns': [['점프', 'Space'], ['펀치', 'j'], ['킥', 'k'], ['필살', 'l'], ['확인', 'Enter']]},
    'island/': {'dpad': 'arrows', 'btns': [['행동', 'Space'], ['선물', 'g'], ['달리기', 'Shift']]},
    'detective/': {'dpad': 'wasd', 'btns': [['조사', 'Space'], ['생각', 'q'], ['달리기', 'Shift']]},
    'relay/': {'dpad': 'wasd', 'btns': [['공격', 'Space'], ['진행', 'Enter']]},
    'daughter/': {'dpad': 'arrows', 'btns': [['행동', 'e'], ['메뉴', 'Escape']]},
    'job/': {'dpad': 'arrows', 'btns': [['행동', 'e'], ['닫기', 'Escape']]},
    'learn2d/': {'dpad': 'arrows', 'btns': [['결정', 'Enter'], ['타이틀', 'Escape']]},
}
lst = open(ROOT + '/local-site/list.html', encoding='utf-8').read()
games = {}
for m in re.finditer(r"\{ path: '([^']*)', name: '([^']*)', desc: '([^']*)', tag: '[^']*', icon: '([^']*)'", lst):
    games[m.group(1)] = (m.group(2), m.group(3), m.group(4))
core = open(ROOT + '/shared/sitenav.js', encoding='utf-8').read().strip()
assert '</script' not in core
for path, d in DIRS.items():
    if path not in games:
        print('목록에 없음:', path); continue
    name, desc, icon = games[path]
    p = f'{ROOT}/{d}/index.html'
    s = open(p, encoding='utf-8').read()
    svg = f"data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>{icon}</text></svg>"
    head = (f'<!--SITENAV-HEAD:BEGIN--><link rel="icon" href="{html.escape(svg, quote=True)}" />'
            f'<meta name="description" content="{html.escape(desc, quote=True)}" /><meta name="theme-color" content="#0b1220" /><!--SITENAV-HEAD:END-->')
    c = {'landscape': path not in PORTRAIT_OK, 'name': name}
    if path in FIT: c['fitCss'] = FIT[path]
    if path in PAD: c['pad'] = PAD[path]
    cfg = json.dumps(c, ensure_ascii=False).replace('</', '<\\/')
    body = f'<!--SITENAV:BEGIN--><script>window.SITENAV_CFG = {cfg};\n{core}\n</script><!--SITENAV:END-->'
    if '<!--SITENAV-HEAD:BEGIN-->' in s:
        s = re.sub(r'<!--SITENAV-HEAD:BEGIN-->.*?<!--SITENAV-HEAD:END-->', lambda m: head, s, flags=re.S)
    else:
        i = s.find('</head>'); assert i > 0, p
        s = s[:i] + '    ' + head + '\n  ' + s[i:]
    if '<!--SITENAV:BEGIN-->' in s:
        s = re.sub(r'<!--SITENAV:BEGIN-->.*?<!--SITENAV:END-->', lambda m: body, s, flags=re.S)
    else:
        i = s.rfind('</body>'); assert i > 0, p
        s = s[:i] + body + '\n' + s[i:]
    open(p, 'w', encoding='utf-8').write(s)
    print('updated', p, icon)
