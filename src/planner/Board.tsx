import Konva from 'konva'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Arrow, Circle, Ellipse, Group, Image as KImage, Layer, Line, Rect, Stage, Text, Transformer } from 'react-konva'
import { imgUrl } from '../lib/game'
import type { Stamp, Tool } from './Ataques'
import type { AttackPlan, El } from './db'

const cache = new Map<string, HTMLImageElement>()
function useImg(src?: string | null) {
  const [, force] = useState(0)
  useEffect(() => {
    if (!src || cache.has(src)) return
    const i = new Image(); let on = true
    i.onload = () => { cache.set(src, i); if (on) force((n) => n + 1) }
    i.src = src
    return () => { on = false }
  }, [src])
  return src ? cache.get(src) : undefined
}

interface Props {
  stageRef: RefObject<Konva.Stage | null>; plan: AttackPlan; tool: Tool; stamp: Stamp | null; count: number; color: string; width: number
  phase: number; drawPhase: number; sel: string | null; fit: number
  onSel: (id: string | null) => void; onAdd: (e: El) => void; onPatch: (id: string, p: Partial<El>) => void; onRemove: (id: string) => void
}
export function Board({ stageRef, plan, tool, stamp, count, color, width, phase, drawPhase, sel, fit, onSel, onAdd, onPatch, onRemove }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [view, setView] = useState({ x: 0, y: 0, k: 1 })
  const [draft, setDraft] = useState<El | null>(null)
  const draftRef = useRef<El | null>(null)
  const down = useRef(false), pinch = useRef<{ d: number; cx: number; cy: number } | null>(null)
  const tr = useRef<Konva.Transformer>(null)
  const bg = useImg(plan.image)

  useEffect(() => { const o = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height })); o.observe(box.current!); return () => o.disconnect() }, [])
  useEffect(() => {
    if (!size.w || !size.h) return
    const k = Math.min(size.w / plan.w, size.h / plan.h) * 0.98
    setView({ k, x: (size.w - plan.w * k) / 2, y: (size.h - plan.h * k) / 2 })
  }, [size.w, size.h, plan.w, plan.h, fit])
  useEffect(() => {
    const t = tr.current; if (!t) return
    const n = sel ? stageRef.current?.findOne(`#e${sel}`) : null
    t.nodes(n ? [n] : []); t.getLayer()?.batchDraw()
  }, [sel, plan.els, phase, stageRef])

  const zoom = (cx: number, cy: number, f: number, dx = 0, dy = 0) => setView((v) => { const k = Math.max(0.15, Math.min(8, v.k * f)), r = k / v.k; return { k, x: cx - (cx - v.x) * r + dx, y: cy - (cy - v.y) * r + dy } })
  const pos = () => stageRef.current!.getRelativePointerPosition()!
  const setD = (e: El | null) => { draftRef.current = e; setDraft(e) }

  const start = (e: Konva.KonvaEventObject<PointerEvent>) => {
    if (e.evt.button > 0 || pinch.current) return
    down.current = true
    if (tool === 'select') { if (e.target === e.target.getStage() || e.target.name() === 'bg') onSel(null); return }
    if (tool === 'hand' || tool === 'erase') return
    const p = pos()
    const b = { id: crypto.randomUUID(), phase: drawPhase, x: p.x, y: p.y, rot: 0, scale: 1, color }
    if (tool === 'icon') { if (stamp) onAdd({ ...b, t: 'icon', img: stamp.img, name: stamp.name, count, ...(stamp.radius && { radius: stamp.radius, color: stamp.color ?? color }) }); return }
    if (tool === 'text') { onAdd({ ...b, t: 'text', text: 'Texto' }); return }
    if (tool === 'num') { onAdd({ ...b, t: 'num', n: Math.max(0, ...plan.els.map((x) => (x.t === 'num' ? x.n : 0))) + 1 }); return }
    if (tool === 'rect' || tool === 'ellipse') setD({ ...b, t: tool, wd: 0, hd: 0, w: width })
    else setD({ ...b, t: tool, pts: [0, 0], w: tool === 'mark' ? width * 4 : width })
  }
  const move = () => {
    const d = draftRef.current; if (!d || !down.current) return
    const p = pos(), x = p.x - d.x, y = p.y - d.y
    if (d.t === 'rect' || d.t === 'ellipse') setD({ ...d, wd: x, hd: y })
    else if (d.t === 'free' || d.t === 'mark') { const n = d.pts.length; if (Math.hypot(x - d.pts[n - 2], y - d.pts[n - 1]) > 3) setD({ ...d, pts: [...d.pts, x, y] }) }
    else if (d.t === 'line' || d.t === 'arrow') setD({ ...d, pts: [0, 0, x, y] })
  }
  const end = () => {
    down.current = false
    const d = draftRef.current; if (!d) return
    setD(null)
    if (d.t === 'rect' || d.t === 'ellipse') { if (Math.abs(d.wd) > 6 && Math.abs(d.hd) > 6) onAdd({ ...d, x: d.x + Math.min(0, d.wd), y: d.y + Math.min(0, d.hd), wd: Math.abs(d.wd), hd: Math.abs(d.hd) }) }
    else if ('pts' in d && d.pts.length > 2 && Math.hypot(d.pts.at(-2)! - d.pts[0], d.pts.at(-1)! - d.pts[1]) + d.pts.length > 10) onAdd(d)
  }
  const touch = (e: Konva.KonvaEventObject<TouchEvent>) => {
    const [a, b] = [e.evt.touches[0], e.evt.touches[1]]; if (!b) return
    e.evt.preventDefault()
    if (stageRef.current!.isDragging()) stageRef.current!.stopDrag()
    setD(null)
    const r = box.current!.getBoundingClientRect(), d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), cx = (a.clientX + b.clientX) / 2 - r.left, cy = (a.clientY + b.clientY) / 2 - r.top
    const l = pinch.current; if (l) zoom(cx, cy, d / l.d, cx - l.cx, cy - l.cy)
    pinch.current = { d, cx, cy }
  }

  const pan = tool === 'select' || tool === 'hand'
  // Con una fase elegida, las anteriores se ven atenuadas y las siguientes se ocultan.
  const shown = plan.els.filter((e) => phase < 0 || e.phase <= phase)
  const ev = (el: El) => ({
    id: `e${el.id}`, x: el.x, y: el.y, rotation: el.rot, scaleX: el.scale, scaleY: el.scale, opacity: phase < 0 || el.phase === phase ? 1 : 0.35,
    draggable: tool === 'select', listening: tool === 'select' || tool === 'erase',
    onPointerDown: () => { if (tool === 'select') onSel(el.id); if (tool === 'erase') onRemove(el.id) },
    onPointerEnter: () => { if (tool === 'erase' && down.current) onRemove(el.id) },
    onDragEnd: (e: Konva.KonvaEventObject<DragEvent>) => onPatch(el.id, { x: e.target.x(), y: e.target.y() }),
    onTransformEnd: (e: Konva.KonvaEventObject<Event>) => { const n = e.target; onPatch(el.id, { x: n.x(), y: n.y(), rot: n.rotation(), scale: n.scaleX() }) },
  })
  return (
    <div ref={box} className={`stage tool-${tool}`}>
      {size.w > 0 && (
        <Stage ref={stageRef} width={size.w} height={size.h} x={view.x} y={view.y} scaleX={view.k} scaleY={view.k} draggable={pan}
          onDragEnd={(e) => { if (e.target === e.target.getStage()) { const s = e.target; setView((v) => ({ ...v, x: s.x(), y: s.y() })) } }}
          onWheel={(e) => { e.evt.preventDefault(); const p = stageRef.current!.getPointerPosition()!; zoom(p.x, p.y, Math.exp(-e.evt.deltaY * 0.0015)) }}
          onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerLeave={end}
          onTouchMove={touch} onTouchEnd={(e) => { if (e.evt.touches.length < 2) pinch.current = null }}>
          <Layer listening={pan}>{bg ? <KImage name="bg" image={bg} width={plan.w} height={plan.h} /> : !plan.image && <Field w={plan.w} h={plan.h} />}</Layer>
          <Layer>
            {shown.map((el) => <Shape key={el.id} el={el} tile={plan.tile} props={ev(el)} />)}
            {draft && <Shape el={draft} tile={plan.tile} props={{ x: draft.x, y: draft.y, listening: false }} />}
            <Transformer ref={tr} keepRatio enabledAnchors={['top-left', 'top-right', 'bottom-left', 'bottom-right']} anchorSize={14} anchorCornerRadius={7} rotateAnchorOffset={28} borderStroke="#ffd23f" anchorStroke="#13211c" anchorFill="#ffd23f" boundBoxFunc={(o, n) => (Math.abs(n.width) < 10 ? o : n)} />
          </Layer>
        </Stage>
      )}
    </div>
  )
}

