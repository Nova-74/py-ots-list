"""Benchmark the directory and poller together without contacting external servers."""

import asyncio
import contextlib
import os
import statistics
import sys
import threading
import time
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
os.environ.update(DJANGO_SETTINGS_MODULE="otslist.settings", OTS_PRODUCTION="0")


def main():
    with TemporaryDirectory(dir=ROOT) as directory:
        os.environ["OTS_DB"] = str(Path(directory) / "benchmark.sqlite3")
        os.environ["OTS_WEB_ROOT"] = str(ROOT / "frontend" / "dist")

        import django

        django.setup()

        from asgiref.sync import sync_to_async
        from django.core.management import call_command
        from django.db import connections
        from django.test import Client
        from django.utils.timezone import now

        from directory import status
        from directory.management.commands.poll_servers import poll_due
        from directory.models import Account, Server

        call_command("migrate", verbosity=0)
        account = Account.objects.create_user("benchmark@example.com")
        timestamp = now()
        Server.objects.bulk_create([
            Server(submitted_by=account, host=f"bench-{index}.example", port=10000 + index,
                   name=f"Benchmark server {index}", country="PL", client="15.25",
                   players=100, total_checks=1, successful_checks=1, online=True,
                   last_checked=timestamp, next_check=timestamp)
            for index in range(1000)
        ])
        reply = b'<tsqp><serverinfo servername="Benchmark"/><players online="10" max="100" peak="20"/></tsqp>'
        client = Client()
        for _ in range(10):
            assert client.get("/api/servers").status_code == 200

        async def fixture_resolve(host, port):
            return [status.public_ip("8.8.8.8")]

        class FixtureReader:
            def __init__(self, times_out):
                self.times_out = times_out
                self.reply = reply

            async def read(self, size):
                if self.times_out:
                    await asyncio.sleep(60)
                data, self.reply = self.reply, b""
                return data

        class FixtureWriter:
            def write(self, data):
                assert data == status.REQUEST

            async def drain(self):
                await asyncio.sleep(0.01)

            def close(self):
                pass

        async def fixture_connect(address, port):
            return FixtureReader(port % 2 == 0), FixtureWriter()

        started = threading.Event()
        failure = []
        durations = []

        async def scan():
            started.set()
            processed = 0
            try:
                while processed < 1000:
                    count = await poll_due()
                    assert count > 0, processed
                    processed += count
            finally:
                await sync_to_async(connections.close_all)()

        def worker():
            start = time.perf_counter()
            try:
                asyncio.run(scan())
            except Exception as error:
                failure.append(error)
            finally:
                durations.append(time.perf_counter() - start)

        with contextlib.ExitStack() as tests:
            tests.enter_context(patch.object(status, "resolve", fixture_resolve))
            tests.enter_context(patch.object(status.asyncio, "open_connection", fixture_connect))
            poller = threading.Thread(target=worker)
            poller.start()
            assert started.wait(5)
            latencies = []
            while poller.is_alive():
                start = time.perf_counter()
                response = client.get("/api/servers", {"country": "PL", "sort": "players"})
                latencies.append((time.perf_counter() - start) * 1000)
                assert response.status_code == 200 and len(response.json()["items"]) == 50
                time.sleep(0.1)
            poller.join()
            if failure:
                raise failure[0]
        p95 = statistics.quantiles(latencies, n=100, method="inclusive")[94]
        print(f"1,000 listings, 500 probe timeouts, {len(latencies):,} directory requests")
        print(f"Directory p95 {p95:.1f} ms; polling cycle {durations[0]:.1f} s")
        assert p95 < 200
        assert durations[0] < 300
        assert Server.objects.filter(total_checks=2).count() == 1000
        assert Server.objects.filter(online=True).count() == 500
        connections.close_all()


if __name__ == "__main__":
    main()
