"""End-to-end checks over HTTP against a running production build.

Start the app:  OWNER_PASSWORD=test123 DB_PATH=/tmp/fh-test/test.db PORT=3100 npm start
Then run:       DB=/tmp/fh-test/test.db python3 tests/e2e.py   (needs `npm i jsqr pngjs` beside qrdecode.js)
"""
import os, re, json, sys, subprocess, sqlite3, base64, html as htmlmod
import urllib.request, urllib.error, http.cookiejar, uuid
from html.parser import HTMLParser

BASE = os.environ.get("BASE", "http://localhost:3100")
DB = os.environ.get("DB", "/tmp/fh-test/test.db")
HERE = os.path.dirname(os.path.abspath(__file__))
results = []

def check(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f"  [{str(extra)[:300]}]" if extra and not cond else ""))

class Forms(HTMLParser):
    def __init__(self):
        super().__init__(); self.forms = []; self.cur = None
    def handle_starttag(self, tag, a):
        a = dict(a)
        if tag == "form": self.cur = {"fields": {}, "names": []}; self.forms.append(self.cur)
        elif self.cur is not None and tag in ("input", "textarea", "button", "select") and a.get("name"):
            self.cur["names"].append(a["name"])
            if tag == "input" and a.get("type") == "hidden":
                self.cur["fields"][a["name"]] = a.get("value") or ""
    def handle_endtag(self, tag):
        if tag == "form": self.cur = None

def client():
    cj = http.cookiejar.CookieJar()
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *a, **k): return None
    return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj), NoRedirect), cj

def get(op, path, raw=False):
    try:
        r = op.open(BASE + path); b = r.read(); return r.status, (b if raw else b.decode()), dict(r.headers)
    except urllib.error.HTTPError as e:
        b = e.read(); return e.code, (b if raw else b.decode()), dict(e.headers)

def post(op, path, fields):
    b = "----x" + uuid.uuid4().hex
    body = b"".join(f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in fields)
    body += f"--{b}--\r\n".encode()
    req = urllib.request.Request(BASE + path, data=body, method="POST", headers={"Content-Type": f"multipart/form-data; boundary={b}", "Accept": "text/html"})
    try:
        r = op.open(req); return r.status, r.read().decode(), dict(r.headers)
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode(), dict(e.headers)

def forms(h):
    p = Forms(); p.feed(h); return p.forms

def text(h): return re.sub(r"\s+", " ", htmlmod.unescape(re.sub(r"<[^>]+>", " ", h)))
def q(sql, *a):
    con = sqlite3.connect(DB); r = con.execute(sql, a).fetchall(); con.close(); return r

# Server action ids are read from the app's own client scripts, then called the way a browser
# without JavaScript would post a form (no browser is available in this test setup).
ACTIONS = {}
def load_actions(op, pages):
    srcs = set()
    for p in pages:
        _, h, _ = get(op, p)
        srcs |= set(re.findall(r'src="(/_next/static/chunks/[^"]+\.js)"', h))
    for s in srcs:
        _, js, _ = get(op, s)
        for name_id in re.findall(r'createServerReference\)\("([0-9a-f]+)",[^"]*"([A-Za-z]+)"', js):
            ACTIONS[name_id[1]] = name_id[0]

def act(op, path, name, fields, state=False):
    aid = ACTIONS[name]
    if state:  # useActionState(action) => action(prevState, formData)
        base = [("$ACTION_REF_1", ""), ("$ACTION_1:0", json.dumps({"id": aid, "bound": "$@1"}, separators=(",", ":"))), ("$ACTION_1:1", "[{}]"), ("$ACTION_KEY", "k0")]
    else:
        base = [(f"$ACTION_ID_{aid}", "")]
    return post(op, path, base + list(fields.items()))

owner, ojar = client()
cust, _ = client()

# ---------- basics ----------
s, h, _ = get(cust, "/api/health"); check("health check answers ok", s == 200 and '"ok":true' in h)
s, h, _ = get(cust, "/owner")
check("orders page sends signed-out visitors to sign-in", "NEXT_REDIRECT;replace;/owner/login" in h)
s, h, _ = get(cust, "/owner/reports/export")
check("sales download needs sign-in", s == 401)
s, h, _ = get(cust, "/order/not-a-real-order")
check("unknown order link shows not found", "couldn" in text(h).lower() and "find that page" in text(h).lower(), s)

