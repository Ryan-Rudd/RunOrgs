"""Strict CSV preview and grouped totals. No evaluation, shell or external data."""
import csv
from decimal import Decimal
from io import StringIO
import os
import re
import stat
import sys

MAX = 4 * 1024 * 1024


def rows(data):
    if len(data) > MAX or b'\0' in data:
        raise ValueError("Use a UTF-8 CSV up to 4 MiB.")
    reader = csv.reader(StringIO(data.decode('utf-8-sig'), newline=''), strict=True)
    header = next(reader, [])
    if not header or len(header) > 128 or len(header) != len(set(header)) or any(not safe(t) for t in header):
        raise ValueError("Use unique, plain-text column titles.")
    yield header
    for i, row in enumerate(reader):
        if len(row) != len(header) or i >= 50000:
            raise ValueError("Use up to 50,000 rows of the same width.")
        yield row


def safe(text):
    # Spreadsheet programs may interpret even quoted fields as formulas.
    return (text.strip() and text.isprintable() and len(text) <= 256
            and text.lstrip()[0] not in '=+-@＝＋－＠')


def summarize(data, group, column):
    reader = rows(data)
    header = next(reader)
    if group == column or not (0 < len(group) <= 96 and 0 < len(column) <= 96):
        raise ValueError("Choose two columns.")
    key, amount = header.index(group), header.index(column)
    totals = {}
    for row in reader:
        label, value = row[key], row[amount].strip()
        if not safe(label) or not re.fullmatch(r'-?[0-9]{1,14}(?:\.[0-9]{1,8})?', value):
            raise ValueError("Choose a plain-text group and a decimal value.")
        totals[label] = totals.get(label, Decimal(0)) + Decimal(value)
    output = StringIO(newline='')
    writer = csv.writer(output, lineterminator='\n')
    writer.writerow([group, column])
    for label, total in totals.items():
        writer.writerow([label, format(total, 'f')])
    result = output.getvalue().encode()
    if len(result) > MAX:
        raise ValueError("The result exceeds 4 MiB.")
    return result, len(totals)


def selfcheck():
    if summarize(b'k,x\na,1.2\na,3.4\n', 'k', 'x') != (b'k,x\na,4.6\n', 1):
        raise RuntimeError("CSV verification failed.")


def transform(q):
    for path in [q['input'], q['output']]:
        if not re.fullmatch(r'Documents/[A-Za-z0-9][A-Za-z0-9 _.-]{0,89}\.csv', path):
            raise ValueError("Use a CSV in Documents.")
    folder = os.open('/home/employee/Documents', os.O_DIRECTORY | os.O_NOFOLLOW | os.O_RDONLY)
    try:
        src = os.open(q['input'][10:], os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=folder)
        with os.fdopen(src, 'rb') as file:
            info = os.fstat(src)
            if info.st_nlink != 1 or not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid():
                raise ValueError("Use a private, regular file.")
            output, count = summarize(file.read(MAX + 1), q['group'], q['column'])
        dst = os.open(q['output'][10:], os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600, dir_fd=folder)
        with os.fdopen(dst, 'wb') as file:
            file.write(output)
            file.flush()
            os.fsync(dst)
        return dict(path=q['output'], count=count)
    finally:
        os.close(folder)


def launch():
    sys.path.insert(0, '/opt/runorgs/bundles')
    from common import Window, read_file, BLUE, MUTED

    class Viewer(Window):
        title = 'CSV Preview'
        extensions = ('.csv',)
        help = 'Choose a UTF-8 file.    ↑ ↓  Select    Enter  Open    F5  Refresh    Esc  Close'
        preview = []

        def choose(self, path):
            self.preview = []
            try:
                for n, row in enumerate(rows(read_file(path, MAX))):
                    if n < 13:
                        self.preview.append(row)
                self.status = f'{n:,} records   ·   {len(self.preview[0])} columns   ·   {path}'
            except (csv.Error, UnicodeError, ValueError):
                self.preview = []
                self.status = 'Check for a unique header, even rows and UTF-8 encoding.'

        def shortcut(self, key):
            pass

        def body(self):
            self.label(283, 32, 'First 12 records and 5 columns', color=MUTED)
            if not self.preview:
                self.label(281, 123, 'Choose a CSV file to check its structure.', 18, BLUE)
            for r, row in enumerate(self.preview):
                for c, cell in enumerate(row[:5]):
                    self.label(281+145*c, 90+40*r, cell[:64], 14, BLUE if not r else MUTED, width=138)

    Viewer().run()


if __name__ == '__main__':
    selfcheck()
    if sys.argv[-1] != '--check':
        launch()
