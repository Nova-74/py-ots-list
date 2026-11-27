import asyncio
import ipaddress
import re
import socket
from dataclasses import dataclass
from urllib.parse import urlsplit
from xml.etree.ElementTree import ParseError

from defusedxml.common import DefusedXmlException
from defusedxml.ElementTree import fromstring

REQUEST = b"\x06\x00\xff\xffinfo"
MAX_RESPONSE = 65536
PROBE_TIMEOUT = 4
DNS_LABEL = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?")
NUMBER = re.compile(r"[0-9]{1,10}")
IPV4_SPECIAL = ipaddress.ip_network("192.0.0.0/24")
IPV6_PUBLIC = ipaddress.ip_network("2000::/3")


class StatusError(ValueError):
    pass


@dataclass(frozen=True)
class Status:
    name: str
    country: str
    client: str
    engine: str
    website: str
    experience: str
    players: int
    maximum: int
    peak: int


def normalize_host(value):
    host = value.strip().lower().removesuffix(".")
    if not host or len(host) > 253 or "%" in host or host.endswith("."):
        raise StatusError("invalid_endpoint")
    try:
        return ipaddress.ip_address(host).compressed
    except ValueError:
        try:
            host = host.encode("idna").decode("ascii")
        except UnicodeError as error:
            raise StatusError("invalid_endpoint") from error
        labels = host.split(".")
        if (
            len(labels) < 2
            or len(host) > 253
            or not all(map(DNS_LABEL.fullmatch, labels))
            or labels[-1].isdigit()
        ):
            raise StatusError("invalid_endpoint") from None
        return host


def public_ip(value):
    address = ipaddress.ip_address(value)
    if isinstance(address, ipaddress.IPv6Address):
        if address.ipv4_mapped:
            return public_ip(address.ipv4_mapped)
        if address not in IPV6_PUBLIC or address.sixtofour or address.teredo or address.is_site_local:
            raise StatusError("blocked_endpoint")
    elif address in IPV4_SPECIAL:
        raise StatusError("blocked_endpoint")
    if not address.is_global or address.is_multicast:
        raise StatusError("blocked_endpoint")
    return address


def website_url(value):
    try:
        parsed = urlsplit(value)
        if (
            parsed.scheme in {"https", "http"}
            and parsed.hostname
            and not parsed.username
            and not parsed.password
        ):
            return value[:200]
    except ValueError:
        pass
    return ""


def parse_status(raw, host):
    try:
        root = fromstring(raw, forbid_dtd=True, forbid_entities=True, forbid_external=True)
    except (ParseError, DefusedXmlException) as error:
        raise StatusError("invalid_status") from error
    players, info = root.find("players"), root.find("serverinfo")
    if root.tag != "tsqp" or players is None or info is None:
        raise StatusError("invalid_status")
    counts = [players.get(key, "") for key in ("online", "max", "peak")]
    if not all(map(NUMBER.fullmatch, counts)) or max(map(int, counts)) > 4294967295:
        raise StatusError("invalid_status")
    country = info.get("location", "").upper()
    rates = root.find("rates")
    return Status(
        info.get("servername", "").strip()[:120] or host[:120],
        country if re.fullmatch(r"[A-Z]{2}", country) else "",
        info.get("client", "")[:32],
        " ".join(filter(None, [info.get("server", ""), info.get("version", "")]))[:80],
        website_url(info.get("url", "")),
        rates.get("experience", "")[:32] if rates is not None else "",
        *map(int, counts),
    )


async def resolve(host, port):
    entries = await asyncio.get_running_loop().getaddrinfo(
        host, port, type=socket.SOCK_STREAM, proto=socket.IPPROTO_TCP
    )
    addresses = list(dict.fromkeys(public_ip(item[4][0]) for item in entries))
    if not addresses:
        raise StatusError("unreachable")
    return addresses


async def probe(host, port, allow_destination):
    try:
        async with asyncio.timeout(PROBE_TIMEOUT):
            addresses = await resolve(host, port)
            address = addresses[0]
            await allow_destination(address, port)
            reader, writer = await asyncio.open_connection(str(address), port)
            try:
                writer.write(REQUEST)
                await writer.drain()
                raw = bytearray()
                while chunk := await reader.read(min(8192, MAX_RESPONSE + 1 - len(raw))):
                    raw.extend(chunk)
                    if len(raw) > MAX_RESPONSE:
                        raise StatusError("invalid_status")
                return parse_status(raw, host)
            finally:
                writer.close()
    except (OSError, TimeoutError) as error:
        raise StatusError("unreachable") from error
