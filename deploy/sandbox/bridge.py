"""Byte bridges between the sandboxed app (no network of its own) and the host.

The app runs inside bubblewrap with a private, empty network namespace, so it cannot
reach this host's services, the home LAN or the tailnet. Two Unix sockets in a shared
runtime directory are its only way out:

  host mode   (outside the sandbox)
    --listen HOST:PORT  ->  app.sock          inbound web traffic (Tailscale Funnel -> app)
    egress.sock         ->  allow-listed CONNECT proxy (only e.g. www.strava.com:443,
                            and only if it resolves to a public internet address)

  inner mode  (inside the sandbox)
    app.sock            ->  127.0.0.1:APP_PORT    (the Next.js server)
    127.0.0.1:PROXY_PORT ->  egress.sock           (HTTPS_PROXY for the app's fetch calls)

Stdlib only; run with python3 -I.
"""

from __future__ import annotations

import argparse
import asyncio
import ipaddress
import os
import socket
import sys

BUF = 64 * 1024
HEAD_LIMIT = 8 * 1024
TIMEOUT = 15


def log(msg: str) -> None:
    print(f"bridge: {msg}", file=sys.stderr, flush=True)


async def pipe(reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
    try:
        while data := await reader.read(BUF):
            writer.write(data)
            await writer.drain()
    except (ConnectionError, asyncio.CancelledError):
        pass
    finally:
        try:
            writer.close()
        except Exception:
            pass


async def splice(a: tuple[asyncio.StreamReader, asyncio.StreamWriter], b: tuple[asyncio.StreamReader, asyncio.StreamWriter]) -> None:
    await asyncio.gather(pipe(a[0], b[1]), pipe(b[0], a[1]), return_exceptions=True)


def forward_to_unix(path: str):
    async def handle(reader, writer):
        try:
            upstream = await asyncio.wait_for(asyncio.open_unix_connection(path), TIMEOUT)
        except (OSError, asyncio.TimeoutError):
            writer.close()
            return
        await splice((reader, writer), upstream)

    return handle


def forward_to_tcp(host: str, port: int):
    async def handle(reader, writer):
        try:
            upstream = await asyncio.wait_for(asyncio.open_connection(host, port), TIMEOUT)
        except (OSError, asyncio.TimeoutError):
            writer.close()
            return
        await splice((reader, writer), upstream)

    return handle


def connect_proxy(allow: set[tuple[str, int]], limit: asyncio.Semaphore):
    async def deny(writer, why: str, status: str = "403 Forbidden"):
        log(f"egress denied: {why}")
        writer.write(f"HTTP/1.1 {status}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".encode())
        try:
            await writer.drain()
        finally:
            writer.close()

    async def handle(reader, writer):
        async with limit:
            try:
                head = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), TIMEOUT)
            except (asyncio.IncompleteReadError, asyncio.LimitOverrunError, asyncio.TimeoutError, ConnectionError):
                writer.close()
                return
            line = head.split(b"\r\n", 1)[0].decode("latin-1")
            parts = line.split()
            if len(parts) != 3 or parts[0] != "CONNECT":
                return await deny(writer, f"not a CONNECT request: {line[:80]!r}", "405 Method Not Allowed")
            host, _, port_s = parts[1].rpartition(":")
            host = host.strip("[]").lower()
            if not port_s.isdigit() or (host, int(port_s)) not in allow:
                return await deny(writer, f"{parts[1][:100]} is not on the allow list")
            try:
                up_r, up_w = await asyncio.wait_for(asyncio.open_connection(host, int(port_s)), TIMEOUT)
            except (OSError, asyncio.TimeoutError) as e:
                return await deny(writer, f"{host}: {e}", "502 Bad Gateway")
            peer = up_w.get_extra_info("peername")[0]
            if not ipaddress.ip_address(peer).is_global:
                up_w.close()
                return await deny(writer, f"{host} resolved to non-public {peer}")
            writer.write(b"HTTP/1.1 200 Connection Established\r\n\r\n")
            await writer.drain()
            await splice((reader, writer), (up_r, up_w))

    return handle


async def unix_server(handler, path: str):
    if os.path.exists(path):
        os.unlink(path)
    server = await asyncio.start_unix_server(handler, path, limit=HEAD_LIMIT)
    os.chmod(path, 0o600)
    return server


def split_hostport(value: str) -> tuple[str, int]:
    host, _, port = value.rpartition(":")
    return host, int(port)


async def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["host", "inner"])
    ap.add_argument("--app-sock", required=True)
    ap.add_argument("--egress-sock", required=True)
    ap.add_argument("--listen", help="host mode: public-facing HOST:PORT")
    ap.add_argument("--allow", action="append", default=[], help="host mode: HOST:PORT allowed through egress")
    ap.add_argument("--app-port", type=int, default=3000, help="inner mode: the app's port inside the sandbox")
    ap.add_argument("--proxy-port", type=int, default=3128, help="inner mode: local HTTPS_PROXY port")
    a = ap.parse_args()

    servers = []
    if a.mode == "host":
        host, port = split_hostport(a.listen)
        allow = {(h.lower(), p) for h, p in map(split_hostport, a.allow)}
        servers.append(await asyncio.start_server(forward_to_unix(a.app_sock), host, port, reuse_address=True))
        servers.append(await unix_server(connect_proxy(allow, asyncio.Semaphore(32)), a.egress_sock))
        log(f"host: {a.listen} -> {a.app_sock}; egress allow {sorted(allow)}")
    else:
        servers.append(await unix_server(forward_to_tcp("127.0.0.1", a.app_port), a.app_sock))
        servers.append(await asyncio.start_server(forward_to_unix(a.egress_sock), "127.0.0.1", a.proxy_port, family=socket.AF_INET))
        log(f"inner: {a.app_sock} -> 127.0.0.1:{a.app_port}; 127.0.0.1:{a.proxy_port} -> {a.egress_sock}")
    await asyncio.gather(*(s.serve_forever() for s in servers))


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