# ---------- sign-in ----------
s, h, _ = get(owner, "/owner/login"); f = [x for x in forms(h) if "password" in x["names"]][0]
s, h, hd = post(owner, "/owner/login", list(f["fields"].items()) + [("password", "wrong")])
check("wrong password is refused", "Wrong password" in h and not any(c.name == "owner_session" for c in ojar))
s, h, _ = get(owner, "/owner/login"); f = [x for x in forms(h) if "password" in x["names"]][0]
s, h, hd = post(owner, "/owner/login", list(f["fields"].items()) + [("password", "test123")])
check("right password signs in", any(c.name == "owner_session" for c in ojar), s)
s, h, _ = get(owner, "/owner")
check("orders board opens when signed in", "No new orders yet" in text(h), text(h)[:300])
load_actions(owner, ["/order", "/owner", "/owner/menu", "/owner/settings"])
check("found the app's actions", {"placeOrder", "saveMenu", "toggleAvailable", "updateOrderStatus", "saveShop", "setAcceptingOrders", "removeMenuItem"} <= set(ACTIONS), ACTIONS)

# ---------- shop settings ----------
act(owner, "/owner/settings", "saveShop", {"shop_name": "Aben Foodhouse Test", "tagline": "Masarap, mura, malinis"}, state=True)
s, h, _ = get(cust, "/order")
check("shop name and tagline show on the menu", "Aben Foodhouse Test" in text(h) and "Masarap, mura, malinis" in text(h))
act(cust, "/owner/settings", "saveShop", {"shop_name": "Hacked", "tagline": ""}, state=True)
check("signed-out visitor cannot change the shop name", q("select value from settings where key='shop_name'")[0][0] == "Aben Foodhouse Test")

# ---------- menu ----------
png = "data:image/png;base64," + base64.b64encode(bytes.fromhex(
    "89504e470d0a1a0a0000000d4948445200000001000000010806000000"
    "1f15c4890000000d49444154789c6360f8cfc0f01f0005000201e2a1d9b70000000049454e44ae426082")).decode()
items = [("Pork Adobo", "120", "Rice meals", png), ("Chicken Inasal", "150.50", "Rice meals", ""), ("Iced Tea", "35", "Drinks", ""), ("Halo-halo", "90", "Desserts", "")]
for name, price, cat, img in items:
    act(owner, "/owner/menu", "saveMenu", {"name": name, "price": price, "category": cat, "description": "", "available": "on", "image_data": img}, state=True)
ids = {r[1]: r[0] for r in q("select id,name from menu_items")}
s, h, _ = get(owner, "/owner/menu"); t = text(h)
check("menu page shows the 4 dishes with prices", all(n in t for n, *_ in items) and "₱150.50" in t, t[:300])
s, body, hd = get(cust, f"/api/menu-image/{ids['Pork Adobo']}?v=1", raw=True)
ctype = {k.lower(): v for k, v in hd.items()}.get("content-type")
check("dish photo is saved and served", s == 200 and ctype == "image/png" and body[:4] == b"\x89PNG", (s, ctype))
s, h, _ = get(cust, "/order")
check("customer menu shows the photo", f"/api/menu-image/{ids['Pork Adobo']}?v=1" in h)
act(owner, "/owner/menu", "saveMenu", {"name": "Bad", "price": "abc", "category": "", "description": "", "available": "on"}, state=True)
check("invalid price is refused", not q("select 1 from menu_items where name='Bad'"))
act(owner, "/owner/menu", "saveMenu", {"name": "Big", "price": "10", "category": "", "description": "", "available": "on", "image_data": "data:image/png;base64,!!!"}, state=True)
check("broken photo upload is refused", not q("select 1 from menu_items where name='Big'"))
act(owner, "/owner/menu", "saveMenu", {"id": ids["Iced Tea"], "name": "Iced Tea", "price": "40", "category": "Drinks", "description": "Homemade", "available": "on"}, state=True)
check("editing a dish saves the new price", q("select price_cents from menu_items where name='Iced Tea'")[0][0] == 4000)
act(owner, "/owner/menu", "saveMenu", {"id": ids["Pork Adobo"], "name": "Pork Adobo", "price": "120", "category": "Rice meals", "description": "", "available": "on"}, state=True)
check("editing without a new photo keeps the photo", q("select image is not null from menu_items where name='Pork Adobo'")[0][0] == 1)
act(owner, "/owner/menu", "toggleAvailable", {"id": ids["Halo-halo"], "available": "0"})
s, h, _ = get(cust, "/order"); t = text(h)
check("sold-out dish shows as Sold out, with no add button", "Halo-halo" in t and "Sold out" in t and 'aria-label="Add Halo-halo"' not in h and 'aria-label="Add Pork Adobo"' in h)
act(owner, "/owner/menu", "saveMenu", {"name": "Temp", "price": "1", "category": "X", "description": "", "available": "on"}, state=True)
tid = q("select id from menu_items where name='Temp'")[0][0]
act(cust, "/owner/menu", "removeMenuItem", {"id": tid})
check("signed-out visitor cannot delete a dish", q("select 1 from menu_items where id=?", tid))
act(owner, "/owner/menu", "removeMenuItem", {"id": tid})
check("owner can delete a dish", not q("select 1 from menu_items where id=?", tid))

