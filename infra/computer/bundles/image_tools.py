"""RunOrgs Image Tools. Open a local PNG/JPEG and save a transformed copy."""
from io import BytesIO
import sys
from PIL import Image, ImageOps

sys.path.insert(0, "/opt/runorgs/bundles")
from common import BLUE, MAX_BYTES, MUTED, Window, export, read_file


class ImageTools(Window):
    title = "Image Tools"
    extensions = (".png", ".jpg", ".jpeg")
    help = "Choose a PNG or JPEG.    ↑ ↓  Select     Enter  Open     F5  Refresh     Esc  Close"
    original = image = None
    path = ""

    def choose(self, path):
        data = read_file(path, MAX_BYTES)
        try:
            with Image.open(BytesIO(data), formats=("PNG", "JPEG")) as photo:
                if photo.width * photo.height > 8_000_000:
                    raise ValueError("Use an image with at most 8 million pixels.")
                loaded = ImageOps.exif_transpose(photo).convert("RGBA")
        except (OSError, Image.DecompressionBombError, SyntaxError) as exc:
            raise ValueError("Unable to open this PNG or JPEG.") from exc
        loaded.info.clear()
        self.original = self.image = loaded
        self.path = path
        self.status = "R  Rotate     M  Mirror     G  Grayscale     H  Half size     U  Reset     S  Save a new PNG"

    def shortcut(self, key):
        if self.image is None:
            return
        if key == "r":
            self.image = self.image.transpose(Image.Transpose.ROTATE_270)
        elif key == "m":
            self.image = ImageOps.mirror(self.image)
        elif key == "g":
            gray = ImageOps.grayscale(self.image)
            self.image = Image.merge("RGBA", (gray, gray, gray, self.image.getchannel("A")))
        elif key == "h":
            size = tuple(max(1, n // 2) for n in self.image.size)
            self.image = self.image.resize(size, Image.Resampling.LANCZOS)
        elif key == "u":
            self.image = self.original
        elif key == "s":
            output = BytesIO()
            self.image.save(output, format="PNG")
            self.status = "Saved  " + export("Pictures", "edited", ".png", output.getvalue())
            self.refresh()

    def body(self):
        for key, text, x, width in [
            ("r", "Rotate 90°", 268, 114), ("m", "Mirror", 391, 91), ("g", "Grayscale", 491, 109),
            ("h", "Half size", 609, 100), ("u", "Reset", 718, 85), ("s", "Save PNG copy", 850, 155)
        ]:
            self.button(x, width, text, lambda k=key: self.shortcut(k), key == "s", self.image is not None)
        if self.image is None:
            self.label(304, 269, "Edit an image", 26, BLUE, "bold")
            self.label(304, 317, "Choose a PNG or JPEG from your employee folders.")
            self.label(304, 345, "Save a new PNG in Pictures. The original stays unchanged.")
            self.label(304, 389, "Up to 4 MiB and 8 million pixels", 13, MUTED)
            return
        self.label(270, 88, self.path, 14, style="bold", width=553)
        self.label(852, 88, f"{self.image.width} × {self.image.height} px", 13, MUTED)
        self.draw.rounded_rectangle((267, 111, 1006, 594), 7, fill="#edf1f6")
        preview = self.image.copy()
        preview.thumbnail((718, 464), Image.Resampling.LANCZOS)
        self.canvas.paste(preview, (637 - preview.width // 2, 352 - preview.height // 2), preview)


ImageTools().run()
