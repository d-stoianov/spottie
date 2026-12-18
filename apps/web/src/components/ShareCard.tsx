import { Check, Copy, Download, ExternalLink } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { Card, CardHeader } from "./ui";

export function ShareCard({ slug, name, isPublic }: { slug: string; name: string; isPublic: boolean }) {
  const url = `${window.location.origin}/a/${slug}`;
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    QRCode.toDataURL(url, { margin: 1, width: 480, color: { dark: "#1f1d2b", light: "#ffffff" } }).then(setQr);
  }, [url]);

  return (
    <Card className="p-6">
      <CardHeader title="Guest link" />
      <div className="flex gap-4">
      {qr && <img src={qr} alt="QR code for the guest link" className="size-24 shrink-0 rounded-xl border border-line p-1" />}
      <div className="min-w-0 flex-1">
        <p className="mb-1 truncate text-sm font-medium text-link">{url.replace(/^https?:\/\//, "")}</p>
        <p className="mb-3 text-[13px] text-muted">{isPublic ? "Guests open it, take a selfie, and get their photos." : "Link is turned off in settings."}</p>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(url);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-3 text-[13px] font-medium hover:bg-canvas"
          >
            {copied ? <Check className="size-3.5 text-ok" /> : <Copy className="size-3.5" />} {copied ? "Copied" : "Copy link"}
          </button>
          <a href={url} target="_blank" rel="noreferrer" className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-3 text-[13px] font-medium hover:bg-canvas">
            <ExternalLink className="size-3.5" /> Open
          </a>
          {qr && (
            <a href={qr} download={`${name} QR.png`} className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-3 text-[13px] font-medium hover:bg-canvas">
              <Download className="size-3.5" /> QR
            </a>
          )}
        </div>
      </div>
      </div>
    </Card>
  );
}
