import json
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--autoplay-policy=no-user-gesture-required"])
    pg=b.new_page(viewport={'width':540,'height':960})
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.goto('file:///home/claude/daisy143/index.html')
    pg.wait_for_function('window.__daisy&&window.__daisy.ready',timeout=120000)
    pg.evaluate('window.__daisy.seek(27.7)')                      # let the film run into its natural end
    pg.wait_for_function('window.__daisy.view().state==="explore"',timeout=60000)
    print('film ended -> state', pg.evaluate('window.__daisy.view().state'))
    pg.wait_for_timeout(1500)
    print('hint shown:', pg.evaluate('document.getElementById("hint").classList.contains("show")'), '| pill:', pg.evaluate('document.getElementById("sound").dataset.state'))
    out='/tmp/claude-0/shots2'
    pg.locator('#stage').screenshot(path=out+'/x_home.png')
    box=pg.locator('#stage').bounding_box(); cx=box['x']+box['width']/2; cy=box['y']+box['height']/2
    v0=pg.evaluate('window.__daisy.view().tgt')
    pg.mouse.move(cx,cy); pg.mouse.down(); pg.mouse.move(cx+120,cy-90,steps=8); pg.mouse.up(); pg.wait_for_timeout(900)
    v1=pg.evaluate('window.__daisy.view().tgt'); print('orbit  az %.2f->%.2f el %.2f->%.2f'%(v0['az'],v1['az'],v0['el'],v1['el']))
    pg.locator('#stage').screenshot(path=out+'/x_orbit.png')
    pg.mouse.wheel(0,-600); pg.wait_for_timeout(900); v2=pg.evaluate('window.__daisy.view().tgt'); print('zoom   d %.2f->%.2f'%(v1['d'],v2['d']))
    pg.mouse.move(cx,cy); pg.mouse.down(button='right'); pg.mouse.move(cx+60,cy+60,steps=6); pg.mouse.up(button='right'); pg.wait_for_timeout(600)
    v3=pg.evaluate('window.__daisy.view().tgt'); print('pan    T',[round(x,2) for x in v2['T']],'->',[round(x,2) for x in v3['T']])
    pg.mouse.dblclick(cx,cy); pg.wait_for_timeout(2200); print('dblclick -> nameOn',pg.evaluate('window.__daisy.view().nameOn'))
    pg.locator('#stage').screenshot(path=out+'/x_name.png')
    pg.mouse.dblclick(cx,cy); pg.wait_for_timeout(2200); print('dblclick again -> nameOn',pg.evaluate('window.__daisy.view().nameOn'),'d',round(pg.evaluate('window.__daisy.view().cur.d'),2))
    pg.keyboard.press('Space'); pg.wait_for_timeout(500); print('Space in explore -> state',pg.evaluate('window.__daisy.view().state'))
    pg.wait_for_timeout(800); print('errors:',errs[:5])
    b.close()
