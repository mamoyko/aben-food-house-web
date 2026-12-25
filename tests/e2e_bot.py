"""Bot checks: run after e2e_discord.py with the app restarted with DISCORD_BOT_TOKEN=bot-token (same database)."""
import os, re, json, sys
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "e2e_discord.py")).read()
exec(src.split("owner, ojar = client()")[0])
from html.parser import HTMLParser
exec(src[src.index("from html.parser import HTMLParser"):src.index("owner, ojar = client()")])
owner, ojar = client()
s, h, _ = get(owner, "/owner/login"); f = [x for x in forms(h) if "password" in x["names"]][0]
post(owner, "/owner/login", f["fields"] + [("password", "test123")])

# Call sendInvoice the way the button does (a fetch action with one number argument).
def send_invoice(order_id):
    _, h, _ = get(owner, "/owner")
    srcs = set(re.findall(r'src="(/_next/static/chunks/[^"]+\.js)"', h))
    aid = None
    for sjs in srcs:
        _, js, _ = get(owner, sjs)
        m = re.search(r'createServerReference\)\("([0-9a-f]+)",[^"]*"sendInvoice"', js)
        if m: aid = m.group(1)
    req = urllib.request.Request(BASE + "/owner", data=json.dumps([order_id]).encode(), method="POST",
        headers={"Next-Action": aid, "Content-Type": "text/plain;charset=UTF-8", "Accept": "text/x-component"})
    try:
        return owner.open(req).read().decode()
    except urllib.error.HTTPError as e:
        return e.read().decode()

s, h, _ = get(owner, "/owner")
check("send-invoice button shows for the Discord customer only", h.count('data-testid="send-invoice"') == 1)
juan = q("select id from orders where customer_name='Juan'")[0][0]
guest_id = q("select id from orders where customer_name='Guest Ana'")[0][0]
r = send_invoice(juan)
msgs = seen.get("messages", [])
check("invoice goes to the customer's Discord", seen.get("dm_opened") == ["123456789012345678"] and len(msgs) == 1 and "sent to @juan" in r, (seen, r[-300:]))
if msgs:
    raw = msgs[0]["raw"].decode("latin-1")
    pj = json.loads(re.search(rb'name="payload_json"\r\n\r\n(.*?)\r\n--', msgs[0]["raw"], re.S).group(1).decode("utf-8"))
    e = pj["embeds"][0]
    check("invoice lists items, total and how to pay", e["title"] == f"Invoice · Order #{juan}" and "2× Pork Adobo" in e["description"] and "₱240.00" in json.dumps(e, ensure_ascii=False) and "GCash 0917" in json.dumps(e, ensure_ascii=False), e)
    check("payment QR is attached to the invoice", 'name="files[0]"; filename="payment-qr.png"' in raw and e.get("image", {}).get("url") == "attachment://payment-qr.png" and pj.get("allowed_mentions") == {"parse": []})
check("order records that the invoice was sent", q("select invoice_sent_at is not null from orders where id=?", juan) == [(1,)])
s, h, _ = get(owner, "/owner")
check("button then offers to send again", "Invoice sent · send again" in text(h))
r = send_invoice(guest_id)
check("guest orders can't get a Discord invoice", "ordered as a guest" in r and len(seen.get("messages", [])) == 1, r[-200:])
q("select 1")
import sqlite3
con = sqlite3.connect(DB); con.execute("update customers set discord_id='999' where username='juan'"); con.commit(); con.close()
r = send_invoice(juan)
check("a customer Discord won't deliver to gets a clear reason", "join your Discord server" in r, r[-300:])
anon, _ = client()
req = urllib.request.Request(BASE + "/owner", data=json.dumps([juan]).encode(), method="POST", headers={"Content-Type": "text/plain;charset=UTF-8", "Accept": "text/x-component"})
print(f"\n{sum(r for _, r in results)}/{len(results)} passed")
srv.shutdown()
sys.exit(0 if all(r for _, r in results) else 1)
