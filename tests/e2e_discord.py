"""Discord sign-in checks, against a small stand-in for Discord's API (no real Discord account needed).

Start the app with:
  OWNER_PASSWORD=test123 DB_PATH=/tmp/fh-d/test.db PORT=3100 DISCORD_CLIENT_ID=test-id DISCORD_CLIENT_SECRET=test-secret \
  DISCORD_API_BASE=http://127.0.0.1:3999/api DISCORD_AUTHORIZE_URL=http://127.0.0.1:3999/authorize npm start
Then run: DB=/tmp/fh-d/test.db python3 tests/e2e_discord.py
"""
import os, re, json, sys, sqlite3, threading, uuid, html as htmlmod
import urllib.request, urllib.error, urllib.parse, http.cookiejar
from http.server import BaseHTTPRequestHandler, HTTPServer

BASE = os.environ.get("BASE", "http://localhost:3100")
DB = os.environ.get("DB", "/tmp/fh-d/test.db")
results = []
def check(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f"  [{str(extra)[:300]}]" if extra and not cond else ""))

# ---- stand-in Discord ----
seen = {}
class Fake(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _json(self, code, obj):
        b = json.dumps(obj).encode(); self.send_response(code); self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(b)
    def do_POST(self):
        length = int(self.headers.get("Content-Length", 0))
        if self.path == "/api/users/@me/channels":
            if self.headers.get("Authorization") != "Bot bot-token": return self._json(401, {"message": "401: Unauthorized"})
            body = json.loads(self.rfile.read(length))
            seen.setdefault("dm_opened", []).append(body.get("recipient_id"))
            return self._json(200, {"id": "chan-" + str(body.get("recipient_id"))})
        if self.path.startswith("/api/channels/") and self.path.endswith("/messages"):
            raw = self.rfile.read(length)
            if "chan-999" in self.path: return self._json(403, {"code": 50007, "message": "Cannot send messages to this user"})
            seen.setdefault("messages", []).append({"path": self.path, "ctype": self.headers.get("Content-Type", ""), "raw": raw})
            return self._json(200, {"id": "m1"})
        if self.path != "/api/oauth2/token": return self._json(404, {})
        form = urllib.parse.parse_qs(self.rfile.read(length).decode())
        seen["token_form"] = {k: v[0] for k, v in form.items()}
        ok = form.get("client_secret") == ["test-secret"] and form.get("client_id") == ["test-id"] and form.get("grant_type") == ["authorization_code"] and form.get("code") == ["good"]
        return self._json(200, {"access_token": "tok123", "token_type": "Bearer"}) if ok else self._json(400, {"error": "invalid_grant"})
    def do_GET(self):
        if self.path == "/api/users/@me":
            if self.headers.get("Authorization") != "Bearer tok123": return self._json(401, {})
            return self._json(200, {"id": "123456789012345678", "username": "juan", "global_name": "Juan dela Cruz", "avatar": "abc123"})
        self._json(404, {})
srv = HTTPServer(("127.0.0.1", 3999), Fake); threading.Thread(target=srv.serve_forever, daemon=True).start()

# ---- helpers ----
def client():
    cj = http.cookiejar.CookieJar()
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *a, **k): return None
    return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj), NoRedirect), cj
def get(op, path):
    try:
        r = op.open(BASE + path); return r.status, r.read().decode(errors="replace"), {k.lower(): v for k, v in r.headers.items()}
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode(), {k.lower(): v for k, v in e.headers.items()}
def post(op, path, fields):
    b = "----x" + uuid.uuid4().hex
    body = b"".join(f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in fields) + f"--{b}--\r\n".encode()
    req = urllib.request.Request(BASE + path, data=body, method="POST", headers={"Content-Type": f"multipart/form-data; boundary={b}", "Accept": "text/html"})
    try:
        r = op.open(req); return r.status, r.read().decode(), {k.lower(): v for k, v in r.headers.items()}
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode(), {k.lower(): v for k, v in e.headers.items()}
def text(h): return re.sub(r"\s+", " ", htmlmod.unescape(re.sub(r"<[^>]+>", " ", h)))
def q(sql, *a):
    con = sqlite3.connect(DB); r = con.execute(sql, a).fetchall(); con.close(); return r
ACTIONS = {}
def load_actions(op, pages):
    srcs = set()
    for p in pages:
        _, h, _ = get(op, p); srcs |= set(re.findall(r'src="(/_next/static/chunks/[^"]+\.js)"', h))
    for s in srcs:
        _, js, _ = get(op, s)
        for aid, name in re.findall(r'createServerReference\)\("([0-9a-f]+)",[^"]*"([A-Za-z]+)"', js): ACTIONS[name] = aid