# ---------- QR ----------
s, h, _ = get(owner, "/owner/qr")
m = re.search(r'href="(data:image/png;base64,[^"]+)"', h)
decoded = subprocess.run(["node", os.path.join(HERE, "qrdecode.js")], input=m.group(1) if m else "", capture_output=True, text=True).stdout.strip()
check("QR code opens the ordering page", decoded == f"{BASE}/order" or decoded.endswith("/order"), decoded)
check("QR poster shows the shop name", "Aben Foodhouse Test" in text(h) and "<svg" in h)

# ---------- ordering ----------
def place(name, lines, **kw):
    fields = {"customer_name": name, "phone": kw.get("phone", ""), "order_type": kw.get("order_type", "dine-in"), "table_no": kw.get("table_no", ""), "note": kw.get("note", ""), "cart": json.dumps(lines)}
    return act(cust, "/order", "placeOrder", fields, state=True)

s, h, hd = place("Maria", [{"id": ids["Pork Adobo"], "qty": 2}, {"id": ids["Iced Tea"], "qty": 1}], table_no="5", note="less salt", phone="09171234567")
loc = hd.get("Location") or hd.get("location") or ""
m = re.search(r"/order/([A-Za-z0-9_-]+)", loc + h)
check("placing an order opens its tracking page", m, f"{s} {loc}")
token = m.group(1) if m else ""
s, h, _ = get(cust, f"/order/{token}"); t = text(h)
check("customer sees status, items and cash total", "We received your order" in t and re.search(r"2 ?× ?Pork Adobo", t) and "₱280.00" in t, t[:400])
place("Tamper", [{"id": ids["Chicken Inasal"], "qty": 1, "price_cents": 1}])
check("prices come from the menu, not the customer", q("select total_cents from orders where customer_name='Tamper'")[0][0] == 15050)
place("Sneaky", [{"id": ids["Halo-halo"], "qty": 1}])
check("sold-out dish cannot be ordered", not q("select 1 from orders where customer_name='Sneaky'"))
place("", [{"id": ids["Iced Tea"], "qty": 1}])
check("name is required", q("select count(*) from orders")[0][0] == 2)

# ---------- owner moves orders ----------
s, h, _ = get(owner, "/owner"); t = text(h)
check("owner sees new orders with name, table, note and phone", all(x in t for x in ["Maria", "table 5", "less salt", "09171234567", "Tamper"]), t[:500])
maria = q("select id from orders where customer_name='Maria'")[0][0]
act(cust, "/owner", "updateOrderStatus", {"id": maria, "status": "preparing"})
check("signed-out visitor cannot change an order", q("select status from orders where id=?", maria)[0][0] == "new")
for nxt in ["preparing", "ready", "completed"]:
    act(owner, "/owner", "updateOrderStatus", {"id": maria, "status": nxt})
    if nxt == "ready":
        s, ch, _ = get(cust, f"/order/{token}")
        check("customer sees Ready", "Your order is ready" in text(ch))
st = q("select status, completed_at from orders where id=?", maria)[0]
check("order moves new → cooking → ready → paid", st[0] == "completed" and st[1], st)
s, h, _ = get(cust, f"/order/{token}")
check("customer sees Paid & done", "Paid & done" in text(h))
tamper = q("select id from orders where customer_name='Tamper'")[0][0]
act(owner, "/owner", "updateOrderStatus", {"id": tamper, "status": "cancelled"})
place("Jun", [{"id": ids["Chicken Inasal"], "qty": 2}], order_type="pickup", table_no="9")
check("pick-up orders don't keep a table number", q("select table_no from orders where customer_name='Jun'")[0][0] == "")
s, h, _ = get(owner, "/owner"); t = text(h)
check("open board keeps only unpaid, uncancelled orders", "Jun" in t and "Pick up" in t and "Maria" not in t and "Tamper" not in t, t[:300])
s, h, _ = get(owner, "/owner?view=done"); t = text(h)
check("finished list shows paid and cancelled orders", "Maria" in t and "Tamper" in t and "Undo paid" in t and "Reopen" in t)
check("today's cash shows on the orders board", "₱280.00" in t)

