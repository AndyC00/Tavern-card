import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Application, extend, useApplication } from '@pixi/react';
import { Assets, Container, Graphics, Sprite, Text, Texture, isWebGLSupported } from 'pixi.js';
import { needsAttention, type SceneItem } from './model';

extend({ Container, Graphics, Sprite, Text });
declare const __BASE_ASSETS__: Record<string, string>;
const assetData = __BASE_ASSETS__;
export const art = (id: string, level: number) => assetData[`${id}:${level}`];
export type Camera = { x: number; y: number; zoom: number };
const clampZoom = (zoom: number) => Math.max(0.01, Math.min(2.4, zoom));
function ResizeCanvas({ width, height }: { width: number; height: number }) {
  const { app, isInitialised } = useApplication();
  useEffect(() => {
    if (isInitialised) app.renderer.resize(width, height);
  }, [app, isInitialised, width, height]);
  return null;
}
const colors: Record<string, number> = {
  缺员: 0xe6ad63,
  缺耗材: 0xe6ad63,
  损坏: 0xe8846c,
  暂停: 0xc7bca9,
  施工中: 0xebbb70,
  次日生效: 0xa6c9b0,
};

const Building = React.memo(function Building({
  item,
  texture,
  selected,
  detail,
  overview,
}: {
  item: SceneItem;
  texture?: Texture;
  selected: boolean;
  detail: boolean;
  overview: boolean;
}) {
  const color = colors[item.status] ?? 0xb4c2a0;
  if (overview)
    return (
      <pixiGraphics
        x={item.x}
        y={item.y}
        draw={(g) => {
          g.clear()
            .poly([-54, 0, 0, -34, 54, 0, 0, 34])
            .fill(selected ? 0xf5c37e : needsAttention(item) ? 0xbe9468 : 0xa3ac8b);
          g.moveTo(0, -34).lineTo(0, 34).stroke({ color: 0x59664b, width: 3 });
        }}
      />
    );
  return (
    <pixiContainer x={item.x} y={item.y}>
      <pixiGraphics
        draw={(g) => {
          g.clear().ellipse(0, 5, 69, 25).fill({ color: 0x101b18, alpha: 0.3 });
          g.poly([-78, 0, 0, -43, 78, 0, 0, 43]).fill({
            color: selected ? 0xb49151 : 0x77765b,
            alpha: selected ? 0.5 : 0.22,
          });
          if (selected || needsAttention(item))
            g.poly([-78, 0, 0, -43, 78, 0, 0, 43]).stroke({
              color: selected ? 0xf5c37e : color,
              width: selected ? 3 : 1.5,
            });
          if (!texture) {
            // Legible failure state; never substitute this for a shipped illustration.
            g.roundRect(-42, -61, 84, 57, 4).fill(0x82765f).stroke({ color: 0xbfb28c, width: 1 });
            g.poly([-49, -61, 0, -88, 49, -61]).fill(0x5b6657);
          }
          if (item.progress !== undefined) {
            g.rect(-50, 31, 100, 5)
              .fill(0x29332b)
              .rect(-50, 31, 100 * Math.max(0, Math.min(1, item.progress)), 5)
              .fill(0xe2aa62);
            g.moveTo(-60, -70)
              .lineTo(-60, 17)
              .moveTo(60, -70)
              .lineTo(60, 17)
              .moveTo(-60, -50)
              .lineTo(60, -50)
              .stroke({ color: 0xc1a780, width: 3 });
          }
          if (item.status === '损坏')
            g.moveTo(-10, -76).lineTo(8, -48).lineTo(-3, -32).lineTo(15, -10).stroke({ color: 0x261b18, width: 5 });
        }}
      />
      {texture && (
        <pixiSprite
          texture={texture}
          anchor={{ x: 0.5, y: 0.85 }}
          width={165}
          height={165}
          alpha={item.project ? 0.65 : 1}
        />
      )}
      {(detail || selected) && (
        <>
          <pixiText
            text={`${item.name} · ${item.level}级`}
            anchor={0.5}
            y={51}
            style={{
              fontFamily: 'Microsoft YaHei, sans-serif',
              fontSize: 13,
              fill: 0xf4ebd6,
              stroke: { color: 0x25322b, width: 4 },
              fontWeight: '600',
            }}
          />
          {(selected || needsAttention(item) || item.project) && (
            <pixiText
              text={item.status}
              anchor={0.5}
              y={70}
              style={{
                fontFamily: 'Microsoft YaHei, sans-serif',
                fontSize: 12,
                fill: color,
                stroke: { color: 0x25322b, width: 3 },
              }}
            />
          )}
        </>
      )}
    </pixiContainer>
  );
});

