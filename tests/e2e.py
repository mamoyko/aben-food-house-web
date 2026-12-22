import re, json, sys, subprocess, sqlite3, html as htmlmod
import urllib.request, urllib.parse, http.cookiejar, uuid
from html.parser import HTMLParser

BASE = "http://localhost:3100"
import os
DB = os.environ.get("DB", "/tmp/fh-test/test.db")
results = []
def check(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f"  [{extra}]" if extra and not cond else ""))

class Forms(HTMLParser):
    def __init__(self):
        super().__init__(); self.forms = []; self.cur = None
    def handle_starttag(self, tag, a):
        a = dict(a)
        if tag == "form": self.cur = {"fields": {}, "names": []}; self.forms.append(self.cur)
        elif self.cur is not None and tag in ("input", "textarea", "button", "select") and a.get("name"):
            self.cur["names"].append(a["name"])
            if tag == "input" and a.get("type") in ("hidden",):
                self.cur["fields"][a["name"]] = a.get("value") or ""
    def handle_endtag(self, tag):
        if tag == "form": self.cur = None

def make_client():
    cj = http.cookiejar.CookieJar()
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *a, **k): return None
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj), NoRedirect)
    return op, cj

def get(op, path):
    try:
        r = op.open(BASE + path); return r.status, r.read().decode(), dict(r.headers)
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode(), dict(e.headers)

def post(op, path, fields):
    b = "----x" + uuid.uuid4().hex
    body = b"".join(f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in fields)
    body += f"--{b}--\r\n".encode()
    req = urllib.request.Request(BASE + path, data=body, method="POST", headers={"Content-Type": f"multipart/form-data; boundary={b}", "Accept": "text/html"})
    try:
        r = op.open(req); return r.status, r.read().decode(), dict(r.headers)
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode(), dict(e.headers)

def forms(htmltext):
    p = Forms(); p.feed(htmltext); return p.forms

def find_form(htmltext, must_name=None, hidden=None):
    for f in forms(htmltext):
        if must_name and must_name not in f["names"]: continue
        if hidden and any(f["fields"].get(k) != v for k, v in hidden.items()): continue
        return f
    return None

def submit(op, path, form, extra):
    fields = [(k, v) for k, v in form["fields"].items() if k not in dict(extra)]
    fields += list(extra.items())
    return post(op, path, fields)

def text(h): return re.sub(r"\s+", " ", htmlmod.unescape(re.sub(r"<[^>]+>", " ", h)))

owner, ojar = make_client()
cust, _ = make_client()

# 1. owner pages are protected
s, h, _ = get(cust, "/owner")
check("orders page redirects to sign-in when signed out", "NEXT_REDIRECT;replace;/owner/login" in h)

# 2. login
s, h, _ = get(owner, "/owner/login")
f = find_form(h, "password")
s, h, hd = submit(owner, "/owner/login", f, {"password": "wrong"})
check("wrong password is refused", "Wrong password" in h and not any(c.name == "owner_session" for c in ojar))
s, h, _ = get(owner, "/owner/login"); f = find_form(h, "password")
s, h, hd = submit(owner, "/owner/login", f, {"password": "test123"})
check("right password signs in", any(c.name == "owner_session" for c in ojar), s)
s, h, _ = get(owner, "/owner")
check("orders page opens when signed in", "No open orders" in h)

# 3. add menu items
items = [("Pork Adobo", "120", "Rice meals"), ("Chicken Inasal", "150.50", "Rice meals"), ("Iced Tea", "35", "Drinks"), ("Halo-halo", "90", "Desserts")]
for name, price, cat in items:
    s, h, _ = get(owner, "/owner/menu"); f = find_form(h, "name")
    s, h, _ = submit(owner, "/owner/menu", f, {"name": name, "price": price, "category": cat, "description": "", "available": "on"})
s, h, _ = get(owner, "/owner/menu")
t = text(h)
check("menu shows the 4 added items with prices", all(n in t for n, *_ in items) and "₱150.50" in t, t[:300])
ids = {r[1]: r[0] for r in sqlite3.connect(DB).execute("select id,name from menu_items")}

# bad price is refused
f = find_form(h, "name")
s, h2, _ = submit(owner, "/owner/menu", f, {"name": "Bad", "price": "abc", "category": "", "description": ""})
check("invalid price is refused", "Enter a valid price" in h2)

