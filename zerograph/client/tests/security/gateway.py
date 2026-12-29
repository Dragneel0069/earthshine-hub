"""Loopback-only gateway for local GoTrue and PostgREST. No request logging."""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from http.client import HTTPConnection


class Gateway(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def forward(self):
        origin = self.headers.get("Origin")
        if origin and origin not in (
            "http://127.0.0.1:58420",
            "http://127.0.0.1:58421",
        ):
            return self.send_error(403)
        if self.path.startswith("/auth/v1/"):
            port = 58999
        elif self.path == "/functions/v1/issue-inventory":
            port = 58423
        elif self.path.startswith("/rest/v1/"):
            port = 58422
        else:
            return self.send_error(404)
        body = b""
        if self.command == "OPTIONS":
            self.send_response(200)
        else:
            c = HTTPConnection("127.0.0.1", port, timeout=12)
            headers = {
                k: v
                for k, v in self.headers.items()
                if k.lower() not in ["connection", "host", "accept-encoding", "origin"]
            }
            # Chromium typically sends lowercase header names. The local public
            # key belongs to the gateway and is not a PostgREST session JWT.
            for name in list(headers):
                if (
                    name.lower() == "authorization"
                    and headers[name] == "Bearer sb_publishable_localfixture"
                ):
                    del headers[name]
            c.request(
                self.command,
                "/" if port == 58423 else self.path[8:],
                self.rfile.read(int(self.headers.get("Content-Length", "0"))),
                headers,
            )
            r = c.getresponse()
            self.send_response(r.status)
            for name in (
                "Location",
                "Content-Type",
                "Content-Range",
                "Preference-Applied",
                "Retry-After",
            ):
                if r.getheader(name):
                    self.send_header(name, r.getheader(name))
            body = r.read()
            c.close()
        self.send_header("Access-Control-Allow-Origin", "http://127.0.0.1:58420")
        self.send_header(
            "Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, PUT, OPTIONS"
        )
        self.send_header(
            "Access-Control-Allow-Headers",
            self.headers.get("Access-Control-Request-Headers", "*"),
        )
        self.send_header("Access-Control-Expose-Headers", "content-range")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass  # The browser navigated away before reading this response.

    do_POST = do_GET = do_PATCH = do_DELETE = do_PUT = do_OPTIONS = forward


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 58421), Gateway).serve_forever()
