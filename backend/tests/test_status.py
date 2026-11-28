import asyncio
import ipaddress
import socket
from unittest.mock import AsyncMock

import pytest

from directory import status

TFS = b"""<?xml version="1.0"?><tsqp version="1.0"><serverinfo servername="Atlas" location="PL"
    version="1.4" server="The Forgotten Server" client="10.98" url="https://example.com"/>
    <players online="12" peak="20" max="100"/> <rates experience="3"/></tsqp>"""
CANARY = b"""<tsqp version="1.0"><serverinfo server="Canary" version="3.0" client="15.25"
    location="World" url="javascript:alert(1)"/><players online="0" max="0" peak="19" unique="0"/></tsqp>"""


@pytest.mark.parametrize(
    ("source", "expected"),
    [
        (
            TFS,
            status.Status(
                "Atlas", "PL", "10.98", "The Forgotten Server 1.4", "https://example.com", "3", 12, 100, 20
            ),
        ),
        (CANARY, status.Status("status.example.com", "", "15.25", "Canary 3.0", "", "", 0, 0, 19)),
    ],
)
def test_protocol_fixture(source, expected):
    assert status.parse_status(source, "status.example.com") == expected


@pytest.mark.parametrize(
    "payload",
    [
        b"<",
        b"<root/>",
        b"<tsqp/>",
        b"<tsqp><players/></tsqp>",
        b"<tsqp><serverinfo/></tsqp>",
        b'<?xml version="1.0" encoding="x-fixture"?><tsqp/>',
        TFS.replace(b"</tsqp>", b'<players online="12" peak="20" max="100"/></tsqp>'),
        TFS.replace(b"</tsqp>", b"<serverinfo/></tsqp>"),
        b'<!DOCTYPE tsqp [<!ENTITY e SYSTEM "file:///etc/passwd">]><tsqp>&e;</tsqp>',
        TFS.replace(b'online="12"', b'online="-1"'),
        TFS.replace(b'online="12"', b'online="4294967296"'),
    ],
)
def test_bad_response(payload):
    with pytest.raises(status.StatusError, match="invalid_status"):
        status.parse_status(payload, "host")


@pytest.mark.parametrize(
    ("host", "normalized"),
    [
        (" GRA.example.com. ", "gra.example.com"),
        ("123.45.6.7", "123.45.6.7"),
        ("2001:4860:0::8888", "2001:4860::8888"),
        ("żółć.example", "xn--kda4b0koi.example"),
    ],
)
def test_host(host, normalized):
    assert status.normalize_host(host) == normalized


@pytest.mark.parametrize(
    "host",
    [
        "",
        "a" * 254,
        "fe80::1%eth0",
        "example.com..",
        "localhost",
        "foo.123",
        "https://a.b/",
        "bad..example",
        "1.2.3.010",
        "\ud800.example",
        ("é." * 120) + "example",
    ],
)
def test_bad_host(host):
    with pytest.raises(status.StatusError, match="invalid_endpoint"):
        status.normalize_host(host)


@pytest.mark.parametrize(
    "host",
    [
        "0.0.0.0",
        "127.0.0.1",
        "169.254.169.254",
        "10.0.0.1",
        "100.64.0.1",
        "192.0.0.9",
        "224.0.0.1",
        "::",
        "::ffff:127.0.0.1",
        "fe80::1",
        "2002:0808:0808::",
        "2001::1",
        "2001:db8::1",
    ],
)
def test_non_public_addresses(host):
    with pytest.raises(status.StatusError, match="blocked_endpoint"):
        status.public_ip(host)


def test_public_addresses_and_website():
    assert str(status.public_ip("::ffff:8.8.8.8")) == "8.8.8.8"
    assert str(status.public_ip("2001:4860::8888")) == "2001:4860::8888"
    assert status.website_url("http://[invalid") == ""
    assert status.website_url("https:///path") == ""
    assert status.website_url("https://user:secret@example.com") == ""
    assert status.website_url("https://:secret@example.com") == ""
    assert status.website_url("http://example.com") == "http://example.com"


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        ("HTTPS://ŻÓŁĆ.Example:8443/p?lang=pl#info", "https://xn--kda4b0koi.example:8443/p?lang=pl#info"),
        ("https://[2001:4860:0::8888]/a", "https://[2001:4860::8888]/a"),
        ("https://8.8.8.8/a", "https://8.8.8.8/a"),
        ("https://world.local", ""),
        ("https://world.example1", ""),
        ("http://127.0.0.1", ""),
        ("https://example.com:0", ""),
        ("https://example.com:65536", ""),
        ("https://example.com/a\\b", ""),
        ("https://example.com/a b", ""),
        ("https://example.com/a\u200bb", ""),
        ("https://example.com/" + "a" * 200, ""),
        ("https://żółć.example/" + "a" * 179, ""),
    ],
)
def test_website_url_is_canonical_and_bounded(value, expected):
    assert status.website_url(value) == expected


