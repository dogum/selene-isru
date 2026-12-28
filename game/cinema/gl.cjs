// Offline GLES adapter for this game and the pinned Three.js release.
// Numeric GL names are sufficient except for framebuffers, which Three
// uses as WeakMap keys. Keep native handles out of the browser bundle.
process.env.EGL_PLATFORM = 'surfaceless'
process.env.LIBGL_ALWAYS_SOFTWARE = '1'
const k = require('koffi'),
  { GL } = require('@luma.gl/constants'),
  lib = k.load('libGLESv2.so.2'),
  eg = k.load('libEGL.so.1')
const W = +process.env.W || 1280,
  H = +process.env.H || Math.round((W * 9) / 16)
if (![W, H].every((x) => Number.isInteger(x) && x >= 16 && x <= 4096)) throw Error('Invalid render size')
const p = 'void *',
  i = 'int',
  f = 'float',
  s = 'str',
  u = 'uint',
  z = 'intptr_t',
  b = 'uint8_t',
  v = 'void'
const egl = (n, r, ...a) => eg.func('egl' + n, r, a)
let d = egl('GetDisplay', p, p)(null),
  cfg = [null],
  N = new Int32Array(1)
if (!egl('Initialize', i, p, p, p)(d, null, null)) throw Error('init')
egl(
  'ChooseConfig',
  i,
  p,
  p,
  '_Out_ void **',
  i,
  p,
)(
  d,
  new Int32Array([0x3033, 1, 0x3040, 64, 0x3025, 24, 0x3024, 8, 0x3023, 8, 0x3022, 8, 0x3021, 8, 0x3038]),
  cfg,
  1,
  N,
)
if (!N[0]) throw Error('Missing EGL pbuffer config')
const ctx = egl('CreateContext', p, p, p, p, p)(d, cfg[0], null, new Int32Array([0x3098, 3, 0x3038]))
const surf = egl(
  'CreatePbufferSurface',
  p,
  p,
  p,
  p,
)(d, cfg[0], new Int32Array([0x3057, W, 0x3056, H, 0x3038]))
if (!ctx || !surf || !egl('MakeCurrent', i, p, p, p, p)(d, surf, surf, ctx)) throw Error('makecurrent')
const fn = (n, r, ...a) => lib.func('gl' + n, r, a)
let g = {
  ...GL,
  drawingBufferWidth: W,
  drawingBufferHeight: H,
  getContextAttributes: () => ({ alpha: false, antialias: false }),
  getShaderPrecisionFormat: () => ({ rangeMin: 127, rangeMax: 127, precision: 23 }),
  isContextLost: () => false,
  getParameter(n) {
    if ([7936, 7937, 7938, 35724].includes(n)) return getstr(n)
    let r = new Int32Array(16)
    getint(n, r)
    return n === GL.VIEWPORT || n === GL.SCISSOR_BOX ? r.subarray(0, 4) : r[0]
  },
}
const getint = fn('GetIntegerv', v, u, p),
  getstr = fn('GetString', s, u)
console.log(g.getParameter(g.VERSION), g.getParameter(g.RENDERER))
const exts = new Set(
  getstr(7939)
    .split(' ')
    .map((t) => t.slice(3)),
)
g.getExtension = (n) =>
  n === 'WEBGL_debug_renderer_info'
    ? { UNMASKED_RENDERER_WEBGL: 7937 }
    : exts.has(n)
      ? { TEXTURE_MAX_ANISOTROPY_EXT: 34046, MAX_TEXTURE_MAX_ANISOTROPY_EXT: 34047 }
      : null