# ---------- pausing orders ----------
act(owner, "/owner", "setAcceptingOrders", {"accepting": "0"})
s, h, _ = get(cust, "/order")
check("paused shop tells customers", "not taking online orders" in text(h).lower())
place("Late", [{"id": ids["Iced Tea"], "qty": 1}])
check("paused shop refuses new orders", not q("select 1 from orders where customer_name='Late'"))
act(owner, "/owner", "setAcceptingOrders", {"accepting": "1"})
place("Late", [{"id": ids["Iced Tea"], "qty": 1}])
late = q("select id from orders where customer_name='Late'")
check("reopened shop takes orders again", late)
act(owner, "/owner", "updateOrderStatus", {"id": late[0][0], "status": "cancelled"})

# ---------- reports ----------
from datetime import datetime, timedelta, timezone
MNL = timezone(timedelta(hours=8))
now_local = datetime.now(MNL)
today = now_local.date()
monday = today - timedelta(days=today.weekday())
month1 = today.replace(day=1)
fmt_day = lambda d: d.strftime("%a, %b ") + str(d.day) + d.strftime(", %Y")
fmt_week = lambda m: f"{m.strftime('%b')} {m.day} – {(m + timedelta(days=6)).strftime('%b')} {(m + timedelta(days=6)).day}, {(m + timedelta(days=6)).year}"
fmt_month = lambda d: d.strftime("%B %Y")

s, h, _ = get(owner, "/owner/reports"); t = text(h)
check("today: ₱280 cash, 1 paid, ₱301 still open", "Today ₱280.00" in t and "Paid orders 1" in t and "Still open ₱301.00" in t, t[:500])
check("best sellers lists Pork Adobo", re.search(r"Pork Adobo 2 sold", t), t)

# Paid orders placed right at the edges of days, weeks and months in Manila time.
paid = [(now_local, 28000)]
def back(local_dt, cents, name):
    con = sqlite3.connect(DB)
    utc = local_dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")
    cur = con.execute("insert into orders (token, customer_name, total_cents, status, created_at, completed_at) values (?,?,?,?,?,?)", (uuid.uuid4().hex, name, cents, "completed", utc, utc))
    con.execute("insert into order_items (order_id, name, price_cents, qty) values (?,?,?,1)", (cur.lastrowid, "Test", cents))
    con.commit(); con.close()
    paid.append((local_dt, cents))
at = lambda d, hh, mm: datetime(d.year, d.month, d.day, hh, mm, tzinfo=MNL)
back(at(monday - timedelta(days=1), 23, 30), 10000, "SunLate")   # last Sunday night -> last week
back(at(monday, 0, 30), 20000, "MonEarly")                        # Monday just after midnight -> this week
back(at(month1, 0, 30), 40000, "MonthFirst")                      # 1st of the month just after midnight -> this month
back(at(month1 - timedelta(days=1), 23, 30), 80000, "MonthLast")  # last night of the previous month -> previous month

def expected(key_fn):
    out = {}
    for dt, c in paid:
        if dt <= now_local: out[key_fn(dt.date())] = out.get(key_fn(dt.date()), 0) + c
    return out
peso = lambda c: "₱" + f"{c/100:,.2f}"

def rows(by):
    s, h, _ = get(owner, f"/owner/reports?by={by}")
    out = {}
    for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", h, re.S):
        cells = [text(c).strip() for c in re.findall(r"<td[^>]*>(.*?)</td>", tr, re.S)]
        if len(cells) >= 3: out[cells[0]] = cells[2]
    return out, h