# edit an item: price of Iced Tea -> 40
s, h, _ = get(owner, f"/owner/menu?edit={ids['Iced Tea']}"); f = find_form(h, "name")
s, h, _ = submit(owner, f"/owner/menu?edit={ids['Iced Tea']}", f, {"name": "Iced Tea", "price": "40", "category": "Drinks", "description": "Bottomless? no", "available": "on"})
check("editing an item saves the new price", sqlite3.connect(DB).execute("select price_cents from menu_items where name='Iced Tea'").fetchone()[0] == 4000)

# mark Halo-halo sold out
s, h, _ = get(owner, "/owner/menu"); f = find_form(h, hidden={"id": str(ids["Halo-halo"]), "available": "0"})
s, h, _ = submit(owner, "/owner/menu", f, {})
s, h, _ = get(cust, "/order"); t = text(h)
check("sold-out item is hidden from customers", "Pork Adobo" in t and "Halo-halo" not in t, t[:300])

# 4. QR code
s, h, _ = get(owner, "/owner/qr")
m = re.search(r'href="(data:image/png;base64,[^"]+)"', h)
decoded = subprocess.run(["node", "qrdecode.js"], input=m.group(1) if m else "", capture_output=True, text=True).stdout.strip()
check("QR code decodes to the ordering page", decoded == "http://localhost:3100/order", decoded)
check("QR page also shows an SVG code", "<svg" in h)

# 5. customer places an order
def place(name, lines, **kw):
    s, h, _ = get(cust, "/order"); f = find_form(h, "customer_name") or forms(h)[0]
    fields = {"customer_name": name, "phone": kw.get("phone", ""), "order_type": kw.get("order_type", "dine-in"), "table_no": kw.get("table_no", ""), "note": kw.get("note", ""), "cart": json.dumps(lines)}
    return submit(cust, "/order", f, fields)

s, h, hd = place("Maria", [{"id": ids["Pork Adobo"], "qty": 2}, {"id": ids["Iced Tea"], "qty": 1}], table_no="5", note="less salt", phone="09171234567")
loc = hd.get("Location") or hd.get("location") or ""
m = re.search(r"/order/([A-Za-z0-9_-]+)", loc + h)
check("placing an order goes to its status page", s in (303, 302, 307) and m, f"{s} {loc}")
token = m.group(1) if m else ""
s, h, _ = get(cust, f"/order/{token}"); t = text(h)
check("customer sees order status, items and cash total", "We received your order" in t and "2 × Pork Adobo" in t and "₱280.00" in t, t[:400])

# price tampering: client-sent price is ignored
s, h, hd = place("Tamper", [{"id": ids["Chicken Inasal"], "qty": 1, "price_cents": 1}])
tot = sqlite3.connect(DB).execute("select total_cents from orders where customer_name='Tamper'").fetchone()[0]
check("prices come from the menu, not the customer", tot == 15050, tot)
# sold-out item cannot be ordered
s, h, hd = place("Sneaky", [{"id": ids["Halo-halo"], "qty": 1}])
check("sold-out item cannot be ordered", "no longer available" in h and not sqlite3.connect(DB).execute("select 1 from orders where customer_name='Sneaky'").fetchone())
s, h, hd = place("", [{"id": ids["Iced Tea"], "qty": 1}])
check("name is required", "Please enter your name" in h)

# 6. owner sees and moves the order
s, h, _ = get(owner, "/owner"); t = text(h)
check("owner sees the new orders with name, table, note", "Maria" in t and "table 5" in t and "less salt" in t and "09171234567" in t and "Tamper" in t, t[:500])
maria_id = sqlite3.connect(DB).execute("select id from orders where customer_name='Maria'").fetchone()[0]
# signed-out customer cannot change status
s, h, _ = get(owner, "/owner"); f = find_form(h, hidden={"id": str(maria_id), "status": "preparing"})
submit(cust, "/owner", f, {})
st = sqlite3.connect(DB).execute("select status from orders where id=?", (maria_id,)).fetchone()[0]
check("signed-out visitor cannot change an order", st == "new", st)
for nxt in ["preparing", "ready", "completed"]:
    s, h, _ = get(owner, "/owner"); f = find_form(h, hidden={"id": str(maria_id), "status": nxt})
    if f: submit(owner, "/owner", f, {})
    if nxt == "ready":
        s, ch, _ = get(cust, f"/order/{token}")
        check("customer sees Ready status", "Your order is ready" in text(ch))
st = sqlite3.connect(DB).execute("select status, completed_at from orders where id=?", (maria_id,)).fetchone()
check("order moves new → preparing → ready → paid", st[0] == "completed" and st[1], st)
s, h, _ = get(cust, f"/order/{token}")
check("customer sees Paid & done", "Paid & done" in text(h))

