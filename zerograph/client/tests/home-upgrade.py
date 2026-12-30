"""Simulate the old PWA serving a cached homepage during a service worker update."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
import os

current = Path(__file__).resolve().parents[2] / "public/sw.js"
old = """
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', event => {
  if (event.request.mode === 'navigate') event.respondWith(new Response("Cached homepage"))
})
"""

class Server(BaseHTTPRequestHandler):
    def do_GET(self):
        script = self.path == "/sw.js"
        text = "Current homepage"
        if script:
            text = current.read_text() if self.server.upgraded else old
        self.send_response(200)
        self.send_header("Content-Type", "text/javascript" if script else "text/html")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(text.encode())

with ThreadingHTTPServer(("127.0.0.1", 0), Server) as http, sync_playwright() as pw:
    http.upgraded = False
    Thread(target=http.serve_forever, daemon=True).start()
    b = pw.chromium.launch(executable_path=os.getenv("CHROME_PATH", "/usr/bin/chromium"))
    context = b.new_context()
    page = context.new_page()
    origin = "http://127.0.0.1:" + str(http.server_port)
    page.goto(origin + "/?campaign=demo#estimate")
    page.evaluate("""async () => {
        localStorage.setItem('inventory', 'preserved')
        await navigator.serviceWorker.register('/sw.js')
        await navigator.serviceWorker.ready
    }""")
    page.reload()
    assert page.inner_text("body") == "Cached homepage"
    workspace = context.new_page()
    workspace.goto(origin + "/calculator")
    workspace.evaluate("document.body.innerText = 'Unsaved activity'")
    http.upgraded = True
    workspace.evaluate("async () => (await navigator.serviceWorker.ready).update()")
    page.get_by_text("Current homepage").wait_for(timeout=8000)
    assert page.url.endswith("/?campaign=demo#estimate")
    assert page.evaluate("localStorage.getItem('inventory')") == "preserved"
    assert workspace.inner_text("body") == "Unsaved activity"
    b.close()
    http.shutdown()
    print("Homepage refreshed, active calculator tab and local storage preserved")
