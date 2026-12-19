import { useTranslation } from "react-i18next";
import { Check, Copy, Download, ExternalLink, ImageUp, Printer, Share2 } from "lucide-react";
import QRCode from "qrcode";
import { siInstagram, siTelegram, siWhatsapp, type SimpleIcon } from "simple-icons";
import { useEffect, useRef, useState, type ReactNode } from "react";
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

  // Instagram has no share link: make a story image with the QR, copy the link (for a link sticker), then
  // hand the image to the phone's share sheet, or download it on a computer. The image starts rendering on
  // hover/touch so the share sheet still opens within the click's user gesture.
  const story = useRef<Promise<Blob> | null>(null);
  const [igNote, setIgNote] = useState<string | null>(null);
  const warmStory = () =>
    (story.current ??= renderPoster({
      name: album.name,
      url,
      bannerUrl: album.bannerUrl,
      tagline: t("share.posterTagline"),
      steps: t("share.posterSteps"),
      format: "story",
    }).catch((e) => {
      story.current = null;
      throw e;
    }));
  useEffect(() => {
    story.current = null;
  }, [album.name, album.bannerUrl, url]);
  const shareInstagram = async () => {
    navigator.clipboard.writeText(url).catch(() => {});
    const file = new File([await warmStory()], `${album.name} - spottie story.png`, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        setIgNote(t("share.instagramShared"));
      } catch {
        return; // closed the share sheet
      }
    } else {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(file);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      setIgNote(t("share.instagramSaved"));
    }
    setTimeout(() => setIgNote(null), 9000);
  };
  const message = `${t("share.message", { name: album.name })} ${url}`;
  const canNativeShare = typeof navigator.share === "function";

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
        {/* Send the link where guests already are (as marketed on the landing page). */}
        <div className="mt-5 border-t border-line pt-4">
          <p className="mb-2.5 text-[13px] font-medium text-muted">{t("share.sendTo")}</p>
          <div className="grid grid-cols-3 gap-2">
            <ShareButton icon={siWhatsapp} href={`https://wa.me/?text=${encodeURIComponent(message)}`} />
            <ShareButton
              icon={siTelegram}
              href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(t("share.message", { name: album.name }))}`}
            />
            <ShareButton icon={siInstagram} onClick={shareInstagram} onWarm={warmStory} />
          </div>
          {igNote && <p className="fade-up mt-2.5 rounded-lg bg-canvas px-3 py-2 text-[13px] text-muted">{igNote}</p>}
          {canNativeShare && (
            <button
              onClick={() => navigator.share({ title: album.name, text: t("share.message", { name: album.name }), url }).catch(() => {})}
              className="btn btn-sm btn-ghost mt-2 w-full"
            >
              <Share2 className="size-3.5" /> {t("share.more")}
            </button>
          )}
        </div>
        <Button className="mt-4 w-full" loading={posterBusy} onClick={downloadPoster}>
          <Printer className="size-4" /> {t("share.poster")}
        </Button>
      </div>
    </Card>
  );
}

/** A brand-colored share target: a link (WhatsApp, Telegram) or an action (Instagram). */
function ShareButton({ icon, href, onClick, onWarm }: { icon: SimpleIcon; href?: string; onClick?: () => Promise<void>; onWarm?: () => unknown }) {
  const [busy, setBusy] = useState(false);
  const content: ReactNode = (
    <>
      <svg viewBox="0 0 24 24" className="size-5 shrink-0" aria-hidden>
        <path d={icon.path} fill={`#${icon.hex}`} />
      </svg>
      <span className="truncate">{icon.title}</span>
    </>
  );
  // Icon over name: three across fit the narrow share card without cutting the names off.
  const cls = "btn btn-secondary min-w-0 flex-col justify-center gap-1 rounded-xl px-1 py-2.5 text-[12px]";
  if (href)
    return (
      <a href={href} target="_blank" rel="noreferrer" className={cls}>
        {content}
      </a>
    );
  const warm = () => void Promise.resolve(onWarm?.()).catch(() => {});
  return (
    <button
      className={cls}
      disabled={busy}
      onPointerEnter={warm}
      onPointerDown={warm}
      onFocus={warm}
      onClick={async () => {
        setBusy(true);
        try {
          await onClick?.();
        } catch (e) {
          console.warn("[share]", e);
        } finally {
          setBusy(false);
        }
      }}
    >
      {content}
    </button>
  );
}
