"""Guest end of the desktop HTTPS relay. No authority to open external sockets.

The host checks every frame, hostname, TLS hello and DNS answer independently.
No request headers or HTTP content leave this process. Only TLS streams cross
the exec pipe after the host has accepted a CONNECT destination.
"""
import itertools
import re
import socket
import struct
import sys
import threading

READY, OPEN, DATA, CLOSE = range(4)
HEADER = struct.Struct("!BII")
clients = {}
sequence = itertools.count(1)
output = threading.Lock()
slots = threading.BoundedSemaphore(32)


def send(op, key, data=b""):
    with output:
        out = memoryview(HEADER.pack(op, key, len(data)) + data)
        while out:
            out = out[sys.stdout.buffer.write(out):]
        sys.stdout.buffer.flush()


def shutdown(client):
    try:
        client.shutdown(socket.SHUT_RDWR)
    except OSError:
        pass


def tunnel(client):
    key = next(sequence)
    try:
        client.settimeout(10)
        # An unbuffered reader leaves any pipelined TLS bytes in the socket.
        with client.makefile("rb", buffering=0) as source:
            request = source.readline(1024)
            match = re.fullmatch(rb"CONNECT ([A-Za-z0-9.-]{1,254}):443 HTTP/1\.[01]\r\n", request)
            size = 0
            while size < 16384:
                line = source.readline(4096)
                if line == b"\r\n":
                    break
                if not line.endswith(b"\r\n"):
                    return
                size += len(line)
            else:
                return
        if not match:
            client.sendall(b"HTTP/1.1 403 Public HTTPS only\r\nConnection: close\r\n\r\n")
            return
        clients[key] = [client, False]
        send(OPEN, key, match[1])
        client.settimeout(100)
        while data := client.recv(32768):
            send(DATA, key, data)
    except OSError:
        pass
    finally:
        shutdown(client)
        client.close()
        slots.release()
        if clients.pop(key, None):
            send(CLOSE, key)


def accept(server):
    while True:
        client, _ = server.accept()
        if not slots.acquire(blocking=False):
            client.close()
            continue
        threading.Thread(target=tunnel, args=(client,), daemon=True).start()


def main():
    with socket.socket() as server:
        server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        server.bind(("127.0.0.1", 17717))
        server.listen(32)
        send(READY, 0)
        threading.Thread(target=accept, args=(server,), daemon=True).start()
        while header := sys.stdin.buffer.read(HEADER.size):
            op, key, size = HEADER.unpack(header)
            if size > 65536 or op not in (OPEN, DATA, CLOSE):
                break
            data = sys.stdin.buffer.read(size)
            if len(data) != size:
                break
            pair = clients.get(key)
            if pair is None:
                continue
            client = pair[0]
            try:
                if op == OPEN:
                    pair[1] = True
                    client.sendall(b"HTTP/1.1 200 Connection established\r\n\r\n")
                elif op == DATA:
                    client.sendall(data)
                elif not pair[1]:
                    client.sendall(b"HTTP/1.1 403 Website unavailable\r\nConnection: close\r\n\r\n")
            except OSError:
                shutdown(client)
            if op == CLOSE:
                clients.pop(key, None)
                shutdown(client)


if __name__ == "__main__":
    main()
