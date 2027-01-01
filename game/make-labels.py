"""Regenerate the label face from the bundled Space Grotesk. See dist/font.txt.

Optional offline asset step, separate from the game build.
    python3 -m pip install 'fonttools[woff]'
    python3 make-labels.py
"""
from pathlib import Path
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

dist = Path(__file__).resolve().parent / 'dist'
font = instantiateVariableFont(TTFont(dist / 'type.woff2', recalcTimestamp=False), {'wght': 630})
del font['STAT']
names = font['name']
for key, text in {1: 'Selene Label', 2: 'Regular', 3: '1.000;SeleneLabel',
                  4: 'Selene Label', 5: 'Version 1.000', 6: 'SeleneLabel',
                  13: 'Licensed under the SIL Open Font License, Version 1.1.',
                  14: 'https://openfontlicense.org/'}.items():
    names.setName(text, key, 3, 1, 0x409)

# Use the typeface's drawn tabular figures even in canvas labels without
# OpenType controls. Lower its denominator forms to make O₂ and H₂O.
gsub = font['GSUB'].table
def alternates(tag):
    feature = next(r.Feature for r in gsub.FeatureList.FeatureRecord if r.FeatureTag == tag)
    return {a: b for i in feature.LookupListIndex
            for table in gsub.LookupList.Lookup[i].SubTable for a, b in table.mapping.items()}

tabular, denominator = alternates('tnum'), alternates('dnom')
glyphs = font.getGlyphSet()
for digit in range(10):
    code = 48 + digit
    base = font.getBestCmap()[code]
    source = denominator[base]
    sub = f'sub{digit}'
    pen = TTGlyphPen(glyphs)
    glyphs[source].draw(TransformPen(pen, (1, 0, 0, 1, 0, -font['OS/2'].ySubscriptYOffset)))
    font['glyf'][sub] = pen.glyph()
    font['hmtx'][sub] = font['hmtx'][source]
    for table in font['cmap'].tables:
        if table.isUnicode():
            table.cmap[code] = tabular[base]
            table.cmap[0x2080 + digit] = sub

font.save(dist / 'labels.woff2')
