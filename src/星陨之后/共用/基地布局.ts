// @inline-module
/** Display-only layout. Numbered instances retain their positions as the settlement grows. */
export function 基地建筑位置(id: string): { x: number; y: number } {
  const match = id.match(/^建筑-(\d+)$/);
  const n = match
    ? Math.max(0, Number(match[1]) - 1)
    : [...id].reduce((v, c) => (v * 31 + c.codePointAt(0)!) >>> 0, 0) % 65536;
  if (!n) return { x: 0, y: 0 };
  const ring = Math.ceil((Math.sqrt(n + 1) - 1) / 2),
    side = ring * 2;
  const offset = (side + 1) ** 2 - 1 - n;
  let a: number, b: number;
  if (offset < side) {
    a = ring - offset;
    b = -ring;
  } else if (offset < 2 * side) {
    a = -ring;
    b = -ring + offset - side;
  } else if (offset < 3 * side) {
    a = -ring + offset - 2 * side;
    b = ring;
  } else {
    a = ring;
    b = ring - offset + 3 * side;
  }
  return { x: (a - b) * 108, y: (a + b) * 62 };
}

export function 基地缩略图(system: any = {}, predictions: any = {}): string {
  system ??= {};
  predictions ??= {};
  const projects = new Map(Object.values<any>(system.工程 ?? {}).map(p => [p.实例ID, p]));
  const instances = new Map(Object.values<any>(system.实例 ?? {}).map(b => [b.ID, b]));
  const ids = [...new Set([...instances.keys(), ...projects.keys()])].filter(id => typeof id === 'string');
  const points = ids.map(id => ({
    ...基地建筑位置(id),
    alert:
      projects.get(id)?.状态 === '暂停' ||
      instances.get(id)?.状态 === '损坏' ||
      ['缺员', '缺耗材'].includes(predictions[id]?.状态),
    project: projects.has(id),
  }));
  const scale = Math.min(
    1,
    110 / Math.max(110, ...points.map(p => Math.abs(p.x))),
    42 / Math.max(42, ...points.map(p => Math.abs(p.y))),
  );
  const size = Math.max(0.8, Math.min(6, 40 * scale));
  const path = (subset: typeof points) =>
    subset
      .map(p => {
        const x = (120 + p.x * scale).toFixed(1),
          y = (52 + p.y * scale).toFixed(1);
        return `M${x} ${y}l${size} ${-size / 2}l${size} ${size / 2}l${-size} ${size / 2}Z`;
      })
      .join('');
  return `<svg viewBox="0 0 240 104" aria-hidden="true"><path d="${path(points.filter(p => !p.alert && !p.project))}" fill="#c1c49c"/><path d="${path(points.filter(p => !p.alert && p.project))}" fill="#e3bd79"/><path d="${path(points.filter(p => p.alert))}" fill="#e59b7c"/></svg>`;
}
