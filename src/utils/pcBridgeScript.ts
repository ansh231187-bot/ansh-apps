/**
 * Generates a standalone Windows/PC LAN companion script (Python 3 stdlib only, zero pip deps).
 * Enforces explicit shared-folder selection and a session pairing token — no mandatory cloud server.
 */
export function generateWindowsBridgeScript(pairingToken: string, port = 8765): string {
  return `#!/usr/bin/env python3
"""
OBSIDIAN X — Windows / PC Bridge Companion (by ANSH APPS)
Zero external dependencies (uses Python 3 standard library only).

Usage:
  python netbank_pc_bridge.py

Shares ONLY the folder you choose (defaults to ./netbank_shared) on your local Wi-Fi
with pairing token authentication.
"""
import html
import http.server
import os
import secrets
import socket
import urllib.parse

TOKEN = os.environ.get("NETBANK_PAIR_TOKEN", "${pairingToken}")
PORT = int(os.environ.get("NETBANK_BRIDGE_PORT", "${port}"))
SHARED_DIR = os.path.abspath(os.environ.get("NETBANK_SHARED_DIR", "./netbank_shared"))
os.makedirs(SHARED_DIR, exist_ok=True)


def local_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


class BridgeHandler(http.server.BaseHTTPRequestHandler):
    def _authorized(self):
        parsed = urllib.parse.urlparse(self.path)
        qs = urllib.parse.parse_qs(parsed.query)
        header_tok = self.headers.get("X-NetBank-Token", "")
        query_tok = qs.get("token", [""])[0]
        return secrets.compare_digest(header_tok or query_tok, TOKEN)

    def do_GET(self):
        if not self._authorized():
            self.send_response(401)
            self.end_headers()
            self.wfile.write(b"Unauthorized: provide pairing token")
            return
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/files":
            names = [n for n in os.listdir(SHARED_DIR) if os.path.isfile(os.path.join(SHARED_DIR, n))]
            items = "".join(
                f'<li><a href="/download?token={urllib.parse.quote(TOKEN)}&name={urllib.parse.quote(n)}">{html.escape(n)}</a></li>'
                for n in names
            )
            body = f"<html><body><h2>OBSIDIAN X PC Bridge</h2><p>Folder: {html.escape(SHARED_DIR)}</p><ul>{items}</ul></body></html>"
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write(body.encode("utf-8"))
            return
        if parsed.path == "/download":
            qs = urllib.parse.parse_qs(parsed.query)
            name = os.path.basename(qs.get("name", [""])[0])
            target = os.path.join(SHARED_DIR, name)
            if not name or not os.path.isfile(target):
                self.send_response(404)
                self.end_headers()
                return
            self.send_response(200)
            self.send_header("Content-Disposition", f'attachment; filename="{name}"')
            self.end_headers()
            with open(target, "rb") as f:
                self.wfile.write(f.read())
            return
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(b'{"ok":true,"service":"netbank-x-pc-bridge"}')


if __name__ == "__main__":
    ip = local_ip()
    print(f"OBSIDIAN X PC Bridge listening at http://{ip}:{PORT}/files?token={TOKEN}")
    print(f"Shared folder (explicitly scoped): {SHARED_DIR}")
    http.server.HTTPServer(("0.0.0.0", PORT), BridgeHandler).serve_forever()
`;
}
