import { setup } from '../world.js'
import * as T from '../node_modules/three/build/three.module.js'
import { initial, act, tick } from '../sim.js'
import { expeditionDrive } from '../rover.js'
import { makeArrival } from '../arrival.js'
import { loadImage, createCanvas, ImageData, GlobalFonts } from '@napi-rs/canvas'
import { readFileSync, writeFileSync } from 'node:fs'
import { gl, W, H } from './gl.cjs'
const media = '../dist/'
GlobalFonts.registerFromPath(media + 'type.woff2', 'Sora')
Object.assign(globalThis, {
  window: globalThis,
  innerWidth: W,
  innerHeight: H,
  devicePixelRatio: 1,
  addEventListener() {},
  document: {
    createElement: (t) => createCanvas(256, 256),
    createElementNS: (n, t) => createCanvas(256, 256),
  },
  fetch: async (x) => new Response(readFileSync(media + x)),
})
T.TextureLoader.prototype.loadAsync = async (src) => {
  let a = await loadImage(media + src),
    c = createCanvas(a.width, a.height)
  c.getContext('2d').drawImage(a, 0, 0)
  const t = new T.Texture(c)
  t.needsUpdate = true
  return t
}
const canvas = (gl.canvas = {
  width: W,
  height: H,
  style: {},
  getContext: () => gl,
  addEventListener() {},
  removeEventListener() {},
})
const pix = new Uint8ClampedArray(W * H * 4),
  frame = createCanvas(W, H),
  ctx = frame.getContext('2d')
function save(path) {
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, pix)
  for (let i = 0; i < H / 2; i++) {
    const j = (H - i - 1) * W * 4,
      a = i * W * 4,
      row = pix.slice(a, a + 4 * W)
    pix.copyWithin(a, j, j + 4 * W)
    pix.set(row, j)
  }
  ctx.putImageData(new ImageData(pix, W, H), 0, 0)
  writeFileSync(path, frame.toBuffer('image/jpeg', 96))
}
import { openColony } from '../sandbox.js'
import { buildUnit, launch, trajectory } from '../industry.js'
import { spaceRig } from '../outpost.js'
import { clvDrive } from '../clv.js'
import { makeInfrastructure } from '../infrastructure.js'
import { assign, bots } from '../robots.js'
import { droidRig } from '../droids.js'
import { walker } from '../hero.js'
import { operate } from '../occupation.js'
import { cutRig } from '../cut-rig.js'
import { freightRig } from '../freight.js'
const { sin, cos, PI } = Math
// The same fixed-step simulation, geometry and rigs as the playable game.
// All cuts start from scripted checkpoints. No storage or user input.
const fps = 24,
  dt = 1 / fps
