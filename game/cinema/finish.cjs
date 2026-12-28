const { createCanvas, Path2D, GlobalFonts } = require('@napi-rs/canvas'),
  fs = require('fs')
GlobalFonts.registerFromPath('../dist/type.woff2', 'SpaceGrotesk')
const C = createCanvas(1920, 1080),
  p = C.getContext('2d')
p.fillStyle = '#fff'
p.save()
p.translate(960 - 88, 282)
p.scale(3.67, 3.67)
p.fill(new Path2D('M42 25A18 18 0 1 1 23 6C8 12 12 40 33 33Q39 31 42 25'))
p.lineWidth = 1.8
p.strokeStyle = '#fff'
p.stroke(new Path2D('M8 41 40 7'))
p.fillStyle = '#ffb344'
p.beginPath()
p.arc(35, 12, 4, 0, Math.PI * 2)
p.fill()
p.restore()
function title(text, font, track, y, color) {
  p.font = font
  p.fillStyle = color
  p.textAlign = 'center'
  let cw = [...text].map((ch) => p.measureText(ch).width)
  let x = 960 - (cw.reduce((s, d) => s + d, 0) + (cw.length - 1) * track) / 2
  for (let i = 0; i < text.length; i++) {
    p.fillText(text[i], x + cw[i] / 2, y)
    x += cw[i] + track
  }
}
title('SELENE', 'bold 114px SpaceGrotesk', 32, 614, '#f7faff')
title('FIRST LIGHT', 'bold 32px SpaceGrotesk', 11, 705, '#ffb344')
fs.writeFileSync('title.png', C.toBuffer('image/png'))
