"""Local Firefox CONNECT transport for an isolated guest. No direct egress.

Framing is kind:u8, connection:u32, length:u32, opaque bytes. The trusted
host decides whether each tunnel is permitted and pins its destination.
Only an anonymous CONNECT authority crosses the pipe ahead of TLS.
"""
import asyncio
import re
import struct
import sys

READY, OPEN, ACCEPT, DATA, END = range(5)
HEADER = struct.Struct("!BII")
BLOCK = 32768
MAX_CLIENTS = 64
AUTHORITY = re.compile(rb"CONNECT ([a-zA-Z0-9.-]{1,253}:443) HTTP/1\.[01]")
DENIED = b"HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
CONNECTED = b"HTTP/1.1 200 Connection Established\r\n\r\n"


async def main(port):
    loop = asyncio.get_running_loop()
    inbound = asyncio.StreamReader()
    await loop.connect_read_pipe(lambda: asyncio.StreamReaderProtocol(inbound), sys.stdin.buffer)
    pipe, flow = await loop.connect_write_pipe(asyncio.streams.FlowControlMixin, sys.stdout.buffer)
    outbound = asyncio.StreamWriter(pipe, flow, None, loop)
    clients = {}
    next_id = 0
    opened = 0

    async def send(kind, key, data=b""):
        outbound.write(HEADER.pack(kind, key, len(data)) + data)
        await outbound.drain()

    async def accept(reader, writer):
        nonlocal opened, next_id
        if opened >= MAX_CLIENTS:
            writer.close()
            return
        opened += 1
        key = None
        accepted = False
        try:
            raw = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), timeout=8)
            first, _, _ = raw.partition(b"\r\n")
            match = AUTHORITY.fullmatch(first)
            if not match:
                return
            next_id = (next_id % 0xffffffff) + 1
            key = next_id
            granted = loop.create_future()
            clients[key] = (writer, granted)
            await send(OPEN, key, match[1])
            if not await asyncio.wait_for(granted, timeout=14):
                return
            accepted = True
            writer.write(CONNECTED)
            await writer.drain()
            while key in clients:
                chunk = await reader.read(BLOCK)
                if not chunk:
                    break
                await send(DATA, key, chunk)
        except (OSError, asyncio.IncompleteReadError, asyncio.LimitOverrunError, asyncio.TimeoutError):
            pass
        finally:
            opened -= 1
            if not accepted and not writer.is_closing():
                writer.write(DENIED)
            writer.close()
            if clients.pop(key, None):
                await send(END, key)

    server = await asyncio.start_server(accept, host="127.0.0.1", port=port, limit=16384)
    async with server:
        await send(READY, server.sockets[0].getsockname()[1])
        while True:
            kind, key, size = HEADER.unpack(await inbound.readexactly(HEADER.size))
            if size > BLOCK or kind not in (ACCEPT, END, DATA):
                break
            payload = await inbound.readexactly(size)
            if key not in clients:
                continue
            writer, granted = clients[key]
            if kind == ACCEPT and not granted.done():
                granted.set_result(True)
            elif kind == DATA and writer.transport.get_write_buffer_size() < 2 * 1024 * 1024:
                writer.write(payload)
            else:
                clients.pop(key)
                if not granted.done():
                    granted.set_result(False)
                else:
                    writer.close()
                if kind == DATA:
                    await send(END, key)


if __name__ == "__main__":
    # Tests can use an ephemeral loopback port. No externally bound listener.
    try:
        asyncio.run(main(0 if sys.argv[1:] == ["--ephemeral"] else 7888))
    except (OSError, asyncio.IncompleteReadError, KeyboardInterrupt):
        pass
