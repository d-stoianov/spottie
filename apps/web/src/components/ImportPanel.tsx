import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileArchive, FolderOpen, Link2, Loader2, XCircle } from "lucide-react";
import { useRef, useState } from "react";
import type { ImportDto, MeDto } from "@spotme/shared";
import { api, putWithProgress } from "@/lib/api";
import { authClient, DRIVE_SCOPE } from "@/lib/auth";
import { useImports } from "@/lib/queries";
import { ButtonLink, Button, Card, CardHeader, ErrorNote, Input } from "./ui";

type Tab = "drive" | "zip" | "links";

export function ImportPanel({ albumId, me }: { albumId: string; me: MeDto }) {
  const [tab, setTab] = useState<Tab>("drive");
  const { data: imports } = useImports(albumId);
  const qc = useQueryClient();
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["imports", albumId] });
    qc.invalidateQueries({ queryKey: ["album", albumId] });
  };

  if (!me.limits.imports) {
    return (
      <Card className="p-6">
        <CardHeader title="Import" />
        <p className="text-[15px] text-muted">Bring photos from Google Drive, a zip archive, or a list of links. Bulk imports come with a free account, and your demo album moves over when you sign up.</p>
        <ButtonLink to="/sign-up" className="mt-5">
          Create free account
        </ButtonLink>
      </Card>
    );
  }

  const tabs: [Tab, string, typeof FolderOpen][] = [
    ["drive", "Google Drive", FolderOpen],
    ["zip", "Zip archive", FileArchive],
    ["links", "Links", Link2],
  ];

  return (
    <Card className="p-6">
      <CardHeader title="Import" />
      <div className="mb-5 flex gap-1 rounded-xl bg-canvas p-1 text-sm">
        {tabs.map(([key, label, Icon]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`focus-ring flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 font-medium transition-colors ${
              tab === key ? "bg-white text-primary shadow-sm" : "text-muted hover:text-ink"
            }`}
          >
            <Icon className="size-4" /> {label}
          </button>
        ))}
      </div>
      {tab === "drive" && <DriveImport albumId={albumId} me={me} onDone={refresh} />}
      {tab === "zip" && <ZipImport albumId={albumId} onDone={refresh} />}
      {tab === "links" && <LinksImport albumId={albumId} onDone={refresh} />}
      {imports && imports.length > 0 && (
        <ul className="mt-5 divide-y divide-line border-t border-line">
          {imports.slice(0, 5).map((i) => (
            <ImportRow key={i.id} imp={i} />
          ))}
        </ul>
      )}
    </Card>
  );
}

function ImportRow({ imp }: { imp: ImportDto }) {
  const running = imp.status === "QUEUED" || imp.status === "RUNNING";
  const done = imp.imported + imp.skipped + imp.failed;
  return (
    <li className="flex items-center gap-3 py-2.5 text-sm">
      {running ? (
        <Loader2 className="size-4 shrink-0 animate-spin text-primary" />
      ) : imp.status === "FAILED" ? (
        <XCircle className="size-4 shrink-0 text-red-600" />
      ) : (
        <CheckCircle2 className="size-4 shrink-0 text-ok" />
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{imp.label ?? imp.source}</p>
        <p className="truncate text-xs text-muted">
          {imp.status === "QUEUED"
            ? "Waiting to start…"
            : `${imp.imported} imported${imp.total ? ` of ${imp.total}` : ""}${imp.skipped ? ` · ${imp.skipped} skipped` : ""}${imp.failed ? ` · ${imp.failed} failed` : ""}`}
          {imp.error ? ` · ${imp.error}` : ""}
        </p>
      </div>
      {running && imp.total > 0 && <span className="tabular-nums text-xs text-muted">{Math.round((done / imp.total) * 100)}%</span>}
    </li>
  );
}

function DriveImport({ albumId, me, onDone }: { albumId: string; me: MeDto; onDone: () => void }) {
  const [url, setUrl] = useState("");
  const start = useMutation({
    mutationFn: () => api(`/albums/${albumId}/imports`, { method: "POST", json: { source: "GOOGLE_DRIVE", folderUrl: url } }),
    onSuccess: () => {
      setUrl("");
      onDone();
    },
  });

  if (!me.googleEnabled) return <p className="text-sm text-muted">Google sign-in isn't configured on this server (GOOGLE_CLIENT_ID).</p>;
  if (!me.googleDriveConnected) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted">Connect Google Drive once, then paste any folder link. Subfolders are included.</p>
        <Button
          variant="secondary"
          onClick={() => authClient.linkSocial({ provider: "google", scopes: [DRIVE_SCOPE], callbackURL: window.location.pathname })}
        >
          Connect Google Drive
        </Button>
      </div>
    );
  }
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        start.mutate();
      }}
    >
      <Input placeholder="https://drive.google.com/drive/folders/…" value={url} onChange={(e) => setUrl(e.target.value)} />
      <ErrorNote error={start.error} />
      <Button type="submit" loading={start.isPending} disabled={!url.trim()}>
        Import folder
      </Button>
    </form>
  );
}

function ZipImport({ albumId, onDone }: { albumId: string; onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [pct, setPct] = useState<number | null>(null);
  const run = useMutation({
    mutationFn: async (file: File) => {
      const target = await api<{ key: string; url: string; headers: Record<string, string> }>(`/albums/${albumId}/imports/zip-upload`, {
        method: "POST",
        json: { name: file.name, size: file.size },
      });
      setPct(0);
      await putWithProgress(target.url, file, target.headers, (loaded) => setPct(Math.round((loaded / file.size) * 100)));
      await api(`/albums/${albumId}/imports`, { method: "POST", json: { source: "ZIP", key: target.key, name: file.name } });
    },
    onSettled: () => setPct(null),
    onSuccess: onDone,
  });
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">Upload a .zip of photos (up to 5 GB). We unpack it on the server, folders included.</p>
      <input ref={input} type="file" accept=".zip,application/zip" hidden onChange={(e) => e.target.files?.[0] && run.mutate(e.target.files[0])} />
      <ErrorNote error={run.error} />
      <Button variant="secondary" loading={run.isPending} onClick={() => input.current?.click()}>
        {pct !== null ? `Uploading ${pct}%` : "Choose zip file"}
      </Button>
    </div>
  );
}

function LinksImport({ albumId, onDone }: { albumId: string; onDone: () => void }) {
  const [text, setText] = useState("");
  const urls = text.split(/\s+/).filter((u) => /^https?:\/\//.test(u));
  const run = useMutation({
    mutationFn: () => api(`/albums/${albumId}/imports`, { method: "POST", json: { source: "URLS", urls } }),
    onSuccess: () => {
      setText("");
      onDone();
    },
  });
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        run.mutate();
      }}
    >
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={4}
        placeholder={"One image URL per line\nhttps://example.com/photo-001.jpg"}
        className="focus-ring w-full rounded-xl border border-line bg-white p-3 font-mono text-[13px] placeholder:text-muted/70"
      />
      <ErrorNote error={run.error} />
      <Button type="submit" loading={run.isPending} disabled={!urls.length}>
        Import {urls.length || ""} link{urls.length === 1 ? "" : "s"}
      </Button>
    </form>
  );
}
