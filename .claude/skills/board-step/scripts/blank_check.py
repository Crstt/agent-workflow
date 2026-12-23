"""Flag screenshots of a page that did not render: near-uniform pixels.

Usage: python blank_check.py <png>...   Exit 1 if any image is blank or missing.
"""
import sys
from PIL import Image, ImageStat

BLANK_STDDEV = 4.0

bad = False
for path in sys.argv[1:]:
    try:
        stddev = ImageStat.Stat(Image.open(path).convert("L")).stddev[0]
    except OSError as e:
        print(f"MISSING {path}: {e}")
        bad = True
        continue
    blank = stddev < BLANK_STDDEV
    bad |= blank
    print(f"{'BLANK' if blank else 'ok'} {path} (stddev {stddev:.1f})")
sys.exit(1 if bad else 0)
