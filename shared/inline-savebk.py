#!/usr/bin/env python3
"""게임 저장 백업 모듈(shared/app-sync.js + shared/save-backup.js)을 각 페이지 index.html 에 넣거나 갱신한다.
사용: python3 shared/inline-savebk.py [--no-start] 파일...
  기본: 게임 페이지용 (연결돼 있으면 자동 백업 시작)
  --no-start --ui shared/savebk-ui.html: 목록 페이지용 (연결·복원 화면 포함)"""
import re, sys
args = sys.argv[1:]
ui = None
if '--ui' in args:
    i = args.index('--ui'); ui = args[i + 1]; del args[i:i + 2]
start = '--no-start' not in args
files = [a for a in args if not a.startswith('--')]
core = open('shared/app-sync.js', encoding='utf-8').read().strip() + '\n' + open('shared/save-backup.js', encoding='utf-8').read().strip()
assert '</script' not in core
block = '<!--SAVEBK:BEGIN--><script>\n' + core + ('\nSaveBackup.start()' if start else '') + '\n</script>' + ('\n' + open(ui, encoding='utf-8').read().strip() if ui else '') + '<!--SAVEBK:END-->'
for p in files:
    s = open(p, encoding='utf-8').read()
    if '<!--SAVEBK:BEGIN-->' in s:
        s = re.sub(r'<!--SAVEBK:BEGIN-->.*?<!--SAVEBK:END-->', lambda m: block, s, flags=re.S)
    else:
        i = s.rfind('</body>')
        if i < 0:
            sys.exit(f'{p}: </body> 가 없어요')
        s = s[:i] + block + '\n' + s[i:]
    open(p, 'w', encoding='utf-8').write(s)
    print('updated', p)
