import {
  LinearFilter, Mesh, OrthographicCamera, Scene, ShaderMaterial, SphereGeometry, TextureLoader,
  Vector3, WebGLRenderer,
} from 'three';
import landUrl from './land.webp?url';
import { sphereVector } from '../world-model';

import type { GlobeRenderer } from './globe-renderer';

type Location = { latitude: number; longitude: number };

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

export function webglGlobe(
  container: HTMLElement, canvas: HTMLCanvasElement, context: WebGL2RenderingContext,
  repaint: () => void, fallback: () => void,
): GlobeRenderer {
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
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