def act(op, path, name, fields, state=False):
    aid = ACTIONS[name]
    base = [("$ACTION_REF_1", ""), ("$ACTION_1:0", json.dumps({"id": aid, "bound": "$@1"}, separators=(",", ":"))), ("$ACTION_1:1", "[{}]"), ("$ACTION_KEY", "k0")] if state else [(f"$ACTION_ID_{aid}", "")]
    return post(op, path, base + list(fields.items()))
def signin(op, jar, code="good", tamper_state=False, error=None):
    s, h, hd = get(op, "/auth/discord?next=/order")
    loc = urllib.parse.urlparse(hd.get("location", ""))
    params = dict(urllib.parse.parse_qsl(loc.query))
    st = "wrong" if tamper_state else params.get("state", "")
    qs = {"error": error} if error else {"code": code, "state": st}
    s, h, hd = get(op, "/auth/discord/callback?" + urllib.parse.urlencode(qs))
    return params, hd.get("location", "")

from html.parser import HTMLParser
class Forms(HTMLParser):
    def __init__(self):
        super().__init__(); self.forms = []; self.cur = None
    def handle_starttag(self, tag, a):
        a = dict(a)
        if tag == "form": self.cur = {"fields": [], "names": []}; self.forms.append(self.cur)
        elif self.cur is not None and tag in ("input", "button") and a.get("name"):
            self.cur["names"].append(a["name"])
            if a.get("type") == "hidden": self.cur["fields"].append((a["name"], a.get("value") or ""))
    def handle_endtag(self, tag):
        if tag == "form": self.cur = None
def forms(h):
    p = Forms(); p.feed(h); return p.forms

owner, ojar = client()
s, h, _ = get(owner, "/owner/login")
f = [x for x in forms(h) if "password" in x["names"]][0]
post(owner, "/owner/login", f["fields"] + [("password", "test123")])
check("owner signs in", any(c.name == "owner_session" for c in ojar))
load_actions(owner, ["/order", "/owner", "/owner/menu"])
act(owner, "/owner/menu", "saveMenu", {"name": "Pork Adobo", "price": "120", "category": "Rice meals", "description": "", "available": "on"}, state=True)
dish = q("select id from menu_items where name='Pork Adobo'")[0][0]

# ---- guest ----
guest, gjar = client()
s, h, _ = get(guest, "/order")
check("menu offers Discord sign-in", 'data-testid="discord-signin"' in h and "Sign in with Discord" in text(h))
s, h, hd = act(guest, "/order", "placeOrder", {"customer_name": "Guest Ana", "phone": "", "order_type": "dine-in", "table_no": "", "note": "", "cart": json.dumps([{"id": dish, "qty": 1}])}, state=True)
check("guests can still order without signing in", q("select customer_id from orders where customer_name='Guest Ana'") == [(None,)])
s, h, _ = get(guest, "/order/mine")
check("My orders asks guests to sign in", "Sign in to see your orders" in text(h) and "Order as a guest" in text(h))

# ---- sign-in ----
juan, jjar = client()
params, loc = signin(juan, jjar)
check("sign-in sends the customer to Discord with the right details", params.get("client_id") == "test-id" and params.get("scope") == "identify" and params.get("response_type") == "code"
      and params.get("redirect_uri") == f"{BASE}/auth/discord/callback" and len(params.get("state", "")) >= 20, params)
check("Discord gets the secret only server to server, with the same redirect", seen.get("token_form", {}).get("redirect_uri") == f"{BASE}/auth/discord/callback")
check("good sign-in returns to the menu and signs in", loc.endswith("/order?signin=ok") and any(c.name == "customer_session" for c in jjar), loc)
check("customer saved with Discord name", q("select discord_id, username, display_name, avatar from customers") == [("123456789012345678", "juan", "Juan dela Cruz", "abc123")])
s, h, _ = get(juan, "/order"); t = text(h)
check("menu shows the signed-in customer", "Juan dela Cruz" in t and "My orders" in t and 'data-testid="discord-signin"' not in h, t[:300])
act(juan, "/order", "placeOrder", {"customer_name": "Juan", "phone": "", "order_type": "pickup", "table_no": "", "note": "", "cart": json.dumps([{"id": dish, "qty": 2}])}, state=True)
cid = q("select id from customers")[0][0]
check("signed-in orders are linked to the customer", q("select customer_id from orders where customer_name='Juan'") == [(cid,)])
s, h, _ = get(juan, "/order/mine"); t = text(h)
check("My orders lists the customer's orders only", 'data-testid="my-orders"' in h and "₱240.00" in t and re.search(r"@ ?juan on Discord", t) and "Guest Ana" not in t, t[:400])
s, h, _ = get(owner, "/owner"); t = text(h)
check("orders board marks Discord customers", re.search(r"Juan Pick up just now @ ?juan", t) and "Guest Ana" in t, t[:400])

