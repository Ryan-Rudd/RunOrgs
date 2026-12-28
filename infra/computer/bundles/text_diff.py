"""RunOrgs Text Diff. Compare local UTF-8 files and export a unified diff."""
from difflib import unified_diff
import sys

sys.path.insert(0, "/opt/runorgs/bundles")
from common import BLUE, INK, MUTED, Window, export, read_file


class TextDiff(Window):
    title = "Text Diff"
    extensions = (".txt", ".md", ".csv", ".log", ".json", ".py", ".js", ".ts", ".html", ".css",
                  ".yaml", ".yml", ".xml", ".sql", ".diff", ".patch")
    help = "Choose the first file, then the second.    ↑ ↓  Select     Enter  Open     F5  Refresh     Esc  Close"

    def __init__(self):
        self.inputs = [None, None]
        self.next = self.top = self.left = 0
        self.changes = []
        super().__init__()

    def choose(self, path):
        try:
            text = read_file(path, 256 * 1024).decode("utf-8-sig")
        except UnicodeError as exc:
            raise ValueError("Choose a UTF-8 text file.") from exc
        lines = text.splitlines(keepends=True)
        if "\0" in text or len(lines) > 3000 or any(len(line) > 4096 for line in lines):
            raise ValueError("Use plain text with up to 3,000 lines of 4,096 characters each.")
        self.inputs[self.next] = (path, lines)
        self.next = 1 - self.next
        self.compare()

    def compare(self):
        self.changes = []
        self.top = self.left = 0
        if not all(self.inputs):
            self.status = "Select the other file to compare."
            return
        (a, old), (b, new) = self.inputs
        for line in unified_diff(old, new, fromfile=a, tofile=b):
            self.changes.append(line if line.endswith("\n") else line + "\n")
            if not line.endswith("\n"):
                self.changes.append("\\ No newline at end of file\n")
        self.status = ("Page Up / Down  Scroll     ← →  Pan     X  Swap     S  Save diff     C  Clear"
                       if self.changes else "These files contain the same text.")

    def shortcut(self, key):
        if key in ("a", "b"):
            self.next = int(key == "b")
        elif key in ("Next", "Prior"):
            self.top = max(0, min(len(self.changes) - 19, self.top + (15 if key == "Next" else -15)))
        elif key in ("Left", "Right"):
            end = max((len(line.expandtabs(4)) for line in self.changes), default=0)
            self.left = max(0, min(end - 88, self.left + (40 if key == "Right" else -40)))
        elif key == "x":
            self.inputs.reverse()
            self.next = 1 - self.next
            self.compare()
        elif key == "c":
            self.inputs = [None, None]
            self.changes = []
            self.next = 0
            self.status = self.help
        elif key == "s" and self.changes:
            data = "".join(self.changes).encode("utf-8")
            self.status = "Saved  " + export("Documents", "comparison", ".diff", data)
            self.refresh()

    def body(self):
        self.button(268, 129, "A   Original", lambda: self.shortcut("a"), self.next == 0)
        self.button(406, 129, "B   Revised", lambda: self.shortcut("b"), self.next == 1)
        self.button(545, 79, "Swap", lambda: self.shortcut("x"))
        self.button(634, 79, "Clear", lambda: self.shortcut("c"))
        self.button(858, 147, "Save diff", lambda: self.shortcut("s"), True, bool(self.changes))
        for i, item in enumerate(self.inputs):
            self.label(271, 88 + i * 25, "AB"[i], 13, BLUE, "bold")
            self.label(298, 88 + i * 25, item[0] if item else "Choose a file", 13, INK if item else MUTED, width=686)
        if not self.changes:
            if all(self.inputs):
                self.label(301, 303, "No differences", 24, BLUE, "bold")
            else:
                self.label(301, 274, "Compare two text files", 24, BLUE, "bold")
                self.label(301, 323, "Select an original file from the list, then select the revised file.")
                self.label(301, 351, "Save the changes as a unified diff in Documents.")
                self.label(301, 393, "UTF-8 text up to 256 KiB and 3,000 lines per file", 13, MUTED)
            return
        for i, line in enumerate(self.changes[self.top:self.top + 19]):
            y = 135 + i * 23
            fg, bg = {"+": ("#12673d", "#e4f6e9"), "-": ("#952b37", "#ffebec"),
                      "@": (BLUE, "#eaf2ff")}.get(line[0], (INK, "#ffffff"))
            self.draw.rectangle((261, y, 1013, y + 22), bg)
            self.label(270, y + 11, line.rstrip("\r\n").expandtabs(4)[self.left:self.left + 92], 13, fg, "mono")
        self.label(270, 591, f"Lines {self.top + 1}–{min(self.top + 19, len(self.changes))} of {len(self.changes)}", 12, MUTED)


TextDiff().run()
