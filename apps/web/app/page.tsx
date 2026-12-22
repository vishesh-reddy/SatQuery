"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowUpFromLine,
  CircleHelp,
  Clock3,
  History as HistoryIcon,
  LoaderCircle,
  PanelsTopLeft,
  Upload,
  X,
} from "lucide-react";
import Viewer from "../components/Viewer";
import Inspector from "../components/Inspector";
import { Details, Dialog, History, Review, Setup } from "../components/Dialogs";
import { type Analysis, type Inspection, type Service, status, upload } from "../lib/api";
import { type Scene, type Sample, address, samples } from "../lib/scenes";

type Panel =
  "Service settings" | "Image details" | "Analysis history" | "Analysis result" | "Workspace guide";
function Logo() {
  return (
    <div className="logo flex items-center">
      <svg width="40" height="40" viewBox="0 0 44 44" aria-hidden="true">
        <g stroke="currentColor" strokeWidth="2.55" fill="none" transform="rotate(-35 22 22)">
          <circle cx="22" cy="22" r="14" />
          <path d="M9 18 C-5 19 -3 28 22 28 S49 19 35 18" />
        </g>
        <circle
          cx="35.5"
          cy="9.3"
          r="4.6"
          fill="currentColor"
          stroke="var(--surface)"
          strokeWidth="1.5"
        />
      </svg>
      <span>
        SatQuery <em>AI</em>
      </span>
    </div>
  );
}

