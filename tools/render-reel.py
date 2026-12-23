#!/usr/bin/env python3
"""Offline export: renders every frame at 1080x1920 / 30 fps (deterministic, no real-time needed) and muxes the score.
   pip install playwright && playwright install chromium ; needs ffmpeg.
   python3 tools/render-reel.py [out.mp4] [first_frame last_frame]"""
import sys, os, base64, subprocess
from playwright.sync_api import sync_playwright
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'daisy-143-reel.mp4')
f0, f1 = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (0, 840)
ff = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'image2pipe', '-framerate', '30', '-i', '-',
    '-i', os.path.join(root, 'audio', 'daisy-143.wav'), '-map', '0:v', '-map', '1:a', '-frames:v', str(f1 - f0),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '256k', '-shortest', out], stdin=subprocess.PIPE)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 540, 'height': 960})
    pg.goto('file://' + os.path.join(root, 'index.html') + '?t=0')
    pg.wait_for_function('window.__daisy&&(window.__daisy.ready||window.__daisy.error)', timeout=180000)
    for n in range(f0, f1):
        t = n / 30.0
        fade = max(0, 1 - t / 0.3, 1 - (28 - t) / 0.3)
        data = pg.evaluate('(a)=>{window.__daisy.renderAt(a[0],{fade:a[1]});return document.getElementById("stage").toDataURL("image/png").split(",")[1]}', [t, fade])
        ff.stdin.write(base64.b64decode(data))
        if n % 30 == 0: print('frame', n, flush=True)
    b.close()
ff.stdin.close(); ff.wait(); print('wrote', out)