def test_status_cleans_optional_metadata_without_losing_player_counts():
    source = TFS.decode().replace('servername="Atlas"', 'servername="  Cafe\u0301\u202e  North  "')
    source = source.replace('client="10.98"', 'client="Preview channel"')
    source = source.replace('server="The Forgotten Server"', 'server="  The Forgotten\u200b   Server  "')
    source = source.replace('experience="3"', 'experience="double XP"')
    assert status.parse_status(source.encode(), "status.example.com") == status.Status(
        "Café North", "PL", "", "The Forgotten Server 1.4", "https://example.com", "", 12, 100, 20
    )
    assert status.display_text("Server name", 7) == "Server"
    assert status.client_version("15.25.1") == "15.25.1"
    assert status.experience_rate(" x2.5 ") == "2.5x"


def test_resolver_rejects_mixed_answers_and_rebinding(monkeypatch):
    async def check():
        resolver = AsyncMock(
            side_effect=[
                [(0, 0, 0, "", ("8.8.8.8", 7171))] * 2,
                [(0, 0, 0, "", ("8.8.8.8", 7171)), (0, 0, 0, "", ("10.0.0.1", 7171))],
                [],
            ]
        )
        monkeypatch.setattr(asyncio.get_running_loop(), "getaddrinfo", resolver)
        assert await status.resolve("status.example", 7171) == [ipaddress.ip_address("8.8.8.8")]
        resolver.assert_awaited_with(
            "status.example", 7171, type=socket.SOCK_STREAM, proto=socket.IPPROTO_TCP
        )
        with pytest.raises(status.StatusError, match="blocked_endpoint"):
            await status.resolve("status.example", 7171)
        with pytest.raises(status.StatusError, match="unreachable"):
            await status.resolve("status.example", 7171)

    asyncio.run(check())


@pytest.mark.parametrize("response", [TFS, CANARY, b"x" * (status.MAX_RESPONSE + 1), b""])
def test_wire_and_size_limit(monkeypatch, response):
    async def check():
        async def fixture(reader, writer):
            assert await reader.readexactly(8) == bytes.fromhex("0600ffff696e666f")
            writer.write(response)
            await writer.drain()
            writer.close()
            await writer.wait_closed()

        listener = await asyncio.start_server(fixture, "127.0.0.1", 0)
        async with listener:
            port = listener.sockets[0].getsockname()[1]
            destination = ipaddress.ip_address("8.8.8.8")
            open_local = asyncio.open_connection
            connect = AsyncMock(side_effect=lambda *_: None)

            async def bridge(ip, requested_port):
                await connect(ip, requested_port)
                return await open_local("127.0.0.1", requested_port)

            monkeypatch.setattr(status, "resolve", AsyncMock(return_value=[destination]))
            monkeypatch.setattr(asyncio, "open_connection", bridge)
            allow = AsyncMock()
            if response in (TFS, CANARY):
                assert await status.probe("host.example", port, allow) == status.parse_status(
                    response, "host.example"
                )
            else:
                with pytest.raises(status.StatusError, match="invalid_status"):
                    await status.probe("host.example", port, allow)
            allow.assert_awaited_once_with(destination, port)
            connect.assert_awaited_once_with(str(destination), port)

    asyncio.run(check())


@pytest.mark.parametrize("error", [OSError("refused"), TimeoutError()])
def test_network_error(monkeypatch, error):
    monkeypatch.setattr(status, "resolve", AsyncMock(side_effect=error))
    with pytest.raises(status.StatusError, match="unreachable"):
        asyncio.run(status.probe("host.example", 7171, AsyncMock()))
