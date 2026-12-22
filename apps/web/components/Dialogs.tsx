import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  Check,
  ChevronRight,
  Download,
  ExternalLink,
  LoaderCircle,
  RefreshCw,
  X,
} from "lucide-react";
import { type Scene, source } from "../lib/scenes";
import {
  getAnalysis,
  recent,
  remember,
  sendCorrection,
  size,
  type Analysis,
  type Feedback,
  type Service,
} from "../lib/api";

export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={close}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="dialog-inner">
        <header className="flex justify-between items-center">
          <h2 id="dialog-title">{title}</h2>
          <button className="icon-btn" aria-label="Close" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function Details({ scene }: { scene: Scene }) {
  const { image, sample, file } = scene;
  return (
    <div className="dialog-content">
      <dl className="metadata">
        <div>
          <dt>File</dt>
          <dd>{file.name}</dd>
        </div>
        <div>
          <dt>Image</dt>
          <dd>
            {image.format} · {image.width} × {image.height} px
          </dd>
        </div>
        <div>
          <dt>File size</dt>
          <dd>
            {size(file.size)} ({file.size.toLocaleString()} bytes)
          </dd>
        </div>
        <div>
          <dt>SHA-256</dt>
          <dd className="font-mono text-xs">{image.sha256}</dd>
        </div>
      </dl>
      <p>
        Dimensions follow the display orientation. The histogram samples a preview of the original
        image. Colors describe visible pixels only.
      </p>
      {sample ? (
        <>
          <h3>{sample.name}</h3>
          <p>
            {sample.place} · {sample.sensor} · {sample.date}
          </p>
          <p>
            Image credit: {sample.credit}. JPEG served by NASA Earth Observatory. Location,
            instrument and date come from its caption.
          </p>
          <a className="link" target="_blank" rel="noreferrer" href={source(sample)}>
            View NASA source <ExternalLink />
          </a>
        </>
      ) : (
        <p>No geographic information is inferred from your filename.</p>
      )}
      <a className="secondary" href={scene.src} download={file.name}>
        <Download /> Download original
      </a>
    </div>
  );
}

