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
    cfg = json.dumps({'landscape': path not in PORTRAIT_OK, 'name': name}, ensure_ascii=False)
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
