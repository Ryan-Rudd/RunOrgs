"""Run with python3 proofs.py. Only temporary SQLite files and synthetic values.
This checks design invariants. It neither implements the desktop application nor
contacts upstream services. No delivery or accounting integration exists here.
"""
import contextlib
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import sqlite3
import tempfile
from threading import Barrier
import unittest


def pack(data):
    return json.dumps(data, sort_keys=True, separators=(",", ":"), allow_nan=False)


def digest(blob):
    return hashlib.sha256(blob).hexdigest()


def passes(cost, price, *, strict=False):
    """Dollar inputs are integer cents. Compare at 4,000 basis points."""
    if type(cost) is not int or type(price) is not int or price <= 0 or cost < 0:
        raise ValueError("Price or cost invalid")
    left = (price - cost) * 10_000
    right = 4_000 * price
    return left > right if strict else left >= right


@contextlib.contextmanager
def db(path):
    with contextlib.closing(sqlite3.connect(path, timeout=5)) as con, con:
        con.execute("begin immediate")
        yield con


class Store:
    def __init__(self, path):
        self.path = path
        with db(path) as c:
            c.executescript("""
            CREATE TABLE grant_row (org TEXT PRIMARY KEY, epoch INT, enabled INT);
            CREATE TABLE quote (org TEXT, id TEXT, version INT, cost INT, price INT, PRIMARY KEY(org,id));
            CREATE TABLE receipt (org TEXT, k TEXT, request TEXT, result INT, PRIMARY KEY(org,k));
            CREATE TABLE permit (org TEXT, id TEXT, payload TEXT, state TEXT, provider_ref TEXT, PRIMARY KEY(org,id));
            CREATE TABLE funds (org TEXT PRIMARY KEY, cents INT CHECK(cents >= 0));
            CREATE TABLE hold (org TEXT, id TEXT, cents INT CHECK(cents>0), PRIMARY KEY(org,id));
            CREATE TABLE routine (org TEXT, id TEXT, active INT, PRIMARY KEY(org,id));
            CREATE TABLE artifact (org TEXT, id TEXT, digest TEXT, PRIMARY KEY(org,id));
            CREATE TABLE home (org TEXT, employee TEXT, session TEXT, file TEXT, lease INT, PRIMARY KEY(org,employee));
            INSERT INTO grant_row VALUES ('forma',1,1);
            INSERT INTO quote VALUES ('forma','Q-104',3,120000,150000);
            INSERT INTO quote VALUES ('other','Q-104',8,4200,9400);
            INSERT INTO funds VALUES ('forma',1000);
            INSERT INTO routine VALUES ('forma','daily',1);
            INSERT INTO home VALUES ('forma','mia','session-A','mia-private',7);
            INSERT INTO home VALUES ('forma','james','session-B','james-private',5);
            """)

    def price(self, org, version, cents, key):
        payload = pack(["owner", "save_quote_draft", "Q-104", version, cents])
        with db(self.path) as c:
            before = c.execute("select request, result from receipt where org=? and k=?", (org,key)).fetchone()
            if before:
                if before[0] != payload:
                    raise ValueError("Key used for another request")
                return before[1]
            quote = c.execute("select cost from quote where org=? and id='Q-104' and version=?", (org,version)).fetchone()
            if not quote:
                raise ValueError("Changed revision")
            if not passes(quote[0],cents):
                raise ValueError("Below floor")
            c.execute("update quote set version=version+1, price=? where org=? and id='Q-104'", (cents,org))
            c.execute("insert into receipt values (?,?,?,?)", (org,key,payload,version+1))
            c.execute("update permit set state='stale' where org=? and state='queued'", (org,))
            return version+1

    def allocate(self, ident, amount):
        with db(self.path) as c:
            old = c.execute("select cents from hold where org='forma' and id=?", (ident,)).fetchone()
            if old:
                if amount != old[0]:
                    raise ValueError("Updated amount")
                return True
            if amount <= 0 or c.execute(
                "update funds set cents=cents-? where org='forma' and cents>=?", (amount,amount)
            ).rowcount != 1:
                return False
            c.execute("insert into hold values ('forma',?,?)", (ident,amount))
            return True

    def queue(self, ident, payload):
        # This fixture models only a later, independent delivery mandate.
        if payload["intent"] != "new_delivery" or payload["org"] != "forma" or payload["object"] != "Q-104":
            raise PermissionError("Delivery unavailable")
        with db(self.path) as c:
            if not self.current(c,payload):
                raise PermissionError("Review again")
            c.execute("insert into permit values ('forma',?,?,'queued',NULL)", (ident,pack(payload)))

    def current(self, c, p):
        return c.execute("""select 1 from grant_row g join quote q on g.org=q.org
            where g.org=? and g.enabled=1 and g.epoch=? and q.id=? and q.version=? and q.price=?""",
            (p["org"],p["epoch"],p["object"],p["version"],p["amount"])).fetchone() is not None

    def take(self, ident, payload):
        # Commit a fenced dispatch before the external call.
        with db(self.path) as c:
            if not self.current(c,payload):
                return False
            return c.execute("""update permit set state='in_flight'
                where org=? and id=? and payload=? and state='queued'""",
                (payload["org"],ident,pack(payload))).rowcount == 1

    def revoke(self):
        with db(self.path) as c:
            c.execute("update grant_row set epoch=epoch+1,enabled=0 where org='forma'")
            c.execute("update permit set state='revoked' where org='forma' and state='queued'")

    def finish(self, ident, provider_ref=None):
        with db(self.path) as c:
            if provider_ref is None:
                c.execute("update permit set state='unknown' where org='forma' and id=? and state='in_flight'", (ident,))
            else:
                c.execute("""update permit set state='accepted',provider_ref=?
                  where org='forma' and id=? and state in ('in_flight','unknown')""",(provider_ref,ident))


