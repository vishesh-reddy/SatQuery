import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  CalendarDays,
  Check,
  ChevronDown,
  Grid3x3,
  Hand,
  Layers,
  MapPin,
  Maximize,
  Minus,
  Minimize,
  Pipette,
  Plus,
  Satellite,
  Scan,
  X,
} from "lucide-react";
import { address, samples, type Sample, type Scene } from "../lib/scenes";
import { size } from "../lib/api";

type Point = { x: number; y: number };
type View = Point & { zoom: number };
type Reading = Point & { rgb: number[]; hex: string };

const filters = {
  Original: "none",
  "High contrast": "contrast(135%)",
  Grayscale: "grayscale(100%)",
  "Boost color": "saturate(175%)",
};
const clamp = (n: number, bound: number) => Math.max(-bound, Math.min(n, bound));

export default function Viewer({
  scene,
  choose,
  locked,
  details,
}: {
  scene: Scene;
  choose: (sample: Sample) => void;
  locked: boolean;
  details: () => void;
}) {
  const {
    sample,
    image: { width, height },
  } = scene;
  const [expanded, setExpanded] = useState(false);
  const [grid, setGrid] = useState(false);
  const [picker, setPicker] = useState(false);
  const [reading, setReading] = useState<Reading>();
  const [menu, setMenu] = useState(false);
  const [mode, setMode] = useState<keyof typeof filters>("Original");
  const [box, setBox] = useState({ w: 0, h: 0 });
  const frame = useRef<HTMLDivElement>(null);
  const photo = useRef<HTMLImageElement>(null);
  const samplesCanvas = useRef<HTMLCanvasElement | null>(null);
  const drag = useRef<(Point & { start: View }) | null>(null);
  const [current, setCurrent] = useState<View>();
  const fit = Math.min(box.w / width, box.h / height) || 1;
  const fill = Math.max(box.w / width, box.h / height) || 1;
  const minZoom = Math.min(fit, 1);
  const maxZoom = Math.max(5, fill * 3);
  const zoom = Math.max(
    minZoom,
    Math.min(maxZoom, current?.zoom ?? (sample && !expanded ? fill : Math.min(fit, 1))),
  );
  function bounded(x: number, y: number, z: number): View {
    return {
      zoom: z,
      x: clamp(x, Math.max(0, (width * z - box.w) / 2)),
      y: clamp(y, Math.max(0, (height * z - box.h) / 2)),
    };
  }
  const view = bounded(current?.x || 0, current?.y || 0, zoom);
  function scale(factor: number, origin = { x: 0, y: 0 }) {
    const next = Math.max(minZoom, Math.min(maxZoom, zoom * factor));
    setCurrent(
      bounded(
        origin.x + ((view.x - origin.x) * next) / zoom,
        origin.y + ((view.y - origin.y) * next) / zoom,
        next,
      ),
    );
  }
  function toggleExpanded() {
    setExpanded((e) => !e);
    setCurrent(undefined);
  }
  useEffect(() => {
    const element = frame.current!;
    const observer = new ResizeObserver(([entry]) => {
      setBox({ w: entry.contentRect.width, h: entry.contentRect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape" || document.querySelector("dialog[open]")) return;
      if (menu) setMenu(false);
      else if (picker) {
        setPicker(false);
        setReading(undefined);
      } else if (expanded) {
        setExpanded(false);
        setCurrent(undefined);
      }
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [expanded, menu, picker]);

  const scaleFn = useRef(scale);
  useEffect(() => {
    scaleFn.current = scale;
  });
  useEffect(() => {
    const el = frame.current!;
    function wheel(event: WheelEvent) {
      if (event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      scaleFn.current(Math.exp(-event.deltaY * 0.0018), {
        x: event.clientX - rect.left - rect.width / 2,
        y: event.clientY - rect.top - rect.height / 2,
      });
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  function samplePixel(e: PointerEvent) {
    const img = photo.current;
    if (!img?.naturalWidth) return;
    const r = img.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) * img.naturalWidth) / r.width);
    const y = Math.floor(((e.clientY - r.top) * img.naturalHeight) / r.height);
    if (x < 0 || y < 0 || x >= img.naturalWidth || y >= img.naturalHeight) return;
    const canvas = (samplesCanvas.current ??= document.createElement("canvas"));
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(img, x, y, 1, 1, 0, 0, 1, 1);
    const rgb = Array.from(ctx.getImageData(0, 0, 1, 1).data).slice(0, 3);
    setReading({
      x,
      y,
      rgb,
      hex:
        "#" +
        rgb
          .map((v) => v.toString(16).padStart(2, "0"))
          .join("")
          .toUpperCase(),
    });
  }
  function pan(e: PointerEvent) {
    if (!drag.current) return;
    const { start, x, y } = drag.current;
    setCurrent(bounded(start.x + e.clientX - x, start.y + e.clientY - y, start.zoom));
  }
  const active = sample ? samples.indexOf(sample) : -1;
  return (
    <section className={"viewer " + (expanded ? "expanded" : "")} aria-label="Scene viewer">
      <div
        ref={frame}
        className={"frame " + (picker ? "sampling" : "")}
        tabIndex={0}
        aria-label="Image viewport. Use plus and minus to zoom, arrows to pan and 0 to fit."
        onKeyDown={(e) => {
          const directions: Record<string, number[]> = {
            ArrowUp: [0, 36],
            ArrowDown: [0, -36],
            ArrowRight: [-36, 0],
            ArrowLeft: [36, 0],
          };
          const d = directions[e.key];
          if (d) {
            e.preventDefault();
            setCurrent(bounded(view.x + d[0], view.y + d[1], zoom));
          }
          if (e.key === "+" || e.key === "=") scale(1.25);
          if (e.key === "-") scale(0.8);
          if (e.key === "0") setCurrent({ x: 0, y: 0, zoom: fit });
        }}
        onPointerDown={(e) => {
          setMenu(false);
          if (picker) {
            samplePixel(e);
            return;
          }
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, start: view };
        }}
        onPointerMove={pan}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onDoubleClick={() => {
          if (!picker) scale(1.5);
        }}
      >
        <div
          className="plane"
          style={{
            width: width * zoom,
            height: height * zoom,
            transform: "translate(-50%,-50%) translate(" + view.x + "px," + view.y + "px)",
          }}
        >
          <img
            ref={photo}
            src={scene.src}
            draggable={false}
            alt={sample?.alt || scene.file.name}
            style={{ filter: filters[mode] }}
          />
          {grid && <div className="grid-lines" data-testid="grid" />}
          {reading && picker && (
            <div
              className="target"
              style={{ left: (reading.x + 0.5) * zoom, top: (reading.y + 0.5) * zoom }}
            />
          )}
        </div>
      </div>
      <div className="viewer-tools">
        <div className="floating toolset">
          <button
            title="Pan"
            aria-label="Pan"
            aria-pressed={!picker}
            onClick={() => {
              setPicker(false);
              setReading(undefined);
            }}
          >
            <Hand />
          </button>
          <button
            title="Sample pixel"
            aria-label="Sample pixel"
            aria-pressed={picker}
            onClick={() => {
              setPicker((v) => !v);
              setReading(undefined);
            }}
          >
            <Pipette />
          </button>
          <button
            title="Grid"
            aria-label="Grid"
            aria-pressed={grid}
            onClick={() => setGrid((v) => !v)}
          >
            <Grid3x3 />
          </button>
        </div>
        <div
          className="relative"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setMenu(false);
          }}
        >
          <button
            className="floating mode"
            aria-label="Display filter"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            <Layers />
            {mode}
            <ChevronDown size={14} />
          </button>
          {menu && (
            <div className="filters floating">
              {(Object.keys(filters) as (keyof typeof filters)[]).map((f) => (
                <button
                  key={f}
                  onClick={() => {
                    setMode(f);
                    setMenu(false);
                  }}
                >
                  {f}
                  {mode === f && <Check size={15} />}
                </button>
              ))}
              <span>Display only</span>
            </div>
          )}
        </div>
        <button
          className="floating expand"
          title={expanded ? "Exit focus view" : "Focus view"}
          aria-label={expanded ? "Exit focus view" : "Focus view"}
          onClick={toggleExpanded}
        >
          {expanded ? <Minimize /> : <Maximize />}
        </button>
      </div>
      {picker && (
        <div role="status" className="readout floating">
          {reading ? (
            <>
              <span className="swatch" style={{ background: reading.hex }} />
              {reading.hex} · RGB {reading.rgb.join(", ")} · X {reading.x} Y {reading.y}
            </>
          ) : (
            "Select a pixel to read its original color."
          )}
          <button
            aria-label="Exit sampler"
            onClick={() => {
              setPicker(false);
              setReading(undefined);
            }}
          >
            <X size={14} />
          </button>
        </div>
      )}
      {!expanded && (
        <div className="caption">
          <div className="eyebrow">
            <span />
            {sample ? "Sample scene 0" + (active + 1) + " / 03" : "Your image"}
          </div>
          <h1 title={sample?.name || scene.file.name}>{sample?.name || scene.file.name}</h1>
          <div className="source-line">
            {sample ? (
              <>
                <span>
                  <MapPin />
                  {sample.place}
                </span>
                <span>
                  <Satellite />
                  {sample.sensor}
                </span>
                <span>
                  <CalendarDays />
                  {sample.date}
                </span>
              </>
            ) : (
              <>
                <span>{scene.image.format}</span>
                <span>
                  {scene.image.width} × {scene.image.height} px
                </span>
                <span>{size(scene.file.size)}</span>
              </>
            )}
          </div>
          <div className="filmstrip" role="group" aria-label="Sample scenes">
            {samples.map((s) => (
              <button
                key={s.key}
                onClick={() => choose(s)}
                disabled={locked}
                title={s.name}
                aria-label={"Load " + s.name}
                aria-pressed={sample === s}
              >
                <img alt="" src={address(s)} />
              </button>
            ))}
            <button className="credit" onClick={details}>
              {sample ? "Image credits" : "Image details"}
            </button>
          </div>
        </div>
      )}
      <div className="floating zoom">
        <button
          aria-label="Zoom out"
          title="Zoom out"
          disabled={zoom <= minZoom}
          onClick={() => scale(0.8)}
        >
          <Minus />
        </button>
        <button aria-label="Reset zoom" title="Reset zoom" onClick={() => setCurrent(undefined)}>
          {Math.round(zoom * 100)}%
        </button>
        <button
          aria-label="Zoom in"
          title="Zoom in"
          disabled={zoom >= maxZoom}
          onClick={() => scale(1.25)}
        >
          <Plus />
        </button>
        <i />
        <button
          aria-label="Fit entire image"
          title="Fit entire image"
          onClick={() => setCurrent({ x: 0, y: 0, zoom: fit })}
        >
          <Scan />
        </button>
      </div>
    </section>
  );
}