export default function Workspace() {
  const [scene, setScene] = useState<Scene>();
  const [panel, setPanel] = useState<Panel>();
  const [service, setService] = useState<Service | null>(null);
  const [analysis, setAnalysis] = useState<Analysis>();
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [drag, setDrag] = useState(false);
  const [warning, setWarning] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const inspection = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    setService(await status());
  }, []);
  const load = useCallback(async (item: Sample | File) => {
    inspection.current?.abort();
    const controller = new AbortController();
    const { signal } = controller;
    inspection.current = controller;
    setLoading(true);
    setWarning("");
    try {
      let file: File;
      let sample: Sample | undefined;
      if (item instanceof File) {
        file = item;
        if (file.size > 20 * 1024 * 1024)
          throw Error("Image exceeds 20 MiB. Choose a smaller file.");
      } else {
        sample = item;
        const res = await fetch(address(item), { signal });
        if (!res.ok) throw Error("Sample image is unavailable.");
        file = new File([await res.blob()], item.key + ".jpg", { type: "image/jpeg" });
      }
      const image = await upload<Inspection>(file, undefined, signal);
      if (!signal.aborted)
        setScene({
          file,
          src: sample ? address(sample) : URL.createObjectURL(file),
          image,
          sample,
        });
    } catch (e) {
      if (!signal.aborted) setWarning((e as Error).message);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, []);
  useEffect(() => {
    load(samples[0]);
    refresh();
    const id = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", refresh);
      inspection.current?.abort();
    };
  }, [load, refresh]);
  useEffect(
    () => () => {
      if (scene && !scene.sample) URL.revokeObjectURL(scene.src);
    },
    [scene],
  );
  function change(files: FileList | null) {
    setDrag(false);
    if (busy || !files?.length) return;
    if (files.length !== 1) {
      setWarning("Select only one image at a time.");
      return;
    }
    load(files[0]);
  }
  function show(run: Analysis) {
    setAnalysis(run);
    setPanel("Analysis result");
  }
  const setup = () => setPanel("Service settings");
  const details = () => setPanel("Image details");
  return (
    <main
      className="workspace"
      onDragOver={(e) => {
        e.preventDefault();
        if (e.dataTransfer.types.includes("Files") && !busy && !panel) setDrag(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        if (!panel) change(e.dataTransfer.files);
      }}
    >
      <header className="top flex items-center">
        <Logo />
        <nav className="h-full flex items-stretch">
          <button
            onClick={() => document.querySelector<HTMLElement>(".frame")?.focus()}
            aria-current="page"
          >
            <PanelsTopLeft />
            Workspace
          </button>
          <button aria-label="History" onClick={() => setPanel("Analysis history")}>
            <HistoryIcon />
            <span>History</span>
          </button>
        </nav>
        <div className="actions flex items-center ml-auto">
          <button
            className="service"
            aria-label="Service settings"
            title="Service settings"
            onClick={setup}
          >
            <i className={service?.api ? "ok" : ""} />
            <span>{service?.api ? "API connected" : service ? "API offline" : "Connecting"}</span>
          </button>
          <button
            className="icon-btn guide"
            onClick={() => setPanel("Workspace guide")}
            title="Workspace guide"
            aria-label="Workspace guide"
          >
            <CircleHelp />
          </button>
          <input
            hidden
            type="file"
            ref={input}
            accept="image/jpeg,image/png,image/webp"
            aria-label="Choose image"
            onChange={(e) => {
              change(e.target.files);
              e.target.value = "";
            }}
          />
          <button
            className="primary upload"
            title="One JPEG, PNG or WebP · up to 20 MiB and 16 MP"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            <Upload />
            Upload image
          </button>
        </div>
      </header>
      {scene ? (
        <div className="panels">
          <Viewer
            key={"viewer:" + scene.src}
            scene={scene}
            choose={load}
            locked={busy}
            details={details}
          />
          <Inspector
            key={"inspector:" + scene.src}
            busy={busy}
            loading={loading}
            lock={setBusy}
            setup={setup}
            details={details}
            scene={scene}
            service={service}
            showResult={show}
          />
        </div>
      ) : (
        <div className="start flex flex-col items-center justify-center gap-4" role="status">
          {loading ? (
            <>
              <LoaderCircle className="animate-spin accent" />
              Inspecting sample…
            </>
          ) : (
            <>
              <AlertCircle />
              <h2>Couldn’t inspect the scene</h2>
              <p>{warning}</p>
              <div className="flex gap-3">
                <button className="secondary" onClick={setup}>
                  Connection details
                </button>
                <button
                  className="primary"
                  onClick={() => {
                    refresh();
                    load(samples[0]);
                  }}
                >
                  Retry sample
                </button>
              </div>
            </>
          )}
        </div>
      )}
      {scene && loading && (
        <div role="status" className="toast">
          <LoaderCircle className="animate-spin" />
          Inspecting image…
        </div>
      )}
      {scene && warning && (
        <div className="toast" role="alert">
          <AlertCircle />
          {warning}
          <button onClick={() => setWarning("")} aria-label="Dismiss">
            <X />
          </button>
        </div>
      )}
      {drag && (
        <div className="drop">
          <ArrowUpFromLine size={40} />
          Drop a single image<small>JPEG, PNG or WebP · Up to 20 MiB and 16 MP</small>
        </div>
      )}
      {panel && (
        <Dialog key={panel} title={panel} close={() => setPanel(undefined)}>
          {panel === "Service settings" && <Setup service={service} refresh={refresh} />}
          {panel === "Image details" && scene && <Details scene={scene} />}
          {panel === "Analysis history" && <History open={show} />}
          {panel === "Analysis result" && analysis && <Review run={analysis} service={service} />}
          {panel === "Workspace guide" && (
            <div className="dialog-content">
              <h3>Explore an image</h3>
              <p>
                Choose a NASA scene below the viewer or upload one JPEG, PNG or WebP up to 20 MiB
                and 16 megapixels. You can also drag a single file into the workspace.
              </p>
              <h3>Read the pixels</h3>
              <p>
                Scroll or double-click to zoom. Drag to pan. Use the eyedropper to select a pixel.
                Filters only affect your display. Fit the image or enter focus view to see the full
                frame.
              </p>
              <p>
                With the viewer focused, use + and − to zoom, the arrows to pan, and 0 to fit. Press
                Escape to exit a tool or focus view.
              </p>
              <h3>Review an interpretation</h3>
              <p>
                Inspection stays local. When hosted vision is configured, run a question with Ctrl +
                Enter. Check the evidence before trusting the answer. Correct it or export the
                result in the review window.
              </p>
              <button className="secondary" onClick={() => setPanel("Analysis history")}>
                <Clock3 />
                Open history
              </button>
            </div>
          )}
        </Dialog>
      )}
    </main>
  );
}