async function main() {
  let w = await setup(canvas)
  w.economy(null)
  const c = w.camera,
    s = initial(),
    car = expeditionDrive(w),
    light = clvDrive(w),
    arrival = makeArrival(w.scene, w.height, w.crew),
    hero = walker(w)
  for (let key of ['start', 'belt', 'pipe', 'solar']) act(s, key)
  for (let t = 0; t < 900; t++) tick(s)
  function pose(x, y, z, a, b, d, f = 42) {
    c.position.set(x, y, z)
    c.lookAt(a, b, d)
    c.fov = f
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
  }
  const full = process.env.FULL === '1',
    select = process.argv.slice(2),
    start = Date.now()
  function take(name, n, func) {
    if (!select.length || select.includes(name)) {
      for (let j = 0; j < n; j++) {
        let t = j * dt,
          u = j / Math.max(1, n - 1)
        func(t, u, j)
        if (!full && ![0, n >> 1, n - 1].includes(j)) continue
        let dir = full ? 'frames' : 'test',
          path = dir + '/' + name + '_' + String(j).padStart(4, '0') + '.jpg'
        c.updateProjectionMatrix()
        c.updateMatrixWorld()
        w.renderer.shadowMap.needsUpdate = true
        w.draw(s.o ? s.o.t : s.t, s, 10 + t)
        save(path)
        const error = gl.getError()
        if (error) throw Error('GLES error ' + error + ' at ' + path)
        if (j % 48 === 0 || j === n - 1) console.log(name, j, Math.round((Date.now() - start) / 1000))
      }
    }
  }
  const tickrate = (j) => {
    for (let k = 0; k < (j % 2 ? 3 : 2); k++) s.o ? operate(s) : tick(s)
  }
  take('01', 96, (t, u, j) => {
    tickrate(j)
    pose(-29 + 12 * u, 13 - 5 * u, 35 + 1 * u, 0, 4.7, 1, 38)
  })
  take('02', 72, (t, u, j) => {
    tickrate(j)
    pose(-19 + 3.25 * u, 1.15 + 0.65 * u, 5.4 + 1.9 * u, -13.5 + u, 1.8, 0, 42)
  })
  take('03', 60, (t, u, j) => {
    tickrate(j)
    pose(-8 + 2.6 * u, 2.25 + u * 0.95, 2.2 + u, -5 + u * 3.5, 1.27 + u * 0.4, 0, 40)
  })
  Object.assign(s, openColony())
  const o = s.o,
    infra = makeInfrastructure(w.scene, w.height),
    rig = droidRig(w.scene, w.height),
    port = spaceRig(w),
    route = freightRig(w.scene, w.height),
    quarry = cutRig(w.scene, w.height)
  function paint() {
    infra.update(o.buildings, o.sites, o.t, s.shade, o)
    rig(o, o.t)
    route(o, o.t)
    quarry.update(o.quarry)
    port(o)
  }
  take('04', 108, (t, u, j) => {
    o.landing = 10.94 + t
    arrival.update(o.landing)
    arrival.shot(c, o.landing)
  })
  take('05', 72, (t, u, j) => {
    o.landing = 21.65 + t
    arrival.update(o.landing)
    arrival.shot(c, o.landing)
  })
  o.landing = 26
  arrival.update(26)
  bots(o)
  assign(o, 0, 'kits')
  assign(o, 1, 'eva0')
  for (let i = 0; i < 195; i++) operate(s)
  paint()
  take('06', 84, (t, u, j) => {
    tickrate(j)
    paint()
    const a = o.bots[0],
      h = w.height(a.x, a.z)
    pose(a.x - 3.4 + u * 1.6, h + 1.15 + u * 0.46, a.z + 2.3 + u * 1.2, a.x, h + 1.1, a.z, 38)
  })
  hero.reset(0)
  take('07', 84, (t, u, j) => {
    tickrate(j)
    paint()
    let x = 11.5,
      z = 16.3 - 2.72 * t
    hero.pose(dt, x, z, 0, -2.72 * dt, 0, 0.02, 0, 0, false, true)
    pose(x + 0.8 - u * 0.82, w.height(x, z) + 2.5, z + 4, x, 1.46, z - 1.9, 50)
  })
  hero.show(false)
  car.reset({ x: -63, z: 30, yaw: 0.36, speed: 5, lamps: true })
  car.begin()
  take('08', 84, (t, u, j) => {
    tickrate(j)
    paint()
    car.run(dt, 0.52, 0.015, false)
    const { x, z } = car.s
    pose(
      x + 12.6 - u * 7,
      w.crew.car.position.y + 4.9 + u * 1.4,
      z + 5.2 + u * 7,
      x + 1,
      w.crew.car.position.y + 2.34,
      z,
      41,
    )
  })
  car.change()
  car.change()
  take('09', 72, (t, u, j) => {
    tickrate(j)
    paint()
    c.fov = car.run(dt, 0.12, 0.045, false)
  })
  car.stop()
  car.setActive(false)
  light.reset({ x: -39, z: 28, yaw: 0.22, speed: 2.43, lamps: false })
  light.setActive(true)
  light.begin()
  take('10', 96, (t, u, j) => {
    tickrate(j)
    paint()
    light.run(dt, 0.68, 0.02, false)
    const { x, z } = light.s
    pose(
      x + 5 - 6 * u,
      w.clv.position.y + 1.75 + 1.28 * u,
      z + 5.7 + u * 1.2,
      x + 0.36,
      w.clv.position.y + 1.23,
      z,
      34,
    )
  })
  light.change()
  light.change()
  take('11', 72, (t, u, j) => {
    tickrate(j)
    paint()
    c.fov = light.run(dt, 0.45, -0.05, false)
  })
  light.stop()
  light.setActive(false)
  car.reset()
  car.setActive(true)
  buildUnit(o, 'pad')
  buildUnit(o, 'refinery')
  o.crates = 2
  o.fuel = 9
  take('12', 72, (t, u, j) => {
    tickrate(j)
    paint()
    pose(47 + u * 7, w.height(55, -30) + 3.9 - u, -22.4 + u * 2, 55, w.height(55, -30) + 2.68, -30, 39)
  })
  if (!launch(o, 'feed')) throw Error('launch')
  take('13', 84, (t, u, j) => {
    tickrate(j)
    paint()
    const p = trajectory(o.flight.t),
      h = w.height(58, -10) + 3.5
    pose(49 - 1.5 * u, h + 1.4, 1.5 + 6 * u, 58 + p.x, h + p.y - 0.1, -10, 44)
  })
  take('14', 120, (t, u, j) => {
    tickrate(j)
    paint()
    pose(16 + u * 18, 8 + u * 12, 33 + u * 8, 0, 4, 0, 38 + 3 * u)
  })
  take('heavy', 1, () => {
    car.reset({ x: -37, z: 29, yaw: -2.91 })
    pose(-48, w.crew.car.position.y + 3.86, 39, -37, w.crew.car.position.y + 2.29, 29, 35)
  })
  take('light', 1, () => {
    car.stop()
    car.setActive(false)
    light.reset({ x: -37, z: 29, yaw: -2.91 })
    light.setActive(true)
    light.begin()
    pose(-43, w.clv.position.y + 2.03, 34, -37, w.clv.position.y + 1.32, 29, 35)
  })
  take('cover', 1, (t, u, j) => {
    const h = w.height(30, -23)
    arrival.update(24)
    pose(25.75, h + 1.55, -6.3, 30, h + 1.33, -23, 60)
  })
}
main().catch((e) => {
  console.error(e.stack)
  process.exitCode = 1
})
