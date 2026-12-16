#!/usr/bin/env python3
"""shared/app-sync.js 를 앱 HTML 에 넣거나(처음엔 /*SYNC_PLACEHOLDER*/ 자리) 갱신한다.
사용: python3 shared/inline-sync.py app-todo/index.html app-budget/index.html"""
import re, sys
src = open('shared/app-sync.js', encoding='utf-8').read().strip()
for p in sys.argv[1:]:
    s = open(p, encoding='utf-8').read()
    if '/* SYNC:BEGIN' in s:
        s = re.sub(r'/\* SYNC:BEGIN.*?/\* SYNC:END \*/', lambda m: src, s, flags=re.S)
    elif '/*SYNC_PLACEHOLDER*/' in s:
        s = s.replace('/*SYNC_PLACEHOLDER*/', src)
    else:
        sys.exit(f'{p}: 자리표시자가 없어요')
    open(p, 'w', encoding='utf-8').write(s)
    print('updated', p)
