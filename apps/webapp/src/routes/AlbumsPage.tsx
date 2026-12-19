import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { PLAN_LIMITS, type AlbumDto } from "@spottie/shared";
import { AlbumTile } from "@/components/AlbumTile";
import { StorageMeter } from "@/components/StorageMeter";
import { Button, Card, ErrorNote, Input, PageSpinner } from "@/components/ui";
import { api } from "@/lib/api";
import { useAlbums, useMe } from "@/lib/queries";

export function AlbumsPage() {
  const { t } = useTranslation();
  const { data: albums, isLoading } = useAlbums();
  const { data: me } = useMe();
  const [params, setParams] = useSearchParams();
  const creating = params.get("new") === "1";
  const setCreating = (on: boolean) => {
    const next = new URLSearchParams(params);
    if (on) next.set("new", "1");
    else next.delete("new");
    setParams(next, { replace: true });
  };

  if (isLoading || !me || !albums) return <PageSpinner />;
  const atLimit = albums.length >= me.limits.albums;


  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{t("albums.title")}</h1>
          <p className="mt-1 text-[15px] text-muted">
            {t("albums.quota", { used: albums.length, limit: me.limits.albums >= 1000 ? t("albums.unlimited") : me.limits.albums })}
          </p>
        </div>
        <div className="w-full rounded-2xl bg-white p-4 shadow-[0_0_0_1px_var(--color-line)] sm:w-80">
          <StorageMeter me={me} compact />
        </div>
      </div>
      {creating && (atLimit ? <LimitNote isDemo={me.isAnonymous} pro={me.tier === "PRO"} limit={me.limits.albums} /> : <CreateAlbum onCancel={() => setCreating(false)} />)}
      <div className="stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {albums.map((a, i) => (
          <AlbumTile key={a.id} album={a} index={i} />
        ))}
      </div>
      {albums.length === 0 && !creating && <p className="py-10 text-center text-muted">{t("albums.noneFound")}</p>}
    </div>
  );
}

function LimitNote({ isDemo, pro, limit }: { isDemo: boolean; pro: boolean; limit: number }) {
  const { t } = useTranslation();
  return (
    <Card className="p-5 text-[15px] text-muted">
      {isDemo ? t("albums.demoLimit") : pro ? t("albums.proLimit", { count: limit }) : t("albums.planLimit", { count: limit, pro: PLAN_LIMITS.PRO.albums })}
    </Card>
  );
}

function CreateAlbum({ onCancel }: { onCancel: () => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [eventDate, setEventDate] = useState("");
  const qc = useQueryClient();
  const navigate = useNavigate();
  const create = useMutation({
    mutationFn: () => api<AlbumDto>("/albums", { method: "POST", json: { name, eventDate: eventDate || undefined } }),
    onSuccess: (album) => {
      qc.invalidateQueries({ queryKey: ["albums"] });
      navigate(`/albums/${album.id}`);
    },
  });
  return (
    <Card className="fade-up p-6">
      <h2 className="mb-4 text-[17px] font-semibold">{t("albums.newAlbum")}</h2>
      <form
        className="grid gap-4 sm:grid-cols-[1fr_220px_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate();
        }}
      >
        <Input label={t("albums.name")} placeholder={t("albums.namePlaceholder")} value={name} onChange={(e) => setName(e.target.value)} autoFocus required />
        <Input label={t("albums.eventDate")} type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
        <div className="flex gap-2">
          <Button type="button" variant="ghost" onClick={onCancel}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" loading={create.isPending}>
            {t("albums.create")}
          </Button>
        </div>
      </form>
      <div className="mt-3">
        <ErrorNote error={create.error} />
      </div>
    </Card>
  );
}
