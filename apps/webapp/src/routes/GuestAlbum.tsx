import { useTranslation } from "react-i18next";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router";
import type { PublicAlbumDto } from "@spottie/shared";
import { LanguageSwitcher } from "@spottie/ui";
import { SelfieCapture } from "@/components/SelfieCapture";
import { Chip, ErrorNote, Logo, Mark, PageSpinner, shortDate } from "@/components/ui";
import { api } from "@/lib/api";
import { URL_REFRESH_MS } from "@/lib/queries";
import { NotFound } from "./NotFound";

export function GuestAlbum() {
  const { t } = useTranslation();
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const { data: album, isLoading } = useQuery({ queryKey: ["public-album", slug], queryFn: () => api<PublicAlbumDto>(`/public/albums/${slug}`), staleTime: 5 * 60_000, refetchInterval: URL_REFRESH_MS });

  const match = useMutation({
    mutationFn: async (selfie: Blob) => {
      const form = new FormData();
      form.set("selfie", selfie, "selfie.jpg");
      return api<{ id: string; total: number }>(`/public/albums/${slug}/match`, { method: "POST", body: form });
    },
    onSuccess: (m) => navigate(`/a/${slug}/m/${m.id}`),
  });

  if (isLoading) return <div className="backdrop min-h-dvh"><PageSpinner /></div>;
  if (!album) return <NotFound />;

  return (
    <div className="backdrop flex min-h-dvh items-start justify-center p-4 sm:items-center sm:p-8">
      {/* Phone: one column. Laptop and up: the event's cover on the left, the selfie on the right. */}
      <div className="window modal-in w-full max-w-md overflow-hidden lg:grid lg:max-w-5xl lg:grid-cols-[1.1fr_1fr]">
        <div className="relative h-44 bg-night lg:h-auto lg:min-h-[600px]">
          {album.coverUrl ? (
            <img src={album.coverUrl} alt="" className="size-full object-cover" />
          ) : (
            <div className="peek grid size-full place-items-center">
              <Mark dark className="size-24" />
            </div>
          )}
          {album.coverUrl && <div className="absolute inset-0 bg-gradient-to-t from-night/70 to-transparent" />}
          <div className="absolute right-3 top-3">
            <LanguageSwitcher dark />
          </div>
          <div className="absolute bottom-3 left-4 flex -space-x-2 lg:hidden">
            {album.previews.slice(0, 4).map((src, i) => (
              <img key={i} src={src} alt="" className="size-9 rounded-full object-cover ring-2 ring-white" />
            ))}
          </div>
          <div className="absolute inset-x-0 bottom-0 hidden bg-gradient-to-t from-night/90 via-night/50 to-transparent p-8 pt-24 text-white lg:block">
            <div className="flex -space-x-2">
              {album.previews.slice(0, 5).map((src, i) => (
                <img key={i} src={src} alt="" className="size-10 rounded-full object-cover ring-2 ring-white" />
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {album.eventDate && <Chip tone="muted">{shortDate(album.eventDate)}</Chip>}
              <Chip>{t("guest.photos", { count: album.photoCount })}</Chip>
            </div>
            <h1 className="mt-3 text-4xl leading-[1.05]">{album.name}</h1>
            <p className="mt-2 max-w-md text-[15px] text-white/80">{album.description ?? t("guest.defaultIntro")}</p>
          </div>
        </div>
        <div className="flex flex-col">
        <div className="flex-1 p-6 lg:flex lg:flex-col lg:justify-center lg:p-10">
          <div className="flex flex-wrap items-center gap-2 lg:hidden">
            {album.eventDate && <Chip tone="muted">{shortDate(album.eventDate)}</Chip>}
            <Chip>{t("guest.photos", { count: album.photoCount })}</Chip>
          </div>
          <h1 className="mt-3 text-[28px] leading-[1.05] text-ink lg:hidden">{album.name}</h1>
          <p className="mt-1 mb-6 text-[15px] text-muted lg:hidden">{album.description ?? t("guest.defaultIntro")}</p>
          <p className="mb-5 hidden font-[family-name:var(--font-display)] text-xl font-bold text-ink lg:block">{t("guest.findYourself")}</p>
          <SelfieCapture busy={match.isPending} onCapture={(blob) => match.mutate(blob)} />
          {match.isPending && <p className="mt-3 text-center text-sm text-muted">{t("guest.looking", { count: album.photoCount })}</p>}
          <div className="mt-3">
            <ErrorNote error={match.error} />
          </div>
          {album.guestBrowse && album.photoCount > 0 && (
            <p className="mt-4 text-center text-sm text-muted">
              {t("guest.orBrowse")}{" "}
              <Link to={`/a/${slug}/all`} className="font-medium text-primary hover:underline">
                {t("guest.browseAll", { count: album.photoCount })}
              </Link>
            </p>
          )}
        </div>
        <div className="flex justify-center border-t border-line py-4">
          <Logo className="scale-90 opacity-70" />
        </div>
        </div>
      </div>
    </div>
  );
}
