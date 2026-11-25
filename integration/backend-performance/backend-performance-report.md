# Booking Engine API: requests are served one at a time

**From:** the AquaSync console (frontend) · **Date:** 27 October 2026 · **Code:** `main` at `3aaffd1`
**Status:** the fix landed upstream in `243a49e` on 29 October 2026 and has been checked against the real database. See "Update, 29 October" at the end.

## Summary

When the AquaSync console opens, it loads its data with about 109 small GET requests, 118 KB in all. Against `main` they take **203 seconds**. Single requests wait up to **34 s**, and some connections are reset. The console gives up on a request after 30 s, so its screens show "didn't load — the booking service took too long to answer".

Two things in the API cause this:

1. **Route handlers are `async def` but make blocking database calls**, so uvicorn serves one request at a time.
2. **`utils/db_util.py` opens a new MySQL connection for every query.** Through our SSH tunnel that takes 1.5–4 s, against about 0.23 s for the query itself.

The attached patch makes the handlers plain `def` and adds a connection pool. With it, the same 109 requests finish in **14.4 s**, with a median of 0.26 s and no failures.

## What we measured

Setup: Windows 11, Python 3.13.5, FastAPI 0.156.1, Starlette 1.9.0, uvicorn 0.54.0, PyMySQL 2.2.8. MySQL was reached through the SSH tunnel on `127.0.0.1:13306`, where one query round trip takes about 230 ms. The tenant was `be-co-kokomo`, with 10 yachts, 6 tour types and 5 offerings. Single-call timings were taken on `99f83dc`, which has the same `db_util.py` and handlers as `main`. Everything else was measured on `main` at `3aaffd1`.

### One call at a time

| What | Time |
|---|---|
| `pymysql.connect()`, three tries | 3.95 s, 1.46 s, 1.85 s |
| `SELECT 1` on an open connection | 0.23–0.26 s |
| `GET /health/ready` | 2.5–2.7 s |
| Any admin list (`/v2/admin/yachts`, `/regions`, `/tour-types`, …) | 1.7–2.4 s |

Almost all of a request's time goes on opening the connection.

### Six at once

Six simultaneous `GET /v2/admin/regions` requests (`concurrent6.py`, attached):

| | Finished at (seconds) |
|---|---|
| `main` | 4.7, 4.7, 8.1, 8.1, 9.8, 11.5 |
| `main` + patch, first call (pool empty) | 2.3, 2.3, 2.4, 2.4, 2.6, 2.6 |
| `main` + patch, pool warm | 0.4, 0.4, 0.4, 0.4, 0.4, 0.4 |

On `main`, each request waits for the ones before it.

### The console's startup

`boot-replay.mjs` (attached) sends the same requests the console sends when it opens: every list, then the per-record calls (5 per yacht, 4 per tour type, and one per cancellation policy, offering, rate card and schedule). Like a browser, it keeps at most 6 requests open at once.

| | `main` | `main` + patch |
|---|---|---|
| All 109 requests done | 203.3 s | 14.4 s |
| Median request | 10.5 s | 0.26 s |
| 90th percentile | 17.7 s | 0.52 s |
| Slowest | 34.1 s | 11.9 s (`/v2/calendar`) |
| Over 30 s | 2 | 0 |
| Connection errors | 4 (`ECONNRESET`, socket closed) | 0 |

We ran this twice against `main`. In the first run, uvicorn stopped accepting connections: the process stayed up, but new connections were refused until it was restarted. Its log:

```
OSError: [WinError 64] The specified network name is no longer available
Accept failed on a socket
```

This is Windows' asyncio event loop failing an accept after a waiting client gave up. We've only seen it on Windows. The underlying cause, an event loop blocked for many seconds, would be the same on any OS.

Against the patched API in Chrome, the console's Fleet screen showed yachts 4.1 s after opening. Every module loaded, and no request took more than 30 s.

## Cause 1: `async def` handlers that block

