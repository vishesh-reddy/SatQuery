import hashlib
from io import BytesIO

from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps

from .contracts import Inspection

MAX_BYTES = 20 * 1024 * 1024
MAX_PIXELS = 16_000_000
FORMATS = ("JPEG", "PNG", "WEBP")


def decode(upload: UploadFile) -> tuple[Inspection, Image.Image]:
    data = upload.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Image exceeds 20 MiB.")
    try:
        with Image.open(BytesIO(data), formats=FORMATS) as src:
            if src.width * src.height > MAX_PIXELS:
                raise HTTPException(413, "Image exceeds 16 megapixels.")
            if getattr(src, "n_frames", 1) != 1:
                raise HTTPException(415, "Animated or multi-frame images are unsupported.")
            src.load()
            rgb = ImageOps.exif_transpose(src).convert("RGB")
            rgb.info.clear()
            return Inspection(
                format=src.format,
                width=rgb.width,
                height=rgb.height,
                size_bytes=len(data),
                sha256=hashlib.sha256(data).hexdigest(),
            ), rgb
    except Image.DecompressionBombError as exc:
        raise HTTPException(413, "Image exceeds the pixel limit.") from exc
    except (OSError, ValueError, SyntaxError, EOFError) as exc:
        raise HTTPException(415, "Expected a readable JPEG, PNG or WebP image.") from exc
