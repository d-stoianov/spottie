import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import type { AlbumDto } from "@spotme/shared";
import { AlbumTile } from "@/components/AlbumTile";
import { Button, Card, ErrorNote, Input, PageSpinner } from "@/components/ui";
import { api } from "@/lib/api";
import { useAlbums, useMe } from "@/lib/queries";

export function AlbumsPage() {
  const { data: albums, isLoading } = useAlbums();
  const { data: me } = useMe();
  const [params, setParams] = useSearchParams();
  const q = (params.get("q") ?? "").toLowerCase();
  const creating = params.get("new") === "1";
  const setCreating = (on: boolean) => {
    const next = new URLSearchParams(params);
    if (on) next.set("new", "1");
    else next.delete("new");
    setParams(next, { replace: true });
  };

  if (isLoading || !me || !albums) return <PageSpinner />;
  const atLimit = albums.length >= me.limits.albums;
  const shown = albums.filter((a) => !q || a.name.toLowerCase().includes(q));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Albums</h1>
          <p className="mt-1 text-[15px] text-muted">
            {albums.length} of {me.limits.albums >= 1000 ? "unlimited" : me.limits.albums} on your plan
            {q && ` · matching “${q}”`}
          </p>
        </div>
        {!creating && (
          <Button onClick={() => setCreating(true)} disabled={atLimit} title={atLimit ? "Album limit reached for your plan" : undefined}>
            <Plus className="size-4" /> New Album
          </Button>
        )}
      </div>
      {creating && (atLimit ? <LimitNote isDemo={me.isAnonymous} limit={me.limits.albums} /> : <CreateAlbum onCancel={() => setCreating(false)} />)}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {shown.map((a, i) => (
          <AlbumTile key={a.id} album={a} index={i} />
        ))}
      </div>
      {shown.length === 0 && !creating && <p className="py-10 text-center text-muted">No albums found.</p>}
    </div>
  );
}

function LimitNote({ isDemo, limit }: { isDemo: boolean; limit: number }) {
  return (
    <Card className="p-5 text-[15px] text-muted">
      {isDemo ? "The demo includes one album. Create a free account for up to 3." : `Your plan includes ${limit} albums. Upgrade to Pro for unlimited albums.`}
    </Card>
  );
}

function CreateAlbum({ onCancel }: { onCancel: () => void }) {
  const [name, setName] = useState("");
  const [eventDate, setEventDate] = useState("");
  const qc = useQueryClient();
  const navigate = useNavigate();
  const create = useMutation({
    mutationFn: () => api<AlbumDto>("/albums", { method: "POST", json: { name, eventDate: eventDate || undefined } }),
    onSuccess: (album) => {
      qc.invalidateQueries({ queryKey: ["albums"] });
      navigate(`/app/albums/${album.id}`);
    },
  });
  return (
    <Card className="fade-up p-6">
      <h2 className="mb-4 text-[17px] font-semibold">New album</h2>
      <form
        className="grid gap-4 sm:grid-cols-[1fr_220px_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate();
        }}
      >
        <Input label="Name" placeholder="Emma & Liam's Wedding" value={name} onChange={(e) => setName(e.target.value)} autoFocus required />
        <Input label="Event date" type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
        <div className="flex gap-2">
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" loading={create.isPending}>
            Create album
          </Button>
        </div>
      </form>
      <div className="mt-3">
        <ErrorNote error={create.error} />
      </div>
    </Card>
  );
}