export function Scene({
  items,
  selected,
  onSelect,
  camera,
  onCamera,
  attention,
}: {
  items: SceneItem[];
  selected?: string;
  onSelect: (id: string) => void;
  camera: Camera;
  onCamera: (camera: Camera) => void;
  attention: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 375, height: 420 });
  const [textures, setTextures] = useState<Record<string, Texture>>({});
  const [graphicsAvailable] = useState(() => isWebGLSupported());
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<
    { x: number; y: number; camera: Camera; distance: number; moved: boolean; multi: boolean } | undefined
  >(undefined);
  const screen = (item: SceneItem) => ({
    x: size.width / 2 + (item.x + camera.x) * camera.zoom,
    y: size.height / 2 + (item.y + camera.y) * camera.zoom,
  });
  const visible = useMemo(
    () =>
      items.filter((item) => {
        const p = screen(item);
        return (
          p.x > -190 &&
          p.x < size.width + 190 &&
          p.y > -140 &&
          p.y < size.height + 190 &&
          (!attention || needsAttention(item) || item.id === selected)
        );
      }),
    [items, camera, size, attention, selected],
  );
  const assetKeys =
    camera.zoom < 0.35 ? '' : [...new Set(visible.map((x) => `${x.blueprint}:${x.level}`))].sort().join('|');
  const minimapExtent = useMemo(
    () => Math.max(200, ...items.map((x) => Math.max(Math.abs(x.x), Math.abs(x.y)))),
    [items],
  );
  useEffect(() => {
    const resize = () => {
      if (host.current) setSize({ width: host.current.clientWidth, height: host.current.clientHeight });
    };
    const observer = new ResizeObserver(resize);
    if (host.current) observer.observe(host.current);
    resize();
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    let alive = true;
    const keys = assetKeys.split('|').filter((k) => assetData[k]);
    const entries: Record<string, Texture> = {};
    Promise.all(
      keys.map(async (key) => {
        try {
          entries[key] = await Assets.load<Texture>({ src: assetData[key], parser: 'loadTextures' });
        } catch (error) {
          console.warn('[星陨之后·基地插画] 加载失败', key, error);
        }
      }),
    ).then(() => {
      if (alive) setTextures(entries);
    });
    return () => {
      alive = false;
    };
  }, [assetKeys]);
  useEffect(
    () => () => {
      pointers.current.clear();
    },
    [],
  );
  function centroid() {
    const p = [...pointers.current.values()];
    return {
      x: p.reduce((n, a) => n + a.x, 0) / p.length,
      y: p.reduce((n, a) => n + a.y, 0) / p.length,
      distance: p.length > 1 ? Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y) : 0,
    };
  }
  function down(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const center = centroid();
    gesture.current = {
      ...center,
      camera: { ...camera },
      moved: Boolean(gesture.current?.moved),
      multi: pointers.current.size > 1,
    };
  }
  function move(event: React.PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(event.pointerId) || !gesture.current) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const center = centroid(),
      start = gesture.current;
    if (Math.hypot(center.x - start.x, center.y - start.y) > 7 || pointers.current.size > 1) start.moved = true;
    if (!start.moved) return;
    const zoom = clampZoom(
      start.camera.zoom * (start.distance && center.distance ? center.distance / start.distance : 1),
    );
    const rect = event.currentTarget.getBoundingClientRect();
    const origin = { x: rect.left + size.width / 2, y: rect.top + size.height / 2 };
    // Keep the world position under the initial touch midpoint under the moving midpoint.
    onCamera({
      x: start.camera.x + (center.x - origin.x) / zoom - (start.x - origin.x) / start.camera.zoom,
      y: start.camera.y + (center.y - origin.y) / zoom - (start.y - origin.y) / start.camera.zoom,
      zoom,
    });
  }
  function up(event: React.PointerEvent<HTMLDivElement>, canceled = false) {
    const start = gesture.current;
    pointers.current.delete(event.pointerId);
    if (!canceled && start && !start.moved && !start.multi) {
      const rect = event.currentTarget.getBoundingClientRect(),
        x = event.clientX - rect.left,
        y = event.clientY - rect.top;
      const hit = [...visible].reverse().find((item) => {
        const p = screen(item);
        return (
          Math.abs(p.x - x) < Math.max(24, 74 * camera.zoom) &&
          y > p.y - Math.max(24, 110 * camera.zoom) &&
          y < p.y + Math.max(24, 30 * camera.zoom)
        );
      });
      if (hit) {
        if (camera.zoom < 0.35) onCamera({ x: -hit.x, y: -hit.y, zoom: 0.9 });
        onSelect(hit.id);
      }
    }
    gesture.current = undefined;
    if (pointers.current.size) {
      const center = centroid();
      gesture.current = { ...center, camera: { ...camera }, moved: true, multi: true };
    }
  }
  const fit = () => {
    const maxX = Math.max(150, ...items.map((x) => Math.abs(x.x) + 110)),
      maxY = Math.max(130, ...items.map((x) => Math.abs(x.y) + 110));
    onCamera({ x: 0, y: 0, zoom: clampZoom(Math.min(1, size.width / (maxX * 2), size.height / (maxY * 2))) });
  };
  return (
    <div className="scene-wrap">
      <div
        className="scene"
        ref={host}
        role="img"
        aria-label={`聚落全景，${items.length}座建筑。可通过设施列表定位和操作。`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={(event) => up(event)}
        onPointerCancel={(event) => up(event, true)}
        onWheel={(event) => {
          const zoom = clampZoom(camera.zoom * (event.deltaY > 0 ? 0.9 : 1.1));
          const rect = event.currentTarget.getBoundingClientRect(),
            x = event.clientX - rect.left - size.width / 2,
            y = event.clientY - rect.top - size.height / 2;
          onCamera({ x: camera.x + x / zoom - x / camera.zoom, y: camera.y + y / zoom - y / camera.zoom, zoom });
        }}
      >
        {graphicsAvailable && (
          <Application
            width={size.width}
            height={size.height}
            preference="webgl"
            backgroundAlpha={0}
            antialias
            autoDensity
            resolution={Math.min(2, globalThis.devicePixelRatio || 1)}
          >
            <ResizeCanvas {...size} />
            <pixiContainer
              x={size.width / 2 + camera.x * camera.zoom}
              y={size.height / 2 + camera.y * camera.zoom}
              scale={camera.zoom}
            >
              {visible.map((item) => (
                <Building
                  key={item.id}
                  item={item}
                  texture={textures[`${item.blueprint}:${item.level}`]}
                  selected={selected === item.id}
                  detail={camera.zoom >= 0.85 && visible.length < 32}
                  overview={camera.zoom < 0.35}
                />
              ))}
            </pixiContainer>
          </Application>
        )}
        {!graphicsAvailable ? (
          <div className="empty-scene">
            <span>全景暂不可用</span>
            <p>设备未启用图形加速，仍可通过下方设施列表管理建筑。</p>
          </div>
        ) : (
          !items.length && (
            <div className="empty-scene">
              <span>灯火，从这里开始</span>
              <p>打开建造目录，为聚落添一座建筑。</p>
            </div>
          )
        )}
      </div>
      <span className="map-caption">聚落示意 · {items.length} 座建筑</span>
      <div className="map-controls">
        <button onClick={fit} aria-label="查看全基地">
          全览
        </button>
        <button onClick={() => onCamera({ ...camera, zoom: clampZoom(camera.zoom * 1.25) })} aria-label="放大">
          ＋
        </button>
        <button onClick={() => onCamera({ ...camera, zoom: clampZoom(camera.zoom / 1.25) })} aria-label="缩小">
          −
        </button>
      </div>
      <svg className="minimap" viewBox="0 0 100 70" role="img" aria-label="基地缩略地图">
        {items.map((item) => {
          const extent = minimapExtent;
          return (
            <circle
              key={item.id}
              cx={50 + (item.x / extent) * 44}
              cy={35 + (item.y / extent) * 29}
              r={item.id === selected ? 2.5 : 1}
              fill={item.id === selected ? '#f4c580' : needsAttention(item) ? '#e88a6a' : '#b5b898'}
            />
          );
        })}
        <rect
          x={50 + ((-camera.x - size.width / (2 * camera.zoom)) / minimapExtent) * 44}
          y={35 + ((-camera.y - size.height / (2 * camera.zoom)) / minimapExtent) * 29}
          width={(size.width / camera.zoom / minimapExtent) * 44}
          height={(size.height / camera.zoom / minimapExtent) * 29}
          fill="none"
          stroke="#f5dca3"
          strokeWidth=".7"
        />
      </svg>
    </div>
  );
}
