import landUrl from './land.webp?url';
import { sphereVector } from '../world-model';

type Location = { latitude: number; longitude: number };
export type ViewAngle = Location & { zoom: number };
export interface GlobeRenderer {
  draw: (view: ViewAngle, solar: Location, marker?: Location) => void;
  resize: (width: number, height: number) => void;
  dispose: () => void;
}

export function canvasGlobe(container: HTMLElement, repaint: () => void): GlobeRenderer {
  const canvas = document.createElement('canvas');
  container.appendChild(canvas);
  const context = canvas.getContext('2d', { alpha: true });
  const atlas = new Image();
  let texture: ImageData | undefined;
  let disposed = false;
  let pixels: ImageData | undefined;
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
      pixels ??= context.createImageData(width, height);
      const data = pixels.data;
      data.fill(0);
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
      context.putImageData(pixels, 0, 0);
    },
    resize(width, height) {
      const ratio = Math.min(1, 360 / Math.max(width, height));
      const nextWidth = Math.max(1, Math.round(width * ratio));
      const nextHeight = Math.max(1, Math.round(height * ratio));
      if (canvas.width === nextWidth && canvas.height === nextHeight) return;
      canvas.width = nextWidth;
      canvas.height = nextHeight;
      pixels = undefined;
    },
    dispose() { disposed = true; canvas.remove(); },
  };
}