function Shape({ el, tile, props }: { el: El; tile: number; props: Konva.NodeConfig }) {
  switch (el.t) {
    case 'icon': return <Icon el={el} tile={tile} props={props} />
    case 'free': case 'mark': return <Line {...props} points={el.pts} stroke={el.color} strokeWidth={el.w} lineCap="round" lineJoin="round" tension={0.35} opacity={(props.opacity ?? 1) * (el.t === 'mark' ? 0.4 : 1)} hitStrokeWidth={Math.max(20, el.w)} />
    case 'line': return <Line {...props} points={el.pts} stroke={el.color} strokeWidth={el.w} lineCap="round" hitStrokeWidth={24} />
    case 'arrow': return <Arrow {...props} points={el.pts} stroke={el.color} fill={el.color} strokeWidth={el.w} pointerLength={el.w * 3 + 6} pointerWidth={el.w * 3 + 6} lineCap="round" hitStrokeWidth={24} />
    case 'rect': return <Rect {...props} width={el.wd} height={el.hd} stroke={el.color} strokeWidth={el.w} fill={`${el.color}22`} cornerRadius={4} />
    case 'ellipse': return <Group {...props}><Ellipse x={el.wd / 2} y={el.hd / 2} radiusX={Math.abs(el.wd / 2)} radiusY={Math.abs(el.hd / 2)} stroke={el.color} strokeWidth={el.w} fill={`${el.color}22`} /></Group>
    case 'text': return <Text {...props} text={el.text || ' '} fontSize={40} fontFamily="'Lilita One'" fill={el.color} stroke={el.color === '#1b1b1b' ? '#fff' : '#13211c'} strokeWidth={8} fillAfterStrokeEnabled lineJoin="round" />
    case 'num': return <Group {...props}><Circle radius={26} fill={el.color} stroke="#13211c" strokeWidth={4} /><Text text={String(el.n)} fontSize={32} fontFamily="'Lilita One'" fill={el.color === '#1b1b1b' ? '#fff' : '#13211c'} width={52} height={52} x={-26} y={-25} align="center" verticalAlign="middle" /></Group>
  }
}
function Icon({ el, tile, props }: { el: Extract<El, { t: 'icon' }>; tile: number; props: Konva.NodeConfig }) {
  const img = useImg(imgUrl(el.img))
  const R = 34, k = img ? (R * 1.7) / Math.max(img.width, img.height) : 1
  // En la vista isométrica el radio r ocupa r/√2 anchos de casilla, y el alto es 3/4 del ancho.
  const rx = el.radius ? (el.radius * tile) / Math.SQRT2 : 0
  return (
    <Group {...props}>
      {rx > 0 && <Ellipse radiusX={rx} radiusY={rx * 0.75} fill={`${el.color}4d`} stroke={el.color} strokeWidth={4} />}
      <Circle radius={R} fill="rgba(19,33,28,.72)" stroke={el.color} strokeWidth={4} />
      {img ? <KImage image={img} width={img.width * k} height={img.height * k} x={(-img.width * k) / 2} y={(-img.height * k) / 2} />
        : <Text text={el.name} width={R * 2 - 8} height={R * 2} x={-R + 4} y={-R} align="center" verticalAlign="middle" fontSize={14} fill="#fff" fontStyle="700" />}
      {el.count > 1 && <Text text={`×${el.count}`} x={10} y={12} fontSize={28} fontFamily="'Lilita One'" fill="#fff" stroke="#13211c" strokeWidth={7} fillAfterStrokeEnabled lineJoin="round" />}
    </Group>
  )
}
/** Campo de 44×44 casillas para ensayar sin captura. */
function Field({ w, h }: { w: number; h: number }) {
  const lines = useMemo(() => {
    const n = 44, W = Math.min(w, h / 0.75) * 0.96, H = W * 0.75, cx = w / 2, cy = h / 2
    const p = (a: number, b: number) => [cx + ((a - b) / n) * (W / 2), cy - H / 2 + ((a + b) / n) * (H / 2)]
    return { diamond: [...p(0, 0), ...p(n, 0), ...p(n, n), ...p(0, n)], grid: Array.from({ length: n + 1 }, (_, i) => [[...p(i, 0), ...p(i, n)], [...p(0, i), ...p(n, i)]]).flat() }
  }, [w, h])
  return <><Rect name="bg" width={w} height={h} fill="#3f6b35" /><Line points={lines.diamond} closed fill="#6fa04a" listening={false} />{lines.grid.map((g, i) => <Line key={i} points={g} stroke="#5d8b3d" strokeWidth={i % 8 < 2 ? 2 : 1} listening={false} />)}</>
}
