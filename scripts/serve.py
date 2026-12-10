#!/usr/bin/env python3
"""Serve the JumperSmith WebUI on localhost.

Usage:
    python scripts/serve.py [port]
    py -3 scripts/serve.py 8080
"""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
WEBUI = ROOT / "webui"


def main() -> int:
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    if not WEBUI.exists():
        print(f"webui not found: {WEBUI}", file=sys.stderr)
        return 1
    handler = partial(SimpleHTTPRequestHandler, directory=str(WEBUI))
    server = ThreadingHTTPServer(("127.0.0.1", port), handler)
    print(f"JumperSmith WebUI: http://localhost:{port}")
    print("Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nbye")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