d, _ = rows("day")
exp = expected(fmt_day)
shown = {k: v for k, v in exp.items() if k in d}
check("daily cash matches every paid order, split at midnight Manila time", shown and all(d[k] == peso(v) for k, v in shown.items()) and fmt_day(today) in shown and fmt_day(monday - timedelta(days=1)) in shown, (d, exp))
check("days with no sales show ₱0", any(v == "₱0.00" for v in d.values()) or len(exp) >= 14, d)
w, wh = rows("week")
exp = expected(lambda x: fmt_week(x - timedelta(days=x.weekday())))
shown = {k: v for k, v in exp.items() if k in w}
check("weekly cash splits at Monday 12 AM", shown and all(w[k] == peso(v) for k, v in shown.items()) and fmt_week(monday) in shown and fmt_week(monday - timedelta(days=7)) in shown, (w, exp))
this_w, last_w = exp.get(fmt_week(monday), 0), exp.get(fmt_week(monday - timedelta(days=7)), 0)
pct = round((this_w - last_w) / last_w * 100) if last_w else None
check("this week card shows the cash and change vs last week", f"This week {peso(this_w)}" in text(wh) and (pct is None or re.search(rf"{'[+]' if pct >= 0 else ''} ?{pct} ?% vs last week", text(wh))), (this_w, last_w, pct, text(wh)[:300]))
mo, mh = rows("month")
exp = expected(lambda x: fmt_month(x))
check("monthly cash splits at the 1st, 12 AM", all(mo.get(k) == peso(v) for k, v in exp.items()) and fmt_month(month1 - timedelta(days=1)) in exp, (mo, exp))
prev_key = (month1 - timedelta(days=1)).strftime("%Y-%m")
s, h, _ = get(owner, f"/owner/reports?by=month&p={prev_key}"); t = text(h)
check("picking last month shows its cash", f"{fmt_month(month1 - timedelta(days=1))} {peso(exp[fmt_month(month1 - timedelta(days=1))])}" in t, t[:300])

s, csv, hd = get(owner, f"/owner/reports/export?from={today}&to={today}")
check("sales download has today's orders", s == 200 and "text/csv" in {k.lower(): v for k, v in hd.items()}.get("content-type", "") and "Maria" in csv and "2 x Pork Adobo" in csv and "MonthLast" not in csv, csv[:300])

# ---------- add-ons ----------
addons = json.dumps([
    {"name": "Extra rice", "price": "20", "available": True},
    {"name": "Egg", "price": "15", "available": True},
    {"name": "Atchara", "price": "10", "available": False},
    {"name": "", "price": "", "available": True},  # empty rows are ignored
])
act(owner, "/owner/menu", "saveMenu", {"id": ids["Pork Adobo"], "name": "Pork Adobo", "price": "120", "category": "Rice meals", "description": "", "available": "on", "addons": addons}, state=True)
ad = {r[1]: (r[0], r[2], r[3]) for r in q("select id, name, price_cents, available from menu_addons where menu_item_id=? order by sort", ids["Pork Adobo"])}
check("owner adds three add-ons to a dish", list(ad) == ["Extra rice", "Egg", "Atchara"] and ad["Extra rice"][1] == 2000 and ad["Atchara"][2] == 0, ad)
check("dish photo kept when add-ons are saved", q("select image is not null from menu_items where name='Pork Adobo'")[0][0] == 1)
s, h, _ = get(owner, "/owner/menu"); t = text(h)
check("owner menu lists the add-ons", re.search(r"\+ ?Extra rice ?₱20\.00", t) and re.search(r"\+ ?Egg ?₱15\.00", t), t[:400])
act(owner, "/owner/menu", "saveMenu", {"id": ids["Iced Tea"], "name": "Iced Tea", "price": "40", "category": "Drinks", "description": "Homemade", "available": "on", "addons": json.dumps([{"name": "Large", "price": "abc"}])}, state=True)
check("add-on with a bad price is refused", not q("select 1 from menu_addons where name='Large'"))
act(owner, "/owner/menu", "saveMenu", {"id": ids["Iced Tea"], "name": "Iced Tea", "price": "40", "category": "Drinks", "description": "Homemade", "available": "on", "addons": json.dumps([{"name": "Large", "price": "15"}])}, state=True)
large = q("select id from menu_addons where name='Large'")[0][0]
s, h, _ = get(cust, "/order")
check("customer menu marks dishes with add-ons", "Add-ons available" in text(h))

def place2(name, lines):
    return act(cust, "/order", "placeOrder", {"customer_name": name, "phone": "", "order_type": "dine-in", "table_no": "", "note": "", "cart": json.dumps(lines)}, state=True)
