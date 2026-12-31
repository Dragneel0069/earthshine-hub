"""Assert the deployment's billing mode without starting a transaction."""
import json
import os
from pathlib import Path
from urllib.request import Request, urlopen

origin = os.getenv("TEST_ORIGIN", "http://localhost:3000")
mode = json.loads((Path(__file__).resolve().parents[2] / "infra/production.json").read_text())["checkoutMode"]
assert mode in ("enabled", "paused")
for prefix in ["/api", "/api/v1"]:
    req = Request(origin + prefix + "/business-billing", data=b'{"action":"availability"}',
                  headers={"Content-Type": "application/json"})
    with urlopen(req, timeout=30) as response:
        status = json.load(response)
    assert status["version"] == 2 and status["ready"] is (mode == "enabled"), status
    assert status.get("paused", False) is (mode == "paused"), status
print("PASS expected billing mode", mode)
