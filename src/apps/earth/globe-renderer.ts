import {
  LinearFilter, Mesh, OrthographicCamera, Scene, ShaderMaterial, SphereGeometry, TextureLoader,
  Vector3, WebGLRenderer,
} from 'three';
import landUrl from './land.webp?url';
import { sphereVector } from '../world-model';

type Location = { latitude: number; longitude: number };
export type ViewAngle = Location & { zoom: number };
export interface GlobeRenderer {
  draw: (view: ViewAngle, solar: Location, marker?: Location) => void;
  resize: (width: number, height: number) => void;
  dispose: () => void;
}

const shader = `
  uniform sampler2D landMap;
  uniform vec3 solar;
  uniform vec3 marker;
  uniform float hasMarker;
  uniform vec3 viewpoint;
  varying vec3 axis;
  const float PI = 3.14159265;
  float grid(vec2 coords) {
    vec2 a = abs(fract(coords + .5) - .5);
    vec2 w = max(fwidth(coords), vec2(.002));
    vec2 line = 1. - smoothstep(w * .34, w * 1.15, a);
    return max(line.x, line.y);
  }
  void main() {
    vec3 n = normalize(axis);
    float latitude = asin(clamp(n.y, -1., 1.));
    float longitude = atan(n.x, n.z);
    vec2 uv = vec2(longitude / (2. * PI) + .5, latitude / PI + .5);
    float land = texture2D(landMap, uv).r;
    float sunAngle = dot(n, solar);
    float sunlight = smoothstep(-.21, .28, sunAngle);
    float terminator = 1. - smoothstep(.012, .027, abs(sunAngle));
    float depth = max(0., dot(n, viewpoint));
    vec3 water = mix(vec3(.041, .060, .065), vec3(.110, .167, .169), sunlight);
    vec3 coast = mix(vec3(.138, .211, .211), vec3(.533, .599, .518), sunlight);
    float stipple = .94 + .06 * sin(uv.x * 2150.) * sin(uv.y * 1250.);
    vec3 body = mix(water, coast * stipple, smoothstep(.20, .75, land));
    body *= .65 + .35 * pow(depth, .45);
    body += grid(vec2(longitude * 6. / PI, latitude * 6. / PI)) * vec3(.102, .140, .130) * (.56 + .44 * depth);
    body += terminator * vec3(.121, .093, .055) * (.7 + .3 * depth);
    body += pow(1. - depth, 4.) * vec3(.125, .184, .174);
    float markDistance = length(n - marker);
    float markDot = 1. - smoothstep(.023, .029, markDistance);
    float markRing = 1. - smoothstep(.004, .011, abs(markDistance - .050));
    float markerStrength = (markDot + markRing * .77) * hasMarker;
    body = mix(body, vec3(1., .492, .297), clamp(markerStrength, 0., 1.));
    gl_FragColor = vec4(body, 1.);
  }
`;

function setVector(vector: Vector3, location: Location) {
  vector.set(...sphereVector(location.latitude, location.longitude));
}

