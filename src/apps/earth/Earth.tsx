import { useEffect, useRef, useState } from 'react';
import { LocateFixed, Minus, Plus } from 'lucide-react';
import type { City } from '../world-model';
import { wrapLongitude } from '../world-model';
import { canvasGlobe } from './globe-renderer';
import type { GlobeRenderer, ViewAngle } from './globe-renderer';

const radians = Math.PI / 180;
const latitudeLimit = 82 * radians;
const minZoom = .77;
const maxZoom = 1.65;
type Point = { x: number; y: number };
type Coordinates = { latitude: number; longitude: number };

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

function toMarker(city?: City) {
  return city && { latitude: city.latitude * radians, longitude: city.longitude * radians };
}

function initialView(city?: City): ViewAngle {
  return { latitude: (city?.latitude ?? 18) * radians, longitude: (city?.longitude ?? 20) * radians, zoom: 1 };
}

export default function Earth({ city, solar }: { city?: City; solar: Coordinates }) {
  const mount = useRef<HTMLDivElement>(null);
  const desired = useRef(initialView(city));
  const actual = useRef(initialView(city));
  const layout = useRef('初期化');
  const frame = useRef(0);
  const marker = useRef(toMarker(city));
  const sunshine = useRef(solar);
  const request = useRef<() => void>(() => {});
  const [zoom, setZoom] = useState(1);
  const [dragging, setDragging] = useState(false);
  const velocity = useRef({ latitude: 0, longitude: 0 });

  useEffect(() => {
    marker.current = toMarker(city);
    const next = initialView(city);
    desired.current.latitude = next.latitude;
    desired.current.longitude = actual.current.longitude + wrapLongitude(next.longitude - actual.current.longitude);
    velocity.current = { latitude: 0, longitude: 0 };
    request.current();
  }, [city]);

  useEffect(() => { sunshine.current = solar; request.current(); }, [solar]);

  useEffect(() => {
    const surface = mount.current;
    if (!surface) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let renderer: GlobeRenderer | undefined;
    let disposed = false;
    let pointerAt = 0;
    let lastFrame = 0;
    let previousFallbackFrame = 0;
    const pointerLocation = new Map<number, Point>();
    const sizes = { width: 1, height: 1 };
    let pinchDistance = 0;

    function paint(timestamp: number) {
      frame.current = 0;
      if (!renderer || document.hidden) return;
      const dt = Math.min(.052, lastFrame ? (timestamp - lastFrame) / 1000 : 1 / 60);
      lastFrame = timestamp;
      const ease = reducedMotion.matches ? 1 : 1 - Math.exp(-17 * dt);
      const target = desired.current;
      const current = actual.current;
      if (!pointerLocation.size && !reducedMotion.matches) {
        target.latitude = clamp(target.latitude + velocity.current.latitude * dt, -latitudeLimit, latitudeLimit);
        target.longitude += velocity.current.longitude * dt;
        const friction = Math.exp(-8 * dt);
        velocity.current.latitude *= friction;
        velocity.current.longitude *= friction;
      }
      current.latitude += (target.latitude - current.latitude) * ease;
      current.longitude += (target.longitude - current.longitude) * ease;
      current.zoom += (target.zoom - current.zoom) * ease;
      if (layout.current !== 'canvas' || timestamp - previousFallbackFrame > 29 || !previousFallbackFrame) {
        renderer.draw(current, sunshine.current, marker.current);
        previousFallbackFrame = timestamp;
      }
      const inMotion = Math.abs(target.latitude - current.latitude) + Math.abs(target.longitude - current.longitude) +
        Math.abs(target.zoom - current.zoom) + Math.abs(velocity.current.latitude) + Math.abs(velocity.current.longitude) > .002;
      if (inMotion) repaint();
      else lastFrame = 0;
    }

    function repaint() {
      if (!frame.current && !document.hidden) frame.current = window.requestAnimationFrame(paint);
    }

    function startFallback() {
      if (layout.current === 'canvas') return;
      renderer?.dispose();
      layout.current = 'canvas';
      surface!.dataset.renderer = 'canvas';
      renderer = canvasGlobe(surface!, repaint);
      renderer.resize(sizes.width, sizes.height);
      repaint();
    }

    function resize() {
      const box = surface!.getBoundingClientRect();
      sizes.width = Math.max(1, Math.round(box.width));
      sizes.height = Math.max(1, Math.round(box.height));
      renderer?.resize(sizes.width, sizes.height);
      repaint();
    }

    startFallback();
    const canvas = document.createElement('canvas');
    let context: WebGL2RenderingContext | null = null;
    try {
      context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
    } catch { /* the interactive canvas remains available */ }
    if (context) {
      const availableContext = context;
      void import('./globe-webgl').then(({ webglGlobe }) => {
        if (disposed) {
          availableContext.getExtension('WEBGL_lose_context')?.loseContext();
          return;
        }
        const gpu = webglGlobe(surface, canvas, availableContext, repaint, startFallback);
        renderer?.dispose();
        renderer = gpu;
        layout.current = 'webgl';
        surface.dataset.renderer = 'webgl';
        resize();
      }).catch(() => {
        availableContext.getExtension('WEBGL_lose_context')?.loseContext();
        canvas.remove();
      });
    }
    request.current = repaint;
    const observer = new ResizeObserver(resize);
    observer.observe(surface);
    resize();

    const distance = () => {
      const [first, next] = pointerLocation.values();
      return Math.hypot(first.x - next.x, first.y - next.y);
    };

    function pointerDown(event: PointerEvent) {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (pointerLocation.size >= 2) return;
      surface!.setPointerCapture(event.pointerId);
      pointerLocation.set(event.pointerId, { x: event.clientX, y: event.clientY });
      velocity.current = { latitude: 0, longitude: 0 };
      pointerAt = performance.now();
      pinchDistance = pointerLocation.size === 2 ? distance() : 0;
      setDragging(true);
    }

    function pointerMove(event: PointerEvent) {
      const previous = pointerLocation.get(event.pointerId);
      if (!previous) return;
      pointerLocation.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const target = desired.current;
      if (pointerLocation.size === 2) {
        const currentDistance = distance();
        if (pinchDistance > 0) {
          target.zoom = clamp(target.zoom * currentDistance / pinchDistance, minZoom, maxZoom);
          setZoom(target.zoom);
        }
        pinchDistance = currentDistance;
      } else {
        const now = performance.now();
        const dt = clamp((now - pointerAt) / 1000, .012, .14);
        const sensitivity = 2.45 / Math.min(sizes.width, sizes.height) / target.zoom;
        const horizontal = (previous.x - event.clientX) * sensitivity;
        const vertical = (event.clientY - previous.y) * sensitivity;
        target.longitude += horizontal;
        target.latitude = clamp(target.latitude + vertical, -latitudeLimit, latitudeLimit);
        velocity.current.longitude = reducedMotion.matches ? 0 : clamp(horizontal / dt, -4, 4);
        velocity.current.latitude = reducedMotion.matches ? 0 : clamp(vertical / dt, -3, 3);
        pointerAt = now;
      }
      repaint();
    }

    function pointerEnd(event: PointerEvent) {
      if (!pointerLocation.delete(event.pointerId)) return;
      if (pointerLocation.size <= 1) pinchDistance = 0;
      if (!pointerLocation.size) {
        if (performance.now() - pointerAt > 95 || event.type === 'pointercancel') velocity.current = { latitude: 0, longitude: 0 };
        setDragging(false);
      }
      repaint();
    }

    function visibility() {
      lastFrame = 0;
      if (document.hidden) {
        cancelAnimationFrame(frame.current);
        frame.current = 0;
        velocity.current = { latitude: 0, longitude: 0 };
      } else repaint();
    }

    surface.addEventListener('pointerdown', pointerDown);
    surface.addEventListener('pointermove', pointerMove);
    surface.addEventListener('pointerup', pointerEnd);
    surface.addEventListener('pointercancel', pointerEnd);
    surface.addEventListener('lostpointercapture', pointerEnd);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      disposed = true;
      observer.disconnect();
      layout.current = '初期化';
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      renderer?.dispose();
      request.current = () => {};
      surface.removeEventListener('pointerdown', pointerDown);
      surface.removeEventListener('pointermove', pointerMove);
      surface.removeEventListener('pointerup', pointerEnd);
      surface.removeEventListener('pointercancel', pointerEnd);
      surface.removeEventListener('lostpointercapture', pointerEnd);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);

  function changeZoom(step: number) {
    desired.current.zoom = clamp(desired.current.zoom + step, minZoom, maxZoom);
    setZoom(desired.current.zoom);
    request.current();
  }

  function reset() {
    const next = initialView(city);
    next.longitude = actual.current.longitude + wrapLongitude(next.longitude - actual.current.longitude);
    desired.current = next;
    velocity.current = { latitude: 0, longitude: 0 };
    setZoom(1);
    request.current();
  }

  return <div className="mono-world-globe">
    <div className="mono-world-orbit" aria-hidden="true" />
    <div ref={mount} role="group" aria-label="地球儀を回転" aria-describedby="mono-world-legend"
      tabIndex={0} className={'mono-world-surface' + (dragging ? ' is-dragging' : '')} onKeyDown={(event) => {
        const turn = 12 * radians;
        if (event.key === 'ArrowLeft') desired.current.longitude -= turn;
        else if (event.key === 'ArrowRight') desired.current.longitude += turn;
        else if (event.key === 'ArrowUp') desired.current.latitude = clamp(desired.current.latitude + turn, -latitudeLimit, latitudeLimit);
        else if (event.key === 'ArrowDown') desired.current.latitude = clamp(desired.current.latitude - turn, -latitudeLimit, latitudeLimit);
        else if (event.key === '+' || event.key === '=') changeZoom(.15);
        else if (event.key === '-') changeZoom(-.15);
        else if (event.key === 'Home') reset();
        else return;
        event.preventDefault();
        request.current();
      }} />
    <div className="mono-world-globe-legend" id="mono-world-legend">ドラッグまたは矢印キーで回転</div>
    <div className="mono-world-globe-controls" role="group" aria-label="地球儀の操作">
      <button className="mono-world-icon" type="button" aria-label="地球儀を縮小" disabled={zoom <= minZoom} onClick={() => changeZoom(-.15)}><Minus size={17} /></button>
      <button className="mono-world-icon" type="button" aria-label="地球儀を拡大" disabled={zoom >= maxZoom} onClick={() => changeZoom(.15)}><Plus size={17} /></button>
      <button className="mono-world-icon" type="button" aria-label="表示を元に戻す" onClick={reset}><LocateFixed size={17} /></button>
    </div>
  </div>;
}