export function Setup({
  service,
  refresh,
}: {
  service: Service | null;
  refresh: () => Promise<void>;
}) {
  const [waiting, setWaiting] = useState(false);
  return (
    <div className="dialog-content">
      <dl className="metadata">
        <div>
          <dt>Local API</dt>
          <dd>{!service ? "Checking…" : service.api ? "Connected" : "Offline"}</dd>
        </div>
        <div>
          <dt>PostGIS storage</dt>
          <dd>{service?.ready ? "Ready" : "Unavailable"}</dd>
        </div>
        <div>
          <dt>Groq vision</dt>
          <dd>{service?.ready?.vision_configured ? "Key configured" : "Not configured"}</dd>
        </div>
        <div>
          <dt>Hindsight memory</dt>
          <dd>{service?.ready?.memory_configured ? "Key configured" : "Off"}</dd>
        </div>
      </dl>
      <button
        className="secondary"
        disabled={waiting}
        onClick={async () => {
          setWaiting(true);
          await refresh();
          setWaiting(false);
        }}
      >
        <RefreshCw className={waiting ? "animate-spin" : ""} /> Recheck connection
      </button>
      <h3>Enable hosted analysis</h3>
      <p>
        Image inspection runs on the local API. To ask a question, configure Groq on the server.
        Hindsight is optional.
      </p>
      <ol className="list-decimal ml-5 space-y-2">
        <li>
          Set <code>SATQUERY_GROQ_KEY</code> in the repository root’s private <code>.env</code> file
          for Docker Compose.
        </li>
        <li>
          Recreate the API service with the same Compose project and port, then recheck the
          connection here.
        </li>
      </ol>
      <p>
        Groq receives a preview and your question only when you run analysis. Questions, answers and
        corrections are stored locally. If enabled, Hindsight receives questions and corrections,
        and relevant feedback can go to Groq.
      </p>
      <p>Key presence does not confirm provider access. Keep keys out of this browser and Git.</p>
    </div>
  );
}
export function History({ open }: { open: (run: Analysis) => void }) {
  const [id, setId] = useState("");
  const [entries] = useState(recent);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState("");
  async function lookup(value: string) {
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value)) {
      setError("Enter a full analysis ID, including the dashes.");
      return;
    }
    setError("");
    setWaiting(true);
    try {
      const run = await getAnalysis(value.toLowerCase());
      remember(run);
      open(run);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setWaiting(false);
    }
  }
  return (
    <div className="dialog-content">
      <p>
        Recent analyses from this browser. Only the last 20 IDs and dates are remembered here. Open
        a saved result by ID from the same server.
      </p>
      <form
        className="lookup flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          lookup(id.trim());
        }}
      >
        <input
          className="min-w-0 flex-1"
          aria-label="Analysis ID"
          value={id}
          onChange={(e) => setId(e.target.value)}
          placeholder="Paste analysis ID"
        />
        <button className="primary" disabled={waiting || !id.trim()}>
          Open <ArrowRight />
        </button>
      </form>
      {error && (
        <p role="alert" className="danger">
          {error}
        </p>
      )}
      {waiting && <p role="status">Loading analysis…</p>}
      {entries.length === 0 ? (
        <p className="empty">Run an analysis to start your history.</p>
      ) : (
        entries.map((row) => (
          <button
            key={row.id}
            className="history-row"
            disabled={waiting}
            onClick={() => lookup(row.id)}
          >
            <span>
              {new Date(row.created_at).toLocaleString()}
              <small className="block font-mono">{row.id}</small>
            </span>
            <ChevronRight />
          </button>
        ))
      )}
    </div>
  );
}
export function Review({ run, service }: { run: Analysis; service: Service | null }) {
  const [text, setText] = useState("");
  const [receipt, setReceipt] = useState<Feedback>();
  const [error, setError] = useState("");
  const [waiting, setWaiting] = useState(false);
  async function submit() {
    setWaiting(true);
    setError("");
    try {
      setReceipt(await sendCorrection(run.id, text.trim()));
      setText("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setWaiting(false);
    }
  }
  function download() {
    const anchor = document.createElement("a");
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(run, null, 2)], { type: "application/json" }),
    );
    anchor.href = url;
    anchor.download = "satquery-" + run.id + ".json";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <div className="dialog-content">
      <small>
        {new Date(run.created_at).toLocaleString()} · {run.model}
      </small>
      <h3>{run.question}</h3>
      <div className="answer">
        {run.answer
          .split("\n")
          .map((line, i) =>
            /^#{1,5} /.test(line) ? (
              <h4 key={i}>{line.replace(/^#+ /, "")}</h4>
            ) : (
              <div key={i}>{line || <br />}</div>
            ),
          )}
      </div>
      <small>
        AI interpretation · {run.memories_used} memories used · {run.memory_status}
      </small>
      <details>
        <summary>Analysis ID and image fingerprint</summary>
        <p className="font-mono text-xs">{run.id}</p>
        <p>
          {run.image.width} × {run.image.height} px · {run.image.format}
        </p>
        <p className="font-mono text-xs">SHA-256 {run.image.sha256}</p>
      </details>
      <button className="secondary" onClick={download}>
        <Download /> Export JSON
      </button>
      <h3>Analyst correction</h3>
      {receipt ? (
        <p role="status" className="success">
          <Check />
          {receipt.memory_saved
            ? "Saved locally and sent to Hindsight."
            : "Saved locally. No memory copy was confirmed."}
        </p>
      ) : (
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <textarea
            placeholder="What should be corrected?"
            aria-label="Correction"
            maxLength={2000}
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          {(service?.ready?.memory_configured || !service?.ready) && (
            <small>
              With memory enabled, your correction and the original question also go to Hindsight.
            </small>
          )}
          {error && (
            <p className="danger" role="alert">
              {error}
            </p>
          )}
          <button className="primary" disabled={!text.trim() || waiting}>
            {waiting && <LoaderCircle className="animate-spin" />}Save correction
          </button>
        </form>
      )}
    </div>
  );
}