- **241 route handlers** in `routes/*.py` are `async def`. None of them awaits anything (no `await`, `async for` or `async with` anywhere in `routes/`). They call the `utils/*_util.py` functions, which call PyMySQL synchronously. The 15 handlers in `media.py` and `yacht_files.py` are already `def`.
- FastAPI runs an `async def` handler on the event loop itself. While it waits on MySQL, no other request is read, routed or answered. A plain `def` handler runs in Starlette's thread pool (40 threads by default) and leaves the loop free.
- The codebase already follows this rule for S3. From `utils/s3_util.py`:

  > `put_object` and `get_object` are blocking. Every caller is a *sync* route function, which FastAPI runs in a threadpool; an `async def` would hold the event loop for the length of an upload.

  The same is true of every PyMySQL call.
- **Effect:** the API serves one request at a time, however many arrive. One slow request holds up everyone else for its whole length; `/v2/calendar` takes about 12 s. A closer database makes the numbers smaller but doesn't change this.

## Cause 2: a new connection per query

- In `utils/db_util.py`, `transaction()` and `read_cursor()` each call `get_db_connection()` and close the connection at the end. `fetch_one()` and `fetch_all()` each open their own `read_cursor()`. So every query pays for a full connect: TCP, the tunnel's channel, the MySQL handshake and authentication.
- Through the tunnel that's 1.5–4 s, against about 0.23 s for the query. A closer database makes the connect cheaper, but it's still several round trips per query that a pool removes.

## Proposed fix

`backend-concurrency.patch` (attached) is made against `main` at `3aaffd1`. It changes 16 files (+313, −249) and applies cleanly with `git apply`, including on a CRLF checkout.

### 1. Handlers become plain `def`

The only change in `routes/*.py` is `async def` → `def` on the 241 handlers. For example:

```diff
 @admin_catalog_route.get("/yachts", status_code=200)
-async def list_yachts(
+def list_yachts(
```

On `3aaffd1` this is the same as running `sed -i 's/^async def /def /' routes/*.py`.

Why this is safe:

- No handler awaits anything, so none of them needs to be a coroutine.
- `utils/lock_util.py` is already written for threads. It keeps a `threading.Lock` per name behind a registry lock, and tracks re-entry per thread with `threading.local`.
- The remaining module-level state is the lazily created clients in `cache_util`, `email_util` and `s3_util`, plus the `_TABLES_ABSENT` flag in `crew_util`. At worst, two threads racing on first use create a second client.

### 2. A connection pool in `utils/db_util.py`

`transaction()` and `read_cursor()` now borrow an open connection and give it back, instead of opening and closing one each time. `get_db_connection()` is unchanged, so `/health/ready` still opens a fresh connection, which is what a readiness check should do.

```python
POOL_SIZE = int(os.getenv("DB_POOL_SIZE", "20"))
STALE_AFTER_SECONDS = 60
_idle = queue.LifoQueue(maxsize=POOL_SIZE)


def _borrow():
    while True:
        try:
            conn, idle_since = _idle.get_nowait()
        except queue.Empty:
            return get_db_connection()
        if not conn.open:
            continue
        if time.monotonic() - idle_since < STALE_AFTER_SECONDS:
            return conn
        try:
            conn.ping(reconnect=False)
            return conn
        except Exception:
            _close(conn)


def _give_back(conn):
    """Back to the pool with no transaction open — or closed, if it can't be."""
    if not conn.open:
        return
    try:
        if conn.server_status & SERVER_STATUS.SERVER_STATUS_IN_TRANS:
            conn.rollback()
        _idle.put_nowait((conn, time.monotonic()))
    except Exception:  # the rollback failed, or the pool is full
        _close(conn)


@contextmanager
def transaction():
    conn = _borrow()
    cursor = conn.cursor()
    try:
        yield cursor
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        try:
            cursor.close()
        finally:
            _give_back(conn)
```

`read_cursor()` is the same without the commit and rollback.

Points to review:

- **Transactions behave as before.** Connections stay `autocommit=False`, and `transaction()` commits or rolls back exactly as it does now.
- **No stale reads.** Outside autocommit, a read opens a transaction and, under REPEATABLE READ, a snapshot. Without the rollback in `_give_back`, the next request to borrow that connection would see the old snapshot. The rollback costs one round trip per read. Reads could use autocommit connections to avoid that, but it would change how multi-statement reads behave, so we left it out.
- **Dead connections are dropped, not handed out.** Closed connections are skipped. One idle for more than 60 s is pinged before it's reused. If a rollback fails, the connection is closed.
- **Size.** `DB_POOL_SIZE` (default 20) caps idle connections. With 40 threads, one process can hold up to about 40 connections at its busiest. Check that against MySQL's `max_connections` across every running instance.

