import { useTranslation } from "react-i18next";
import { Check, Copy, Download, ExternalLink, ImageUp, Printer } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import type { AlbumDto } from "@spottie/shared";
import { Button, Card, CardHeader, Mark } from "./ui";
import { renderPoster } from "@/lib/poster";

export function ShareCard({ album, onChangeBanner }: { album: AlbumDto; onChangeBanner: () => void }) {
  const { t } = useTranslation();
  const url = `${window.location.origin}/a/${album.slug}`;
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState(false);
  const [posterBusy, setPosterBusy] = useState(false);

  useEffect(() => {
    QRCode.toDataURL(url, { margin: 1, width: 480, color: { dark: "#0f1f3d", light: "#ffffff" } }).then(setQr);
  }, [url]);

  const downloadPoster = async () => {
    setPosterBusy(true);
    try {
      const blob = await renderPoster({
        name: album.name,
        url,
        bannerUrl: album.bannerUrl,
        tagline: t("share.posterTagline"),
        steps: t("share.posterSteps"),
      });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${album.name} - spottie poster.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } finally {
      setPosterBusy(false);
    }
  };

  return (
    <Card className="overflow-hidden">
      {/* The banner guests see first; it also tops the printable QR poster. */}
      <div className="peek group relative aspect-[16/7] bg-night">
        {album.bannerUrl ? (
          <img src={album.bannerUrl} alt="" className="size-full object-cover" />
        ) : (
          <div className="grid size-full place-items-center">
            <Mark dark className="size-16" />
          </div>
        )}
        <button
          onClick={onChangeBanner}
          className="btn btn-sm btn-white absolute bottom-3 right-3 opacity-90 transition-opacity group-hover:opacity-100"
        >
          <ImageUp className="size-3.5" /> {t("share.changeBanner")}
        </button>
      </div>
      <div className="p-6">
        <CardHeader title={t("share.title")} />
        <div className="flex gap-4">
          {qr && <img src={qr} alt={t("share.qrAlt")} className="size-24 shrink-0 rounded-xl border border-line p-1" />}
          <div className="min-w-0 flex-1">
            <p className="mb-1 truncate text-sm font-medium text-link">{url.replace(/^https?:\/\//, "")}</p>
            <p className="mb-3 text-[13px] text-muted">{album.isPublic ? t("share.hint") : t("share.off")}</p>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={async () => {
                  await navigator.clipboard.writeText(url);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="btn btn-sm btn-secondary"
              >
                {copied ? <Check className="size-3.5 text-ok" /> : <Copy className="size-3.5" />} {copied ? t("share.copied") : t("share.copy")}
              </button>
              <a href={url} target="_blank" rel="noreferrer" className="btn btn-sm btn-secondary">
                <ExternalLink className="size-3.5" /> {t("share.open")}
              </a>
              {qr && (
                <a href={qr} download={`${album.name} QR.png`} className="btn btn-sm btn-secondary">
                  <Download className="size-3.5" /> {t("share.qr")}
                </a>
              )}
            </div>
          </div>
        </div>
        <Button className="mt-4 w-full" loading={posterBusy} onClick={downloadPoster}>
          <Printer className="size-4" /> {t("share.poster")}
        </Button>
      </div>
    </Card>
  );
}
