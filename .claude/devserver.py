# Server statico per provare il gioco in locale, come `python -m http.server`, ma che dice al
# browser di non tenere copie dei file: così ogni ricarica usa sempre i file appena modificati
# (con http.server Chrome a volte tiene per qualche minuto i moduli JS vecchi).
# Uso: python .claude/devserver.py 8000
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
root = Path(__file__).resolve().parent.parent
handler = partial(NoCacheHandler, directory=str(root))
ThreadingHTTPServer(('127.0.0.1', port), handler).serve_forever()