# cancel Tamper order, place one more and leave it open
tamper_id = sqlite3.connect(DB).execute("select id from orders where customer_name='Tamper'").fetchone()[0]
s, h, _ = get(owner, "/owner"); f = find_form(h, hidden={"id": str(tamper_id), "status": "cancelled"}); submit(owner, "/owner", f, {})
place("Jun", [{"id": ids["Chicken Inasal"], "qty": 2}], order_type="pickup")
s, h, _ = get(owner, "/owner"); t = text(h)
check("open list keeps only unpaid, uncancelled orders", "Jun" in t and "Pick up" in t and "Maria" not in t and "Tamper" not in t, t[:300])

# 7. reports: today
s, h, _ = get(owner, "/owner/reports"); t = re.sub(r"\s+", " ", text(h))
check("today card shows ₱280 cash and ₱301 still open", re.search(r"Today ₱280\.00 1 paid orders · ₱301\.00 still open", t), t[:400])
check("best sellers lists Pork Adobo", "2 × Pork Adobo" in t)

# backdated paid orders to test week/month grouping in Manila time
con = sqlite3.connect(DB)
def back(utc, cents, name):
    cur = con.execute("insert into orders (token, customer_name, total_cents, status, created_at, completed_at) values (?,?,?,?,?,?)", (uuid.uuid4().hex, name, cents, "completed", utc, utc))
    con.execute("insert into order_items (order_id, name, price_cents, qty) values (?,?,?,1)", (cur.lastrowid, "Test", cents))
back("2026-12-20T15:30:00.000Z", 10000, "SunLate")   # Sun Dec 20, 11:30 PM Manila -> week of Dec 14
back("2026-12-20T16:30:00.000Z", 20000, "MonEarly")  # Mon Dec 21, 12:30 AM Manila -> week of Dec 21
back("2026-11-30T16:30:00.000Z", 40000, "DecFirst")  # Tue Dec 1, 12:30 AM Manila -> December, week of Nov 30
back("2026-11-30T15:30:00.000Z", 80000, "NovLast")   # Mon Nov 30, 11:30 PM Manila -> November, week of Nov 30
con.commit()

def rows(by):
    s, h, _ = get(owner, f"/owner/reports?by={by}")
    out = {}
    for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", h, re.S):
        cells = [re.sub(r"\s+", " ", text(c)).strip() for c in re.findall(r"<td[^>]*>(.*?)</td>", tr, re.S)]
        if len(cells) >= 3: out[cells[0]] = cells
    return out, h

d, _ = rows("day")
check("daily: Dec 20 = ₱100, Dec 21 = ₱200, Dec 22 = ₱280", d.get("Sun, Dec 20, 2026", [0,0,""])[2] == "₱100.00" and d.get("Mon, Dec 21, 2026", [0,0,""])[2] == "₱200.00" and d.get("Tue, Dec 22, 2026", [0,0,""])[2] == "₱280.00", d)
w, _ = rows("week")
check("weekly: Dec 21–27 = ₱480, Dec 14–20 = ₱100, Nov 30–Dec 6 = ₱1,200", w.get("Dec 21 – Dec 27, 2026", [0,0,""])[2] == "₱480.00" and w.get("Dec 14 – Dec 20, 2026", [0,0,""])[2] == "₱100.00" and w.get("Nov 30 – Dec 6, 2026", [0,0,""])[2] == "₱1,200.00", w)
mo, mh = rows("month")
check("monthly: Dec = ₱980, Nov = ₱800", mo.get("December 2026", [0,0,""])[2] == "₱980.00" and mo.get("November 2026", [0,0,""])[2] == "₱800.00", mo)
check("monthly total shown = ₱1,780", re.search(r'data-testid="total-cash"[^>]*>₱1,780\.00', mh))
s, h, _ = get(owner, "/owner/reports"); t = re.sub(r"\s+", " ", text(h))
check("this week card = ₱480, this month card = ₱980", "This week ₱480.00" in t and "This month ₱980.00" in t, t[:400])

# 8. sign out
s, h, _ = get(owner, "/owner"); f = find_form(h, hidden=None) 
lf = [x for x in forms(h) if not x["fields"].get("id")][0]
submit(owner, "/owner", lf, {})
s, h, _ = get(owner, "/owner")
check("sign out works", "NEXT_REDIRECT;replace;/owner/login" in h)

print(f"\n{sum(r for _, r in results)}/{len(results)} passed")
sys.exit(0 if all(r for _, r in results) else 1)
