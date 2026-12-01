"""Build small TrueType subsets of Noto Sans CJK TC for the ISEP résumé PDF.

Chromium embeds CFF (.otf/.ttc) and variable fonts as Type 3 fonts, which made the
Chinese PDF ~2.4 MB. A static TrueType subset is embedded as a compact CID font with
a proper text layer instead.

usage: python3 print-fonts.py <chars.txt> <out-dir>
writes <out-dir>/print-tc-400.ttf and print-tc-700.ttf
"""
import sys
from fontTools.ttLib import TTFont, newTable
from fontTools import subset
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.ttGlyphPen import TTGlyphPen

FACES = {400: 'NotoSansCJK-Regular.ttc', 700: 'NotoSansCJK-Bold.ttc'}
DIRS = ['/usr/share/fonts/opentype/noto/', '/usr/share/fonts/truetype/noto/']


def find(name):
    import os
    for d in DIRS:
        if os.path.exists(d + name):
            return d + name
    raise SystemExit('missing ' + name)


def tc_index(path):
    from fontTools.ttLib import TTCollection
    for i, f in enumerate(TTCollection(path).fonts):
        if 'TC' in f['name'].getDebugName(1) and 'Mono' not in f['name'].getDebugName(1):
            return i
    raise SystemExit('no TC face in ' + path)


def to_truetype(font):
    order = font.getGlyphOrder()
    gs = font.getGlyphSet()
    glyf = newTable('glyf')
    glyf.glyphOrder = order
    glyf.glyphs = {}
    for name in order:
        pen = TTGlyphPen(gs)
        gs[name].draw(Cu2QuPen(pen, 1.0, reverse_direction=True))
        glyf.glyphs[name] = pen.glyph()
    font['loca'] = newTable('loca')
    font['glyf'] = glyf
    del font['CFF ']
    if 'VORG' in font:
        del font['VORG']
    glyf.compile(font)
    hmtx = font['hmtx']
    for name, g in glyf.glyphs.items():
        adv, _ = hmtx.metrics[name]
        hmtx.metrics[name] = (adv, g.xMin if g.numberOfContours else 0)
    maxp = newTable('maxp')
    maxp.tableVersion = 0x00010000
    for k in ('maxZones',):
        setattr(maxp, k, 1)
    for k in ('maxTwilightPoints', 'maxStorage', 'maxFunctionDefs', 'maxInstructionDefs',
              'maxStackElements', 'maxSizeOfInstructions', 'maxComponentElements'):
        setattr(maxp, k, 0)
    font['maxp'] = maxp
    post = font['post']
    post.formatType = 3.0
    post.extraNames, post.mapping = [], {}
    font.sfntVersion = '\x00\x01\x00\x00'


def main(chars_file, out):
    text = open(chars_file, encoding='utf-8').read()
    text = ''.join(sorted({c for c in text if ord(c) >= 0x20} | set(map(chr, range(0x20, 0x7f)))))   # every character on the sheets (Latin headings still use Jost)
    for w, name in FACES.items():
        path = find(name)
        font = TTFont(path, fontNumber=tc_index(path))
        opts = subset.Options()
        opts.layout_features = ['*']
        opts.name_IDs = ['*']
        opts.notdef_outline = True
        opts.desubroutinize = True
        sub = subset.Subsetter(opts)
        sub.populate(text=text)
        sub.subset(font)
        to_truetype(font)
        font.save(f'{out}/print-tc-{w}.ttf')
        print(f'print-tc-{w}.ttf: {len(text)} chars')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
