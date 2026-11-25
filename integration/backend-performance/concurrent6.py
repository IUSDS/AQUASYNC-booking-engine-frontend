"""Six requests at once to one cheap endpoint. If the API serves requests in
parallel they finish together; one at a time, they finish one after another.

    python concurrent6.py [base_url] [company_id]
"""
import concurrent.futures
import sys
import time
import urllib.request

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000"
COMPANY = sys.argv[2] if len(sys.argv) > 2 else "be-co-kokomo"


def call(_):
    req = urllib.request.Request(BASE + "/v2/admin/regions", headers={"X-Company-Id": COMPANY})
    with urllib.request.urlopen(req, timeout=120) as res:
        res.read()
    return time.perf_counter() - start


start = time.perf_counter()
with concurrent.futures.ThreadPoolExecutor(6) as pool:
    print("finished at (s):", sorted(round(t, 1) for t in pool.map(call, range(6))))
