from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 1320, "height": 1400}, device_scale_factor=2)
    pg.goto("file:///home/claude/build/profile.html")
    pg.wait_for_timeout(1500)
    pg.locator("#hero").screenshot(path="/home/claude/assets/hero.png")
    pg.locator("#stack").screenshot(path="/home/claude/assets/stack.png")
    b.close()
print("rendered")
