"""One call to the Explorer's automation server (the local preview started with --mcp)."""
import json, urllib.request

URL = 'http://127.0.0.1:8123/unity-explorer-mcp'


def call(name, args=None):
    body = json.dumps({'jsonrpc': '2.0', 'id': 1, 'method': 'tools/call', 'params': {'name': name, 'arguments': args or {}}}).encode()
    req = urllib.request.Request(URL, data=body, headers={'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream'})
    text = urllib.request.urlopen(req, timeout=60).read().decode()
    if text.startswith('event') or text.startswith('data'):
        text = [l[5:] for l in text.splitlines() if l.startswith('data:')][-1]
    return json.loads(text)['result']['content']
