"""Drives the built page in headless Chromium. Usage: python3 test.py '<json list of actions>'
Actions: ["eval", js] prints the result, ["wait", ms], ["shot", path]. BIG=1 / SMALL=1 change the viewport."""
import asyncio
import json
import os
import pathlib
import sys
import time

from playwright.async_api import async_playwright

THREE_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js'
THREE_LOCAL = pathlib.Path('node_modules/three/build/three.min.js').read_bytes()
PAGE = pathlib.Path('dist/index.html').resolve().as_uri()
VIEWPORT = {'width': 1600, 'height': 1000} if os.environ.get('BIG') else {'width': 320, 'height': 200} if os.environ.get('SMALL') else {'width': 960, 'height': 600}


async def main(actions):
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        page = await browser.new_page(viewport=VIEWPORT)
        page.on('console', lambda message: message.type == 'error' and print('[error]', message.text))
        page.on('pageerror', lambda error: print('[pageerror]', error))
        await page.route(THREE_CDN, lambda route: route.fulfill(body=THREE_LOCAL, content_type='application/javascript'))
        started = time.time()
        await page.goto(PAGE)
        while not await page.evaluate('Boolean(window.tessera && window.tessera.start)'):
            if time.time() - started > 120:
                raise TimeoutError('the game never finished booting')
            await page.wait_for_timeout(500)
        print(f'ready after {time.time() - started:.1f}s')
        for action in actions:
            if action[0] == 'eval':
                result = await page.evaluate(action[1])
                print('eval', action[1][:60].replace('\n', ' '), '->', json.dumps(result)[:800] if result is not None else None)
            elif action[0] == 'wait':
                await page.wait_for_timeout(action[1])
            elif action[0] == 'shot':
                await page.screenshot(path=action[1])
                print('shot', action[1])
        await browser.close()


asyncio.run(main(json.loads(sys.argv[1])))