class Contracts(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.store = Store(self.root/"live.db")
        self.send = dict(org="forma",intent="new_delivery",epoch=1,account="quotes@forma.example",
            object="Q-104",version=4,recipient="buyer@bloom.example",content="body-r2",
            file="file-v4",amount=200000,currency="USD",at="2026-12-28T15:42:00Z",actor="owner")

    def test_01_exact_boundary(self):
        self.assertFalse(passes(120000,150000))
        self.assertFalse(passes(120000,199999))
        self.assertTrue(passes(120000,200000))
        self.assertFalse(passes(120000,200000,strict=True))
        self.assertTrue(passes(120000,200001,strict=True))
        with self.assertRaises(ValueError):
            passes(120000,0)

    def test_02_replay_conflict_and_tenant(self):
        self.assertEqual(self.store.price("forma",3,200000,"K03"),4)
        self.assertEqual(self.store.price("forma",3,200000,"K03"),4)
        with self.assertRaises(ValueError):
            self.store.price("forma",3,200001,"K03")
        with self.assertRaises(ValueError):
            self.store.price("forma",3,200001,"other-key")
        with db(self.store.path) as c:
            self.assertEqual(c.execute("select version,price from quote where org='other'").fetchone(),(8,9400))
            self.assertEqual(c.execute("select count(*) from receipt").fetchone(),(1,))
            self.assertEqual(c.execute("select count(*) from permit").fetchone(),(0,))

    def test_03_approval_binding(self):
        self.store.price("forma",3,200000,"K03")
        with self.assertRaises(PermissionError):
            self.store.queue("wrong",dict(self.send,intent="approve_draft"))
        self.store.queue("E-52",self.send)
        for field in self.send:
            p = dict(self.send)
            p[field] = "different" if isinstance(p[field],str) else 1+p[field]
            self.assertFalse(self.store.take("E-52",p),field)
        self.store.price("forma",4,200100,"K09")
        self.assertFalse(self.store.take("E-52",self.send))

    def test_04_revoke_before_dispatch(self):
        self.store.price("forma",3,200000,"K03")
        self.store.queue("E-52",self.send)
        self.store.revoke()
        self.assertFalse(self.store.take("E-52",self.send))
        with self.assertRaises(PermissionError):
            self.store.queue("stale",self.send)

    def test_05_ack_lost_and_access_revoked(self):
        self.store.price("forma",3,200000,"K03")
        self.store.queue("E-52",self.send)
        provider = []
        if self.store.take("E-52",self.send):
            provider.append("synthetic-ref-1")
        self.store.finish("E-52")
        self.assertFalse(self.store.take("E-52",self.send))
        self.store.revoke()
        # A separate owner reconciliation supplies evidence of acceptance.
        self.store.finish("E-52",provider[0])
        self.assertFalse(self.store.take("E-52",self.send))
        with db(self.store.path) as c:
            self.assertEqual(c.execute("select state, provider_ref from permit").fetchone(),("accepted",provider[0]))
        self.assertEqual(len(provider),1)

    def test_06_budget_race(self):
        barrier = Barrier(2)
        def claim(i):
            barrier.wait(timeout=5)
            return self.store.allocate(i,700)
        with ThreadPoolExecutor(2) as workers:
            results = list(workers.map(claim,["A","B"]))
        self.assertEqual(sorted(results),[False,True])
        self.assertTrue(self.store.allocate(["A","B"][results.index(True)],700))
        with db(self.store.path) as c:
            self.assertEqual(c.execute("select cents from funds").fetchone(),(300,))
            self.assertEqual(c.execute("select count(*) from hold").fetchone(),(1,))

    def test_07_restore_dry(self):
        restored = self.root/"restore"
        restored.mkdir()
        content = b"Synthetic draft data"
        with db(self.store.path) as c:
            c.execute("insert into artifact values ('forma','doc',?)",(digest(content),))
        with contextlib.closing(sqlite3.connect(self.store.path)) as old, contextlib.closing(sqlite3.connect(restored/"new.db")) as new:
            old.backup(new)
        (restored/"artifact").write_bytes(content)
        with db(restored/"new.db") as c:
            c.execute("update routine set active=0")
            self.assertEqual(c.execute("select sum(active) from routine").fetchone(), (0,))
            stored, = c.execute("select digest from artifact where org='forma'").fetchone()
            self.assertEqual(stored,digest((restored/"artifact").read_bytes()))
            self.assertNotEqual(stored,digest(content + b"changed"))
            self.assertEqual(c.execute("pragma integrity_check").fetchone(),("ok",))
            self.assertEqual(c.execute("select count(*) from permit").fetchone(),(0,))

    def test_08_writer_fence(self):
        with db(self.store.path) as c:
            c.execute("update home set lease=lease+1 where org='forma' and employee='mia'")
            writer = """update home set file='approved-output' where org='forma' and employee=? and session=? and lease=?"""
            self.assertEqual(c.execute(writer,("mia","session-A",7)).rowcount,0)
            self.assertEqual(c.execute(writer,("james","session-A",5)).rowcount,0)
            self.assertEqual(c.execute(writer,("mia","session-A",8)).rowcount,1)
            self.assertEqual(c.execute("select file from home where employee='james'").fetchone(),("james-private",))

    def test_09_remote_draft_contract_double(self):
        remote = self.root/"connector-double.db"
        with db(remote) as c:
            c.executescript("""create table quotation (site text, k text, price int, submitted int, unique(site,k));
            create table posting (amount int);""")
        with db(remote) as c:
            c.execute("insert into quotation values ('isolated','Q-104-v4',200000,0)")
        # Simulate loss of the HTTP response after commit, then query by exact key.
        with db(remote) as c:
            self.assertEqual(c.execute("select price,submitted from quotation where site='isolated' and k='Q-104-v4'").fetchall(),[(200000,0)])
            with self.assertRaises(sqlite3.IntegrityError):
                c.execute("insert into quotation values ('isolated','Q-104-v4',200000,0)")
            self.assertEqual(c.execute("select count(*) from posting").fetchone(),(0,))

    def test_10_fixture_totals(self):
        self.assertEqual(200000-75000,125000)
        self.assertEqual(200000-75000-125000,0)
        part = 11000*120//100
        self.assertEqual((part,2*13500+part),(13200,40200))


if __name__=="__main__":
    unittest.main(verbosity=2)
