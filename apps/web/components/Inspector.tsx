import { useRef, useState } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  Box,
  ChevronRight,
  FileImage,
  HardDrive,
  Layers,
  LoaderCircle,
  ScanLine,
  Settings2,
  Sparkles,
  Trees,
  Waves,
} from "lucide-react";
import { type Service, type Analysis, size, upload, remember } from "../lib/api";
import type { Scene } from "../lib/scenes";
import Histogram from "./Histogram";

const prompts = [
  { icon: Layers, text: "Describe the land cover" },
  { icon: Waves, text: "Is there evidence of flooding?" },
  { icon: Trees, text: "Identify vegetation patterns" },
];

type Props = {
  scene: Scene;
  service: Service | null;
  setup: () => void;
  details: () => void;
  showResult: (run: Analysis) => void;
  busy: boolean;
  loading: boolean;
  lock: (b: boolean) => void;
};
export default function Inspector({
  scene,
  service,
  setup,
  details,
  showResult,
  busy,
  loading,
  lock,
}: Props) {
  const [question, setQuestion] = useState("");
  const [error, setError] = useState("");
  const prompt = useRef<HTMLTextAreaElement>(null);
  const ready = service?.ready?.vision_configured;
  const { image } = scene;
  async function submit() {
    if (busy || loading) return;
    if (!ready) {
      setup();
      return;
    }
    if (!question.trim()) {
      prompt.current?.focus();
      return;
    }
    lock(true);
    setError("");
    try {
      const run = await upload<Analysis>(scene.file, question.trim());
      remember(run);
      showResult(run);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      lock(false);
    }
  }
  return (
    <aside className="inspector" aria-label="Analysis panel">
      <section className="ask">
        <div className="section-heading">
          <h2>
            <Sparkles className="accent" /> Ask SatQuery
          </h2>
          <button
            className="icon-btn"
            onClick={setup}
            title="AI connection settings"
            aria-label="AI connection settings"
          >
            <Settings2 />
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="prompt-box">
            <textarea
              maxLength={1000}
              disabled={busy}
              aria-label="Question"
              ref={prompt}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder="Ask a question about this scene…"
            />
            <div className="prompt-meta">
              <span>{question.length} / 1000</span>
              <span className="shortcut">
                <kbd>Ctrl</kbd> <kbd>↵</kbd>
              </span>
            </div>
          </div>
          <div className="suggestions">
            <h3 className="mini">Suggested questions</h3>
            {prompts.map(({ icon: Icon, text }) => (
              <button
                key={text}
                type="button"
                disabled={busy}
                onClick={() => {
                  setQuestion(text);
                  prompt.current?.focus();
                }}
              >
                <Icon />
                {text}
                <ArrowUpRight />
              </button>
            ))}
          </div>
          {error && (
            <p className="danger" role="alert">
              {error}
            </p>
          )}
          <button
            className="primary run"
            type="submit"
            disabled={busy || loading || (!!ready && !question.trim())}
          >
            {busy ? (
              <>
                <LoaderCircle className="animate-spin" />
                Analyzing scene…
              </>
            ) : ready ? (
              <>
                Run analysis
                <ArrowRight />
              </>
            ) : (
              <>
                Set up AI analysis
                <ArrowRight />
              </>
            )}
          </button>
          <div className="note">
            {ready
              ? service.ready?.memory_configured
                ? "Sends a preview to Groq and uses Hindsight."
                : "Sends a preview and question to Groq."
              : "Local inspection works without an AI key."}
          </div>
        </form>
      </section>
      <section className="properties">
        <div className="section-heading">
          <h2>
            <Box /> Image details
          </h2>
          <button className="link" onClick={details}>
            View all <ChevronRight />
          </button>
        </div>
        <dl className="metadata">
          <div>
            <dt>
              <FileImage />
              Format
            </dt>
            <dd>{image.format}</dd>
          </div>
          <div>
            <dt>
              <ScanLine />
              Dimensions
            </dt>
            <dd>
              {image.width} × {image.height} px
            </dd>
          </div>
          <div>
            <dt>
              <HardDrive />
              File size
            </dt>
            <dd>{size(image.size_bytes)}</dd>
          </div>
        </dl>
        <Histogram scene={scene} />
      </section>
    </aside>
  );
}
