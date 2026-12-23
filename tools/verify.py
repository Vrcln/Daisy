import json
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"])
    pg=b.new_page(viewport={'width':540,'height':960})
    pg.on('pageerror',lambda e:print('pageerror:',e))
    pg.goto('file:///home/claude/daisy143/index.html?t=0')
    pg.wait_for_function('window.__daisy&&(window.__daisy.ready||window.__daisy.error)',timeout=120000)
    r=json.loads(pg.evaluate('JSON.stringify(window.__daisy.verify())'))
    print(json.dumps({k:v for k,v in r.items() if k not in('focal','coverage')},indent=None,ensure_ascii=False)); print({k:(v['unionCount'],v['missing']) for k,v in r['coverage'].items()})
    for f in r['focal']:
        print(f['t'],[ (x['line'],'mirrored' if x['mirrored'] else 'ok','inFrame' if x['insideFrame'] else 'CLIPPED','outlineMargin',x['outlineMargin'],'glyphPx',x['glyphHeightPx'],'phone_pt',x['phonePtHeight']) for x in f['rows']])
    b.close()