export function webglGlobe(container: HTMLElement, repaint: () => void, fallback: () => void): GlobeRenderer {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  const canvas = renderer.domElement;
  container.appendChild(canvas);

  const scene = new Scene();
  const camera = new OrthographicCamera(-1.21, 1.21, 1.21, -1.21, .1, 10);
  const geometry = new SphereGeometry(1, 72, 52);
  let disposed = false;
  const texture = new TextureLoader().load(landUrl, () => {
    if (!disposed) repaint();
  }, undefined, () => { if (!disposed) fallback(); });
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = false;
  const uniforms = {
    landMap: { value: texture },
    solar: { value: new Vector3() },
    marker: { value: new Vector3() },
    hasMarker: { value: 0 },
    viewpoint: { value: new Vector3() },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec3 axis;
      void main() {
        axis = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: shader,
  });
  scene.add(new Mesh(geometry, material));
  const loseContext = (event: Event) => { event.preventDefault(); fallback(); };
  canvas.addEventListener('webglcontextlost', loseContext);
  return {
    draw(view, solar, marker) {
      camera.zoom = view.zoom;
      setVector(uniforms.viewpoint.value, view);
      camera.position.copy(uniforms.viewpoint.value).multiplyScalar(4);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
      setVector(uniforms.solar.value, solar);
      if (marker) setVector(uniforms.marker.value, marker);
      uniforms.hasMarker.value = Number(Boolean(marker));
      renderer.render(scene, camera);
    },
    resize(width, height) {
      const ratio = width / height;
      const expand = Math.max(1, 1 / ratio);
      camera.top = 1.18 * expand;
      camera.bottom = -camera.top;
      camera.right = camera.top * ratio;
      camera.left = -camera.right;
      renderer.setSize(width, height, false);
    },
    dispose() {
      disposed = true;
      canvas.removeEventListener('webglcontextlost', loseContext);
      geometry.dispose();
      texture.dispose();
      material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

export function canvasGlobe(container: HTMLElement, repaint: () => void): GlobeRenderer {
  const canvas = document.createElement('canvas');
  container.appendChild(canvas);
  const context = canvas.getContext('2d', { alpha: true });
  const atlas = new Image();
  let texture: ImageData | undefined;
  let disposed = false;
  atlas.onload = () => {
    if (disposed) return;
    const source = document.createElement('canvas');
    source.width = atlas.width;
    source.height = atlas.height;
    const sample = source.getContext('2d');
    sample?.drawImage(atlas, 0, 0);
    texture = sample?.getImageData(0, 0, source.width, source.height);
    repaint();
  };
  atlas.src = landUrl;
  return {
    draw(view, solar, marker) {
      if (!context) return;
      const { width, height } = canvas;
      const radius = Math.min(width, height) * .424 * view.zoom;
      const cx = width / 2;
      const cy = height / 2;
      const [sx, sy, sz] = sphereVector(solar.latitude, solar.longitude);
      const cardinal = marker ? sphereVector(marker.latitude, marker.longitude) : null;
      const [vx, vy, vz] = sphereVector(view.latitude, view.longitude);
      const [rx, , rz] = [Math.cos(view.longitude), 0, -Math.sin(view.longitude)];
      const [ux, uy, uz] = [-Math.sin(view.latitude) * Math.sin(view.longitude), Math.cos(view.latitude),
        -Math.sin(view.latitude) * Math.cos(view.longitude)];
      const result = context.createImageData(width, height);
      const data = result.data;
      for (let py = 0; py < height; py++) {
        const y = (cy - py - .5) / radius;
        const y2 = y * y;
        if (y2 > 1) continue;
        for (let px = 0; px < width; px++) {
          const x = (px + .5 - cx) / radius;
          const depth = 1 - x * x - y2;
          if (depth < 0) continue;
          const z = Math.sqrt(depth);
          const nx = x * rx + y * ux + z * vx;
          const ny = y * uy + z * vy;
          const nz = x * rz + y * uz + z * vz;
          const u = .5 + Math.atan2(nx, nz) / (2 * Math.PI);
          const v = .5 - Math.asin(Math.min(1, Math.max(-1, ny))) / Math.PI;
          const land = texture ? texture.data[(Math.min(texture.width - 1, Math.floor(u * texture.width)) +
            Math.min(texture.height - 1, Math.floor(v * texture.height)) * texture.width) * 4] / 255 : 0;
          const sunAngle = nx * sx + ny * sy + nz * sz;
          const light = Math.max(0, Math.min(1, (sunAngle + .21) / .49));
          const shade = .68 + .32 * z;
          const lon = u * 24;
          const lat = v * 12;
          const grid = Math.min(Math.abs(lon - Math.round(lon)), Math.abs(lat - Math.round(lat))) < .017 ? 15 : 0;
          const line = Math.abs(sunAngle) < .016 ? 21 : 0;
          const atmosphere = (1 - z) ** 4 * 33;
          const mark = cardinal ? (nx - cardinal[0]) ** 2 + (ny - cardinal[1]) ** 2 + (nz - cardinal[2]) ** 2 : 1;
          const markerStrength = mark < .0007 || (mark > .0019 && mark < .0031);
          const index = 4 * (px + py * width);
          data[index] = markerStrength ? 255 : (11 + light * 17 + land * (25 + light * 84)) * shade + grid + line + atmosphere;
          data[index + 1] = markerStrength ? 126 : (15 + light * 27 + land * (39 + light * 72)) * shade + grid + line * .8 + atmosphere;
          data[index + 2] = markerStrength ? 76 : (17 + light * 28 + land * (37 + light * 55)) * shade + grid + line * .5 + atmosphere;
          data[index + 3] = 255;
        }
      }
      context.putImageData(result, 0, 0);
    },
    resize(width, height) {
      const ratio = Math.min(1, 360 / Math.max(width, height));
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    },
    dispose() { disposed = true; canvas.remove(); },
  };
}
