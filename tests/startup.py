"""Check the Release API on an OS-assigned loopback port."""
import json
import re
import subprocess
import tempfile
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen

with tempfile.TemporaryDirectory() as directory:
    log = directory + "/api.log"
    with open(log, "w+") as output:
        api = subprocess.Popen(
            ["dotnet", "src/Api/bin/Release/net10.0/Api.dll",
             "--urls", "http://127.0.0.1:0", "--Logging:LogLevel:Microsoft.Hosting.Lifetime=Information"],
            stdout=output, stderr=subprocess.STDOUT,
        )
        try:
            deadline = time.monotonic() + 20
            with open(log) as reader:
                while True:
                    reader.seek(0)
                    logs = reader.read()
                    match = re.search(r"Now listening on: (http://127\.0\.0\.1:\d+)", logs)
                    if match:
                        break
                    if api.poll() is not None or time.monotonic() >= deadline:
                        raise RuntimeError("API startup failed\n" + logs)
                    time.sleep(0.1)
            url = match[1] + "/health"
            with urlopen(url, timeout=5) as response:
                if response.status != 200 or json.load(response) != {"status": "ok"}:
                    raise RuntimeError("Unexpected health response")
            try:
                urlopen(Request(url, method="POST"), timeout=5)
            except HTTPError as error:
                if error.code != 405:
                    raise
            else:
                raise RuntimeError("POST must return 405")
            print("API startup OK: GET /health 200, POST /health 405")
        finally:
            api.terminate()
            try:
                api.wait(timeout=5)
            except subprocess.TimeoutExpired:
                api.kill()
                api.wait()
