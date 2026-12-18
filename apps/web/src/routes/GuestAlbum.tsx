import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router";
import type { PublicAlbumDto } from "@spotme/shared";
import { SelfieCapture } from "@/components/SelfieCapture";
import { Chip, ErrorNote, Logo, PageSpinner, shortDate } from "@/components/ui";
import { api } from "@/lib/api";
import { NotFound } from "./NotFound";

export function GuestAlbum() {
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const { data: album, isLoading } = useQuery({ queryKey: ["public-album", slug], queryFn: () => api<PublicAlbumDto>(`/public/albums/${slug}`) });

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
      <div className="window fade-up w-full max-w-md overflow-hidden">
        <div className="relative h-40 bg-night">
          {album.coverUrl && <img src={album.coverUrl} alt="" className="size-full object-cover" />}
          <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
          <div className="absolute bottom-3 left-4 flex -space-x-2">
            {album.previews.slice(0, 4).map((src, i) => (
              <img key={i} src={src} alt="" className="size-9 rounded-full object-cover ring-2 ring-white" />
            ))}
          </div>
        </div>
        <div className="p-6">
          <div className="flex flex-wrap items-center gap-2">
            {album.eventDate && <Chip tone="muted">{shortDate(album.eventDate)}</Chip>}
            <Chip>{album.photoCount.toLocaleString()} photos</Chip>
          </div>
          <h1 className="mt-3 text-2xl font-semibold">{album.name}</h1>
          <p className="mt-1 mb-6 text-[15px] text-muted">{album.description ?? "Take a selfie to find every photo you're in."}</p>
          <SelfieCapture busy={match.isPending} onCapture={(blob) => match.mutate(blob)} />
          {match.isPending && <p className="mt-3 text-center text-sm text-muted">Looking through {album.photoCount.toLocaleString()} photos…</p>}
          <div className="mt-3">
            <ErrorNote error={match.error} />
          </div>
        </div>
        <div className="flex justify-center border-t border-line py-4">
          <Logo className="scale-90 opacity-70" />
        </div>
      </div>
    </div>
  );
}
