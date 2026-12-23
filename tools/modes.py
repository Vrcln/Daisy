from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]
    b=p.chromium.launch(args=args)
    # reduced motion
    c=b.new_context(viewport={'width':540,'height':960},reduced_motion='reduce'); pg=c.new_page()
    pg.goto('file:///home/claude/daisy143/index.html'); pg.wait_for_function('window.__daisy&&(window.__daisy.ready||window.__daisy.error)',timeout=120000)
    pg.wait_for_timeout(1500)
    print('reduced: paused class =',pg.evaluate('document.body.classList.contains("paused")'))
    pg.locator('#stage').screenshot(path='/tmp/claude-0/shots/reduced.png')
    pg.keyboard.press('Space'); pg.wait_for_timeout(600); print('after Space paused =',pg.evaluate('document.body.classList.contains("paused")'))
    pg.keyboard.press('Enter'); pg.wait_for_timeout(300); print('after Enter paused =',pg.evaluate('document.body.classList.contains("paused")'))
    pg.locator('#stage').click(); pg.wait_for_timeout(300); print('after tap paused =',pg.evaluate('document.body.classList.contains("paused")'))
    c.close()
    # normal autoplay advances & loops, then pause holds
    pg=b.new_page(viewport={'width':540,'height':960}); pg.goto('file:///home/claude/daisy143/index.html')
    pg.wait_for_function('window.__daisy&&window.__daisy.ready',timeout=120000)
    b.close()
    # no WebGL 2
    b=p.chromium.launch(args=["--disable-3d-apis","--disable-gpu"]); pg=b.new_page(viewport={'width':540,'height':960})
    pg.on('pageerror',lambda e:print('pageerror',e))
    pg.goto('file:///home/claude/daisy143/index.html'); pg.wait_for_function('window.__daisy&&(window.__daisy.ready||window.__daisy.error)',timeout=120000)
    print('no-webgl:',pg.evaluate('JSON.stringify({fb:window.__daisy.fallback,err:window.__daisy.error})'))
    pg.wait_for_timeout(500); pg.locator('#stage').screenshot(path='/tmp/claude-0/shots/fallback.png')
    b.close()
