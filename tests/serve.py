"""Serves dist/ for the browser tests (playwright.config.ts).

Python's `http.server` queues only 5 pending connections, and the tests open many
at once in parallel, so it sometimes reset one (ECONNRESET). This is the same
server with a deeper queue.

    python3 tests/serve.py PORT DIRECTORY
"""
import functools
import http.server
import sys


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128
    daemon_threads = True


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


port, directory = int(sys.argv[1]), sys.argv[2]
handler = functools.partial(Quiet, directory=directory)
Server(("127.0.0.1", port), handler).serve_forever()
