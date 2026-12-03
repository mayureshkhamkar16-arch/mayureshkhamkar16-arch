from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
HTML = ROOT / "build" / "profile.html"
OUT = ROOT / "assets" / "profile-preview.png"

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1440, "height": 1200}, device_scale_factor=2)
    page.goto(HTML.as_uri(), wait_until="networkidle")
    page.screenshot(path=str(OUT), full_page=True)
    browser.close()

print(f"Rendered: {OUT}")
