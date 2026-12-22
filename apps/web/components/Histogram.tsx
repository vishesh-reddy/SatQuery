import { useEffect, useState } from "react";
import type { Scene } from "../lib/scenes";

function distribution(image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  const factor = Math.min(1, 650 / Math.max(image.naturalWidth, image.naturalHeight));
  canvas.width = Math.max(1, Math.round(image.naturalWidth * factor));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * factor));
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const bins = [new Uint32Array(128), new Uint32Array(128), new Uint32Array(128)];
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    for (let c = 0; c < 3; c++) bins[c][data[i + c] >> 1]++;
  }
  const max = Math.max(1, ...bins.map((b) => Math.max(...b)));
  return bins.map((channel) =>
    Array.from(channel, (v, i) => i * 2 + "," + (68 - (65 * v) / max).toFixed(1)).join(" "),
  );
}
const channels = ["Red", "Green", "Blue"];
export default function Histogram({ scene }: { scene: Scene }) {
  const [plots, setPlots] = useState<string[]>([]);
  const [visible, setVisible] = useState([true, true, true]);
  useEffect(() => {
    const image = new Image();
    image.onload = () => setPlots(distribution(image));
    image.src = scene.src;
    return () => {
      image.onload = null;
    };
  }, [scene]);
  return (
    <div className="histogram">
      <div className="flex items-center justify-between">
        <span title="Sampled from a preview of the original image. Transparent pixels excluded.">
          RGB histogram
        </span>
        <div className="flex gap-1">
          {channels.map((c, i) => (
            <button
              key={c}
              className={"channel c" + i}
              aria-label={c + " channel"}
              aria-pressed={visible[i]}
              onClick={() => setVisible(visible.map((v, j) => (j === i ? !v : v)))}
            >
              {c[0]}
            </button>
          ))}
        </div>
      </div>
      <svg
        className="plot"
        viewBox="0 0 254 70"
        preserveAspectRatio="none"
        role="img"
        aria-label="Sampled red, green and blue channel intensities, from 0 to 255"
      >
        {[0, 1, 2, 3, 4].map((t) => (
          <line
            key={t}
            x1={t * 63.5}
            x2={t * 63.5}
            y1="0"
            y2="70"
            stroke="currentColor"
            strokeDasharray="2 3"
          />
        ))}
        {plots.map(
          (p, i) =>
            visible[i] && (
              <polygon
                key={i}
                className={"c" + i}
                points={"0,70 " + p + " 254,70"}
                fill="currentColor"
                fillOpacity=".22"
                stroke="currentColor"
                strokeWidth="1.2"
                vectorEffect="non-scaling-stroke"
              />
            ),
        )}
      </svg>
      <div className="flex justify-between font-mono axis">
        <span>0</span>
        <span>64</span>
        <span>128</span>
        <span>192</span>
        <span>255</span>
      </div>
    </div>
  );
}
