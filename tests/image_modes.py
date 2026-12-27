"""Optional independent RGBA8 reference for tests/release.py --images (Pillow)."""
from hashlib import sha256
from io import BytesIO

from PIL import Image

from binary import change, sparse_triangle
from surfaces import paint


def charts():
    # Asymmetric rows catch accidental flips, transposition and row padding.
    for mode, fmt in [('L','PNG'), ('LA','PNG'), ('P','PNG'), ('RGBA','PNG'),
                      ('I;16','PNG'), ('L','JPEG'), ('RGB','JPEG')]:
        image = Image.new(mode, (19, 31))
        if mode == 'P':
            image.putpalette([j for i in range(256) for j in (i, 255-i, i//2)])
            image.info['transparency'] = 9
        for x in range(19):
            for y in range(31):
                v = (x+y*19) % 256
                if mode == 'I;16':
                    value = v*257
                elif len(image.getbands()) == 1:
                    value = v
                else:
                    value = (v, 255-v, v//2, v//3)[:len(image.getbands())]
                image.putpixel((x, y), value)
        stream = BytesIO()
        image.save(stream, format=fmt)
        data = change(sparse_triangle(), paint(stream.getvalue(), 'image/'+fmt.lower()))
        expected = None
        if fmt == 'PNG':
            if mode == 'I;16':
                pixels = bytes(c for y in range(31) for x in range(19)
                               for c in [image.getpixel((x,y)) >> 8]*3 + [255])
            else:
                pixels = image.convert('RGBA').tobytes()
            expected = sha256(pixels).hexdigest()
        yield mode.replace(';','-')+'-'+fmt, data, expected
