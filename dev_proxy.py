#!/usr/bin/env python3
"""Vietinis testavimas: atskiras statinių failų serveris + API tarpininkas.
Viešam talpinimui naudoti Nginx ir Gunicorn, ne šį skriptą.
"""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from http.client import HTTPConnection
from pathlib import Path
from urllib.parse import urlsplit
import json

FRONTEND = Path(__file__).resolve().parent / "frontend"

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(FRONTEND), **kwargs)

    def list_directory(self, path):
        self.send_error(404)
        return None

    def is_api(self):
        return urlsplit(self.path).path.startswith("/api/")

    def proxy(self):
        if not self.is_api():
            self.send_error(405)
            return
        conn = HTTPConnection("127.0.0.1", 5000, timeout=30)
        try:
            length = int(self.headers.get("Content-Length", 0))
            if not 0 <= length <= 65536:
                self.send_error(413)
                return
            body = self.rfile.read(length) if length else None
            headers = {k: self.headers[k] for k in ("Content-Type", "Authorization", "Accept") if k in self.headers}
            conn.request(self.command, self.path[4:], body=body, headers=headers)
            res = conn.getresponse()
            data = res.read()
            self.send_response(res.status)
            for k, v in res.getheaders():
                if k.lower() in ("content-type", "www-authenticate", "location", "allow"):
                    self.send_header(k, v)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(data)
        except (OSError, ValueError) as e:
            data = json.dumps({"error": "Backend nepasiekiamas", "status": 502}).encode()
            self.send_response(502)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        finally:
            conn.close()

    def serve_frontend(self):
        path = urlsplit(self.path).path
        # History API: tiesiogiai atidarius hierarchijos URL, pateikti SPA HTML.
        if path in ("/users", "/dashboard") or path.startswith("/users/"):
            self.path = "/index.html"
        return super().do_HEAD() if self.command == "HEAD" else super().do_GET()

    def do_GET(self):
        self.proxy() if self.is_api() else self.serve_frontend()
    def do_HEAD(self):
        self.proxy() if self.is_api() else self.serve_frontend()
    do_POST = do_PUT = do_PATCH = do_DELETE = proxy

if __name__ == "__main__":
    print("Frontend: http://127.0.0.1:8080", flush=True)
    ThreadingHTTPServer(("127.0.0.1", 8080), Handler).serve_forever()