# signing in again updates the same customer
signin(juan, jjar)
check("signing in again reuses the same customer", q("select count(*) from customers")[0][0] == 1)

# ---- safety ----
bad, bjar = client()
_, loc = signin(bad, bjar, tamper_state=True)
check("a wrong state is refused", "signin=failed" in loc and not any(c.name == "customer_session" for c in bjar), loc)
_, loc = signin(bad, bjar, code="bad")
check("a code Discord rejects is refused", "signin=failed" in loc and not any(c.name == "customer_session" for c in bjar), loc)
_, loc = signin(bad, bjar, error="access_denied")
check("pressing Cancel on Discord returns as a guest", "signin=cancelled" in loc and not any(c.name == "customer_session" for c in bjar), loc)
s, h, hd = get(bad, "/auth/discord?next=https://evil.example/steal")
s, h, hd2 = get(bad, "/auth/discord/callback?code=good&state=" + dict(urllib.parse.parse_qsl(urllib.parse.urlparse(hd["location"]).query))["state"])
check("sign-in never returns to another site", hd2.get("location", "").startswith(BASE + "/order?"), hd2.get("location"))
forged, fjar = client()
val = [c.value for c in jjar if c.name == "customer_session"][0]
parts = val.split("."); parts[0] = "999"
req = urllib.request.Request(BASE + "/order/mine", headers={"Cookie": "customer_session=" + ".".join(parts)})
t = text(urllib.request.urlopen(req).read().decode())
check("a changed sign-in cookie is not accepted", "Sign in to see your orders" in t)
req = urllib.request.Request(BASE + "/owner", headers={"Cookie": "owner_session=" + val})
check("a customer cookie can't open the owner pages", "NEXT_REDIRECT;replace;/owner/login" in urllib.request.urlopen(req).read().decode())

# ---- invoices on Discord ----
import base64
png = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNg+M9QDwADgQF/e4YFOgAAAABJRU5ErkJggg==")
s, h, _ = get(guest, "/order/" + q("select token from orders where customer_name='Juan'")[0][0])
check("no payment QR shows before the owner uploads one", 'data-testid="pay-by-qr"' not in h)
load_actions(owner, ["/owner/settings", "/owner"])
act(owner, "/owner/settings", "savePaymentSettings", {"payment_note": "GCash 0917 000 0000 · Aben", "qr_data": "data:image/png;base64," + base64.b64encode(png).decode()}, state=True)
check("owner uploads a payment QR and note", q("select type from shop_assets where key='payment_qr'") == [("image/png",)] and q("select value from settings where key='payment_note'") == [("GCash 0917 000 0000 · Aben",)])
act(guest, "/owner/settings", "savePaymentSettings", {"payment_note": "hacked", "remove_qr": "1"}, state=True)
check("signed-out visitor can't change the payment QR", q("select count(*) from shop_assets")[0][0] == 1 and q("select value from settings where key='payment_note'")[0][0].startswith("GCash"))
s, body, hd = get(guest, "/api/payment-qr?v=1")
check("payment QR picture is served", s == 200 and hd.get("content-type") == "image/png")
juan_tok = q("select token from orders where customer_name='Juan'")[0][0]
s, h, _ = get(guest, f"/order/{juan_tok}"); t = text(h)
check("customer's order page shows Pay by QR with the note and total", 'data-testid="pay-by-qr"' in h and "GCash 0917 000 0000" in t and "₱240.00" in t)
s, h, _ = get(owner, "/owner")
check("send-invoice button is hidden until the bot is set up", 'data-testid="send-invoice"' not in h)
print("NOTE: restart the app with DISCORD_BOT_TOKEN=bot-token for the bot checks")
# ---- sign out ----
s, h, _ = get(juan, "/order/mine")
so = [f for f in forms(h) if any(k.startswith("$ACTION_ID_") for k, _ in f["fields"])][0]
post(juan, "/order/mine", so["fields"])
s, h, _ = get(juan, "/order/mine")
check("sign out returns the customer to guest", "Sign in to see your orders" in text(h))

print(f"\n{sum(r for _, r in results)}/{len(results)} passed")
srv.shutdown()
sys.exit(0 if all(r for _, r in results) else 1)