place2("Wrong", [{"id": ids["Pork Adobo"], "qty": 1, "addons": [large]}])
check("an add-on from another dish is refused", not q("select 1 from orders where customer_name='Wrong'"))
place2("Wrong", [{"id": ids["Pork Adobo"], "qty": 1, "addons": [ad["Atchara"][0]]}])
check("a sold-out add-on is refused", not q("select 1 from orders where customer_name='Wrong'"))
s, h, hd = place2("Lito", [
    {"id": ids["Pork Adobo"], "qty": 2, "addons": [ad["Extra rice"][0], ad["Egg"][0], ad["Egg"][0]]},  # a repeated add-on counts once
    {"id": ids["Pork Adobo"], "qty": 1},
    {"id": ids["Iced Tea"], "qty": 1, "addons": [large]},
])
lito = q("select id, total_cents, token from orders where customer_name='Lito'")
check("add-on prices are added to the total (2×155 + 120 + 55 = ₱485)", lito and lito[0][1] == 48500, lito)
lito_id, _, lito_tok = lito[0]
s, h, _ = get(cust, f"/order/{lito_tok}"); t = text(h)
check("tracker shows each dish with its add-ons and line total", re.search(r"Pork Adobo \+ ?Extra rice ?₱20\.00 · \+ ?Egg ?₱15\.00 ₱310\.00", t) and "₱485.00" in t, t[:600])
s, h, _ = get(owner, "/owner"); t = text(h)
check("orders board shows the add-ons", "+ Extra rice, Egg" in t and "+ Large" in t, t[:600])

# renaming an add-on and removing one keeps old orders as they were
act(owner, "/owner/menu", "saveMenu", {"id": ids["Pork Adobo"], "name": "Pork Adobo", "price": "120", "category": "Rice meals", "description": "", "available": "on",
    "addons": json.dumps([{"id": ad["Extra rice"][0], "name": "Garlic rice", "price": "25", "available": True}])}, state=True)
now_addons = q("select id, name, price_cents from menu_addons where menu_item_id=?", ids["Pork Adobo"])
check("editing keeps the add-on and removes the others", now_addons == [(ad["Extra rice"][0], "Garlic rice", 2500)], now_addons)
s, h, _ = get(cust, f"/order/{lito_tok}")
check("past orders keep the add-ons as ordered", "Extra rice" in text(h) and "Egg" in text(h) and "₱485.00" in text(h))
act(owner, "/owner/menu", "saveMenu", {"id": ids["Pork Adobo"], "name": "Pork Adobo", "price": "120", "category": "Rice meals", "description": "", "available": "on"}, state=True)
check("saving without the add-ons field leaves add-ons alone", q("select count(*) from menu_addons where menu_item_id=?", ids["Pork Adobo"])[0][0] == 1)

for st_ in ["preparing", "ready", "completed"]:
    act(owner, "/owner", "updateOrderStatus", {"id": lito_id, "status": st_})
s, h, _ = get(owner, "/owner/reports"); t = text(h)
check("today's cash includes add-ons (₱280 + ₱485 = ₱765)", "Today ₱765.00" in t, t[:300])
check("reports list add-ons sold", "Add-ons sold" in t and re.search(r"\+ ?Extra rice 2 · ₱40\.00", t) and re.search(r"\+ ?Egg 2 · ₱30\.00", t) and re.search(r"\+ ?Large 1 · ₱15\.00", t), t[t.find("Best sellers"):][:400])
check("best sellers count add-ons in sales (Pork Adobo 5 sold, ₱670)", re.search(r"Pork Adobo 5 sold · ₱670\.00", t), t[t.find("Best sellers"):][:300])
s, csv, _ = get(owner, f"/owner/reports/export?from={today}&to={today}")
check("sales download lists add-ons", "2 x Pork Adobo (+ Extra rice, Egg)" in csv and "1 x Pork Adobo; " in csv and "1 x Iced Tea (+ Large)" in csv, [l for l in csv.splitlines() if "Lito" in l])

# ---------- sign out ----------
s, h, _ = get(owner, "/owner")
lf = [x for x in forms(h) if any(k.startswith("$ACTION_ID_") for k in x["fields"])][0]
post(owner, "/owner", list(lf["fields"].items()))
s, h, _ = get(owner, "/owner")
check("sign out works", "NEXT_REDIRECT;replace;/owner/login" in h)

print(f"\n{sum(r for _, r in results)}/{len(results)} passed")
sys.exit(0 if all(r for _, r in results) else 1)