g.getSupportedExtensions = () => [...exts]
let chars = { i, u, z, f, b, p, s, v }
// First letter is the return type. Subsequent letters describe GLES arguments.
const signatures = {
  getError: 'u',
  createShader: 'uu',
  createProgram: 'u',
  attachShader: 'vuu',
  linkProgram: 'vu',
  compileShader: 'vu',
  useProgram: 'vu',
  deleteShader: 'vu',
  deleteProgram: 'vu',
  getUniformLocation: 'ius',
  getAttribLocation: 'ius',
  bindAttribLocation: 'vuus',
  enable: 'vu',
  disable: 'vu',
  frontFace: 'vu',
  cullFace: 'vu',
  activeTexture: 'vu',
  scissor: 'viiii',
  viewport: 'viiii',
  clearColor: 'vffff',
  clearDepthf: 'vf',
  clearStencil: 'vi',
  depthMask: 'vb',
  colorMask: 'vbbbb',
  stencilMask: 'vu',
  stencilFunc: 'vuiu',
  stencilOp: 'vuuu',
  clear: 'vu',
  depthFunc: 'vu',
  blendEquation: 'vu',
  blendEquationSeparate: 'vuu',
  blendFunc: 'vuu',
  blendFuncSeparate: 'vuuuu',
  blendColor: 'vffff',
  polygonOffset: 'vff',
  lineWidth: 'vf',
  bindBuffer: 'vuu',
  bindVertexArray: 'vu',
  bindTexture: 'vuu',
  bindFramebuffer: 'vuu',
  bindRenderbuffer: 'vuu',
  renderbufferStorage: 'vuuii',
  framebufferTexture2D: 'vuuuui',
  framebufferRenderbuffer: 'vuuuu',
  checkFramebufferStatus: 'uu',
  texParameteri: 'vuui',
  texParameterf: 'vuuf',
  pixelStorei: 'vui',
  generateMipmap: 'vu',
  enableVertexAttribArray: 'vu',
  disableVertexAttribArray: 'vu',
  vertexAttribDivisor: 'vuu',
  drawArrays: 'vuii',
  drawArraysInstanced: 'vuiii',
  readPixels: 'viiiiuup',
  readBuffer: 'vu',
  finish: 'v',
  flush: 'v',
  texStorage2D: 'vuiuii',
  texStorage3D: 'vuiuiii',
  copyTexSubImage2D: 'vuiiiiiii',
  blitFramebuffer: 'viiiiiiiiuu',
}
for (const [n, signature] of Object.entries(signatures)) {
  const [result, ...args] = signature
  g[n === 'clearDepthf' ? 'clearDepth' : n] = fn(
    n[0].toUpperCase() + n.slice(1),
    chars[result],
    ...args.map((x) => chars[x]),
  )
}
for (let n of ['Buffer', 'VertexArray', 'Texture', 'Framebuffer', 'Renderbuffer']) {
  const gen = fn('Gen' + n + 's', v, i, p),
    del = fn('Delete' + n + 's', v, i, p)
  g['create' + n] = () => {
    let id = new Uint32Array(1)
    gen(1, id)
    return n === 'Framebuffer' ? new Number(id[0]) : id[0]
  }
  g['delete' + n] = (id) => del(1, Uint32Array.of(id))
}
for (let n of ['Shader', 'Program']) {
  const param = fn('Get' + n + 'iv', v, u, u, p),
    log = fn('Get' + n + 'InfoLog', v, u, i, p, p)
  g['get' + n + 'Parameter'] = (id, what) => {
    let a = new Int32Array(1)
    param(id, what, a)
    return a[0]
  }
  g['get' + n + 'InfoLog'] = (id) => {
    let buf = Buffer.alloc(8192)
    log(id, 8192, null, buf)
    let msg = buf.toString().split('\0')[0]
    if (msg) console.log(msg.slice(0, 300))
    return msg
  }
}
for (let name of ['Uniform', 'Attrib']) {
  const get = fn('GetActive' + name, v, u, u, i, p, p, p, p)
  g['getActive' + name] = (id, j) => {
    let buf = Buffer.alloc(256),
      a = new Int32Array(1),
      t = new Int32Array(1)
    get(id, j, 256, null, a, t, buf)
    return { name: buf.toString().split('\0')[0], size: a[0], type: t[0] }
  }
}
const src = fn('ShaderSource', v, u, i, 'const char **', p)
g.shaderSource = (id, str) => src(id, 1, [str], null)
for (let d = 1; d <= 4; d++) {
  for (let ty of ['f', 'i', 'ui']) {
    const tp = ty === 'f' ? f : ty === 'i' ? i : u,
      A = ty === 'f' ? Float32Array : ty === 'i' ? Int32Array : Uint32Array
    const func = fn('Uniform' + d + ty + 'v', v, i, i, p)
    g['uniform' + d + ty + 'v'] = (loc, a) => func(loc, a.length / d, a instanceof A ? a : new A(a))
    g['uniform' + d + ty] = fn('Uniform' + d + ty, v, i, ...Array(d).fill(tp))
  }
  if (d > 1) {
    let func = fn('UniformMatrix' + d + 'fv', v, i, i, b, p)
    g['uniformMatrix' + d + 'fv'] = (loc, tr, a) =>
      func(loc, a.length / (d * d), +tr, a instanceof Float32Array ? a : new Float32Array(a))
  }
}
const data = fn('BufferData', v, u, z, p, u),
  sub = fn('BufferSubData', v, u, z, z, p),
  draw = fn('DrawElements', v, u, i, u, z),
  inst = fn('DrawElementsInstanced', v, u, i, u, z, i),
  va = fn('VertexAttribPointer', v, u, i, u, b, i, z)
g.bufferData = (target, a, usage) => data(target, a.byteLength ?? a, typeof a === 'number' ? null : a, usage)
g.bufferSubData = (t, o, a, offset = 0, count) => {
  if (offset || count) a = a.subarray(offset, offset + count)
  sub(t, o, a.byteLength, a)
}
g.drawElements = draw
g.drawElementsInstanced = inst
g.vertexAttribPointer = (a, x, y, m, t, o) => va(a, x, y, +m, t, o)
const buffers = fn('DrawBuffers', v, i, p)
g.drawBuffers = (arr) => buffers(arr.length, new Uint32Array(arr))
let flip = false
const ps = g.pixelStorei
g.pixelStorei = (t, n) => {
  if (t === 37440) flip = !!n
  else if (t < 37440) ps(t, +n)
}
for (const name of ['TexImage2D', 'TexSubImage2D']) {
  let func = fn(name, v, u, i, i, i, i, i, u, u, p)
  g[name[0].toLowerCase() + name.slice(1)] = (...args) => {
    let a = args.pop()
    if (a && a.getContext) {
      const w = a.width,
        h = a.height,
        pix = a.getContext('2d').getImageData(0, 0, w, h).data
      if (flip) {
        a = Buffer.allocUnsafe(w * h * 4)
        for (let y = 0; y < h; y++) a.set(pix.subarray(y * w * 4, (y + 1) * w * 4), (h - y - 1) * w * 4)
      } else a = pix
      if (args.length < 8)
        args.splice(name === 'TexImage2D' ? 3 : 4, 0, ...(name === 'TexImage2D' ? [w, h, 0] : [w, h]))
    }
    func(...args, a)
  }
}
g.texImage3D = fn('TexImage3D', v, u, i, i, i, i, i, i, u, u, p)
// Coerce WebGL null handles and booleans to the matching GL values.
const numericArgs = [
  'uniform1i',
  'bindTexture',
  'bindFramebuffer',
  'bindBuffer',
  'bindVertexArray',
  'bindRenderbuffer',
  'useProgram',
  'depthMask',
  'colorMask',
]
for (let name of numericArgs) {
  const method = g[name]
  g[name] = (...args) => method(...args.map((x) => +x))
}
module.exports = { gl: g, W, H }