### Not a substitute: `uvicorn --workers N`

More worker processes would also serve requests in parallel. But `utils/lock_util.py` warns that its in-process lock is "Safe for one worker, unsafe for several". Without `REDIS_URL`, extra workers would break the whole-vessel exclusivity lock. Workers only make sense with Redis configured, and they would still pay for a connect on every query.

## What was tested, and what wasn't

Tested, against the `be-co-kokomo` tenant:

- Every read the console makes when it opens, on `main` and on `main` + patch.
- The console end to end, in Chrome, against the patched API.
- The unit tests: 132 pass and 2 fail, the same on `main` as with the patch. The 2 failures already happen on `main`: `test_season_ending_before_it_starts_is_refused` and `test_absent_season_means_always_in_season` in `tests/test_catalog_rules.py` call `catalog_util._require_season`, which no longer exists.

**Not tested. Please run these before merging:**

- **Writes.** We didn't write to the shared database, so no hold, booking, payment or refund ran on the patch. `transaction()` commits and rolls back as before, but now that requests really run in parallel, please run those flows. Ideally that includes two holds on the same hull at the same moment.
- **The workers.** `generation_worker.py`, `hold_sweeper.py` and `integrity_check.py` use `db_util`, so they get the pool too.
- **Linux and any deployed environment.**

## Next: `/v2/calendar`

One call for the console's date window runs **49 queries, one after another**, even with the pool. The window is 60 days back to 400 ahead, with `limit=500`, and returns 63 departures. That's 11.9 s of query time and 13.4 s in all. The count grows with the number of departures, so this call will pass the console's 30 s timeout.

We counted the queries by wrapping `Cursor.execute`, but didn't trace which ones repeat. Batching the per-departure lookups in `availability_util.calendar` looks like the place to start.

## What the console does now

So you know what load to expect from the console:

- It sends at most 6 requests at once.
- It starts each request's 30 s timeout when the request is sent, not while it's queued.
- It loads the open screen's data first.
- "Try again" re-requests only what failed. Before, it re-sent everything.

That stops the console making a slow API slower, but it can't make requests run in parallel. Against `main`, the console still needs about three minutes to load everything.

## Reproducing

The files in this folder:

| File | What it's for |
|---|---|
| `backend-concurrency.patch` | The fix, made against `main` at `3aaffd1` |
| `concurrent6.py` | Sends six requests at once: `python concurrent6.py http://127.0.0.1:8000 be-co-kokomo` |
| `boot-replay.mjs` | Sends the console's startup requests (needs Node 18+): `node boot-replay.mjs http://127.0.0.1:8000 be-co-kokomo` |

Both scripts only send GET requests.

## Update, 29 October

`243a49e` ("query-optimizations-fixed") includes the patch, with the pool settings moved to `utils/config.py`, and reworks `/v2/calendar`. We checked it against the real database:

| | `main` before | `243a49e` |
|---|---|---|
| Six requests at once | finish one after another, 4.7–11.5 s | finish together, 0.5 s (2.4–2.7 s on a cold pool) |
| The console's 109 startup requests | 203 s | 9.3 s, slowest 3.5 s |
| Three consoles' startups at once | not tried | 9.1–10.4 s each, no failures |
| `/v2/calendar` queries | 49 for 63 departures | 10 for 63 departures, and 10 for 6 |

All 265 route handlers are now `def`. Two small items remain:

- `GET /health/ready` in `main.py` is still `async def`, and it opens a MySQL connection. While it does, the whole API waits: a `/health` sent just after it took 2.0 s instead of milliseconds. It should be a plain `def`, especially if a load balancer or monitor polls it.
- The 2 stale unit tests in `tests/test_catalog_rules.py` still fail (`catalog_util._require_season`).
