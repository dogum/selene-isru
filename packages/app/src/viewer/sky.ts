import * as THREE from "three";
import { Simplex2 } from "./simplex";

/** Seeded cloud bands over an approximate, hand-drawn Africa / Indian Ocean
 * hemisphere. This is scenic art, not geographic or ephemeris data. */
function earthMap(): THREE.DataTexture {
  const size = 288;
  const noise = new Simplex2(8602);
  const land = [
    [-.77, .22], [-.52, .53], [-.06, .48], [.17, .15], [.36, .16], [.17, -.12],
    [.08, -.47], [-.1, -.66], [-.22, -.52], [-.35, -.04], [-.7, -.01],
    [-.77, .22]
  ];
  const rgb = new Uint8Array(size * size * 4);
  const { smoothstep, lerp } = THREE.MathUtils;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = 2 * (x + .5) / size - 1;
    const v = 2 * (y + .5) / size - 1;
    const z = Math.sqrt(Math.max(0, 1 - u*u - v*v));
    const s = u + 0.055 * noise.fbm(u * 11, v * 11, 3);
    const t = v + 0.05 * noise.fbm(u * 13, v * 13, 3);
    let continent = t > .55 - .3 * s && (s > .16 || t > .64) || Math.hypot((s-.22)*3, t+.36)<.12;
    for (let i=1; i<land.length; i++) {
      const [a,b] = land[i-1], [c,d] = land[i];
      if ((b>t)!==(d>t) && s<(c-a)*(t-b)/(d-b)+a) continent = !continent;
    }
    const swirl = .84 * Math.exp(-11*((s-.44)**2 + (t+.5)**2));
    const air = noise.fbm(9 * (u + (t+.5)*swirl), 16 * (v - (s-.44)*swirl + .06*Math.sin(7*u)), 6, 2.26, .66);
    const polar = smoothstep(Math.abs(t), .78, .93);
    const white = Math.max(polar, smoothstep(air + .09 * Math.cos(v*12), -.02, .36));
    const sand = smoothstep(t, .02, .34);
    const color = continent ? [95+102*sand, 100+58*sand, 68+44*sand] : [17,66,126];
    for (let k=0; k<3; k++) rgb[4*(y*size+x)+k] = lerp(lerp(color[k], 245, white), [83,163,234][k], (1-z)**2);
    rgb[4*(y*size+x)+3] = 255;
  }
  const texture = new THREE.DataTexture(rgb, size, size);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipMapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Artwork at constant angular size, behind the ridges but inside the far plane.
 * Translate the shell with the eye to avoid parallax when crossing the plant. */
export class Sky {
  readonly group = new THREE.Group();
  private aim?: readonly [number, number, number];
  private readonly map = earthMap();
  private readonly earth = new THREE.Mesh(new THREE.PlaneGeometry(52, 52), new THREE.ShaderMaterial({
    uniforms: { globe: { value: this.map }, sunlight: { value: new THREE.Vector3() } },
    vertexShader: `
      varying vec2 disc;
      varying vec3 incident;
      uniform vec3 sunlight;
      void main() {
        disc = uv * 2.0 - 1.0;
        incident = sunlight * mat3(modelMatrix);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 disc;
      varying vec3 incident;
      uniform sampler2D globe;
      void main() {
        float rr = dot(disc, disc);
        if (rr > 1.0) discard;
        vec3 n = vec3(disc, sqrt(max(0.0, 1.0 - rr)));
        float day = smoothstep(-0.10, 0.52, dot(n, incident));
        vec3 land = texture2D(globe, .5 * disc + .5).rgb;
        vec3 limb = vec3(.13,.4,.85) * pow(1.0-n.z, 2.0);
        gl_FragColor = vec4((land + limb) * (.055 + 1.55*day), 1.0);
      }`
  }));

  constructor() {
    this.group.name = "Lunar sky";
    this.earth.name = "Earth";
    this.group.add(this.earth);
  }

  frame(camera: THREE.Camera, sun: THREE.DirectionalLight, stars: THREE.Object3D, earth: readonly [number, number, number]): void {
    this.group.visible = camera instanceof THREE.PerspectiveCamera;
    this.group.position.copy(camera.position);
    stars.position.copy(camera.position);
    stars.visible = this.group.visible && sun.intensity < 0.7;
    if (earth !== this.aim) {
      this.aim = earth;
      const p = this.earth.position.set(...earth);
      p.setLength(1120);
      this.earth.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(
        new THREE.Vector3(), p, this.earth.up
      ));
    }
    this.earth.material.uniforms.sunlight.value.copy(sun.position).sub(sun.target.position).normalize();
  }

  dispose(): void {
    this.map.dispose();
  }
}
