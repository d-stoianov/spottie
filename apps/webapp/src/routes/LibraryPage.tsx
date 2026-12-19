import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowDownUp, Camera, CalendarDays, Check, ChevronLeft, ImagePlus, RefreshCw, Star, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { PHOTO_SORTS, type AlbumDto, type PhotoDto, type PhotoSort } from "@spottie/shared";
import { JustifiedGrid } from "@/components/JustifiedGrid";
import { PhotoViewer, Popover, PopoverItem, Tile } from "@/components/photos";
import { Button, ErrorNote, Mark, PageSpinner } from "@/components/ui";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Uploader } from "@/components/Uploader";
import { fmt } from "@/i18n";
import { api } from "@/lib/api";
import { useAlbum, useMe, usePhotos, type PhotoFilter } from "@/lib/queries";

const PAGE = 120;

/** A group of photos under one heading: a capture hour, or an upload day. */
interface Section {
  key: string;
  title: string;
  items: { photo: PhotoDto; index: number }[];
}

function sections(photos: PhotoDto[], sort: PhotoSort, noTime: string): Section[] {
  const out: Section[] = [];
  photos.forEach((photo, index) => {
    let key: string;
    let title: string;
    if (sort === "uploaded") {
      key = photo.createdAt.slice(0, 10);
      title = fmt.longDate(photo.createdAt);
    } else if (photo.takenAt) {
      // Events last hours, not days: group by the hour the camera fired (camera wall clock, see fmt.captureTime).
      key = photo.takenAt.slice(0, 13);
      title = `${fmt.captureDay(photo.takenAt)} · ${fmt.captureHour(`${key}:00:00.000Z`)}`;
    } else {
      key = "none";
      title = noTime;
    }
    const last = out[out.length - 1];
    if (last?.key === key) last.items.push({ photo, index });
    else out.push({ key, title, items: [{ photo, index }] });
  });
  return out;
}

/** The album's photos on their own page: a full navy gallery with sorting, grouping and bulk actions. */
export function LibraryPage() {
  const { id = "" } = useParams();
  const { data: album, isLoading, error } = useAlbum(id);
  const { data: me } = useMe();
  const { t } = useTranslation();
  if (isLoading || !me) return <PageSpinner />;
  if (!album) return <ErrorNote error={error ?? t("album.notFound")} />;
  const s = album.stats;
  return <Library album={album} remaining={Math.max(0, me.limits.photosPerAlbum - (s.total - s.duplicates))} />;
}

function Library({ album, remaining }: { album: AlbumDto; remaining: number }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const s = album.stats;

  const [filter, setFilter] = useState<PhotoFilter>("all");
  // The date headings stick just below the header, whose height changes when its controls wrap.
  const headerRef = useRef<HTMLElement>(null);
  const [headerH, setHeaderH] = useState(65);
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHeaderH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [sort, setSort] = useState<PhotoSort>(() => {
    const saved = localStorage.getItem("spottie:photo-sort") as PhotoSort | null;
    return saved && PHOTO_SORTS.includes(saved) ? saved : "taken";
  });
  const [rowHeight, setRowHeight] = useState(() => Number(localStorage.getItem("spottie:row-height") ?? 200));
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState<number | null>(null);
  const [sortMenu, setSortMenu] = useState(false);
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);

  const version = [s.total, s.ready, s.processing, s.noFaces, s.failed, s.duplicates, s.flagged].join(".");
  const { data } = usePhotos(album.id, filter, sort, limit, s.processing > 0, version);
  const photos = data?.photos ?? [];
  const groups = useMemo(() => sections(photos, sort, t("library.noCaptureTime")), [photos, sort, t]);

  // Infinite scroll: load the next page when the sentinel comes into view.
  const sentinel = useRef<HTMLDivElement>(null);
  const hasMore = !!data && data.total > photos.length;
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasMore) return;
    const io = new IntersectionObserver(([e]) => e?.isIntersecting && setLimit((l) => l + PAGE), { rootMargin: "800px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, photos.length]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["photos", album.id] });
    qc.invalidateQueries({ queryKey: ["album", album.id] });
    qc.invalidateQueries({ queryKey: ["albums"] });
  };
  const retry = useMutation({ mutationFn: () => api(`/albums/${album.id}/photos/retry`, { method: "POST" }), onSuccess: refresh });
  const removeSelected = useMutation({
    mutationFn: () => api(`/albums/${album.id}/photos/delete`, { method: "POST", json: { photoIds: [...selected] } }),
    onSuccess: () => {
      setSelected(new Set());
      setConfirmDelete(false);
      refresh();
    },
  });
  const makeCover = useMutation({
    mutationFn: (photoId: string) => api(`/albums/${album.id}`, { method: "PATCH", json: { coverPhotoId: photoId } }),
    onSuccess: () => {
      setSelected(new Set());
      refresh();
    },
  });

  // Selection: click toggles, Shift+click selects the range from the last clicked photo (in the
  // order shown), a group header selects its whole time slot. Shift is read from the pointer event.
  const order = useMemo(() => groups.flatMap((g) => g.items.map((x) => x.photo.id)), [groups]);
  const anchor = useRef<string | null>(null);
  const shift = useRef(false);
  useEffect(() => {
    const note = (e: PointerEvent | KeyboardEvent) => (shift.current = e.shiftKey);
    window.addEventListener("pointerdown", note, true);
    window.addEventListener("keydown", note, true);
    return () => (window.removeEventListener("pointerdown", note, true), window.removeEventListener("keydown", note, true));
  }, []);
  const toggle = (pid: string) => {
    const from = anchor.current ? order.indexOf(anchor.current) : -1;
    const to = order.indexOf(pid);
    setSelected((cur) => {
      const next = new Set(cur);
      if (shift.current && from >= 0 && to >= 0) {
        const [a, b] = from < to ? [from, to] : [to, from];
        for (const id of order.slice(a, b + 1)) next.add(id);
      } else if (next.has(pid)) next.delete(pid);
      else next.add(pid);
      return next;
    });
    anchor.current = pid;
  };
  const setGroup = (ids: string[], on: boolean) =>
    setSelected((cur) => {
      const next = new Set(cur);
      for (const id of ids) on ? next.add(id) : next.delete(id);
      return next;
    });
  const clearSelection = () => {
    setSelected(new Set());
    anchor.current = null;
  };
  // Esc clears; Cmd/Ctrl+A selects everything loaded while selecting (not inside text fields).
  useEffect(() => {
    if (selected.size === 0 || open !== null || confirmDelete) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input, textarea, [contenteditable]")) return;
      if (e.key === "Escape") clearSelection();
      else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "a") {
        e.preventDefault();
        setSelected(new Set(order));
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selected.size, open, confirmDelete, order]);
  const pickSort = (v: PhotoSort) => {
    setSort(v);
    setSortMenu(false);
    setLimit(PAGE);
    localStorage.setItem("spottie:photo-sort", v);
  };
  const single = selected.size === 1 ? photos.find((p) => selected.has(p.id)) : undefined;
  const issues = s.noFaces + s.failed + s.duplicates + s.flagged;

  return (
    <div className="-mx-4 -my-6 min-h-[calc(100dvh-65px)] bg-night pb-28 text-night-text sm:-mx-8">
      {/* Solid, not glass: photos scrolling under a see-through header made its text unreadable. */}
      <header ref={headerRef} className="sticky top-[65px] z-20 border-b border-night-line bg-night px-4 py-3 sm:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <Link to={`/albums/${album.id}`} className="btn btn-md btn-night" aria-label={t("common.back")}>
            <ChevronLeft className="size-4" /> <span className="hidden max-w-40 truncate sm:inline">{album.name}</span>
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="text-[22px] leading-tight text-white">{t("library.title")}</h1>
            <p className="text-xs text-night-muted">{t("library.summary", { photos: fmt.n(s.total), faces: fmt.n(s.faces) })}</p>
          </div>

          <div className="flex items-center gap-1 rounded-xl bg-white/[0.06] p-0.5">
            {(
              [
                ["all", t("library.all"), s.total],
                ["issues", t("library.issues"), issues],
              ] as const
            ).map(([key, label, n]) => (
              <button
                key={key}
                onClick={() => {
                  setFilter(key);
                  setLimit(PAGE);
                }}
                aria-pressed={filter === key}
                className={`btn btn-sm ${filter === key ? "bg-white/15 text-white" : "text-night-muted hover:text-white"}`}
              >
                {label} <span className="tabular-nums opacity-60">{fmt.n(n)}</span>
              </button>
            ))}
          </div>

          <div className="relative">
            <button onClick={() => setSortMenu((v) => !v)} className="btn btn-sm btn-night" aria-expanded={sortMenu} aria-label={t("library.sort.label")}>
              <ArrowDownUp className="size-3.5" /> {t(`library.sort.${sort}.label`)}
            </button>
            {sortMenu && (
              <Popover onClose={() => setSortMenu(false)} className="right-0 top-10 w-64">
                {PHOTO_SORTS.map((key) => (
                  <PopoverItem
                    key={key}
                    icon={key === sort ? Check : key === "uploaded" ? CalendarDays : Camera}
                    label={t(`library.sort.${key}.label`)}
                    sub={t(`library.sort.${key}.hint`)}
                    onClick={() => pickSort(key)}
                  />
                ))}
              </Popover>
            )}
          </div>

          <label className="hidden items-center gap-2 text-night-muted lg:flex" title={t("library.size")}>
            <span className="size-2.5 rounded-[3px] border border-current" />
            <input
              type="range"
              min={120}
              max={340}
              step={10}
              value={rowHeight}
              onChange={(e) => {
                setRowHeight(Number(e.target.value));
                localStorage.setItem("spottie:row-height", e.target.value);
              }}
              aria-label={t("library.size")}
              className="w-24 accent-[var(--color-primary)]"
            />
            <span className="size-4 rounded-[4px] border border-current" />
          </label>

          {s.failed > 0 && (
            <Button size="sm" variant="night" loading={retry.isPending} onClick={() => retry.mutate()} title={t("library.retryTitle")}>
              <RefreshCw className="size-3.5" /> {t("library.retry", { count: s.failed })}
            </Button>
          )}
          <Button size="sm" variant={adding ? "night" : "primary"} onClick={() => setAdding((v) => !v)} aria-expanded={adding}>
            {adding ? <X className="size-3.5" /> : <ImagePlus className="size-3.5" />} {t("library.addPhotos")}
          </Button>
        </div>
      </header>

      {adding && (
        <div className="fade-up mx-auto max-w-xl px-4 pt-6 text-ink">
          <Uploader albumId={album.id} remaining={remaining} />
        </div>
      )}

      {/* select-none + no image drag: Shift+click and fast clicking must not paint the browser's blue selection. */}
      <div className="select-none px-3 pt-5 sm:px-8 [&_img]:[-webkit-user-drag:none]">
        {data && photos.length === 0 ? (
          <div className="peek mx-auto max-w-sm py-24 text-center">
            <Mark dark className="mx-auto size-20" />
            <p className="mt-5 font-[family-name:var(--font-display)] text-xl font-bold text-white">
              {filter === "all" ? t("library.emptyTitle") : t("library.noIssues")}
            </p>
            {filter === "all" && <p className="mt-1 text-sm text-night-muted">{t("library.empty")}</p>}
          </div>
        ) : (
          groups.map((g) => (
            <section key={g.key} className="mb-8">
              <h2 style={{ top: 65 + headerH - 2 /* tucked under the header: no sub-pixel gap for photos to show through */ }} className="group/h sticky z-10 -mx-1 mb-3 flex items-center gap-2 bg-night px-1 py-2 font-[family-name:var(--font-display)] text-[17px] font-bold text-white">
                <GroupCheck ids={g.items.map((x) => x.photo.id)} selected={selected} selecting={selected.size > 0} onSet={setGroup} label={g.title} />
                {sort !== "uploaded" && g.key !== "none" ? <Camera className="size-4 text-primary" /> : <CalendarDays className="size-4 text-primary" />}
                {g.title}
                <span className="font-sans text-xs font-medium text-night-muted">{fmt.n(g.items.length)}</span>
              </h2>
              <JustifiedGrid
                items={g.items.map((x) => ({ ...x.photo, index: x.index }))}
                rowHeight={rowHeight}
                render={(p) => (
                  <Tile
                    photo={p}
                    byTaken={sort !== "uploaded"}
                    selected={selected.has(p.id)}
                    selecting={selected.size > 0}
                    isCover={album.coverSource === "photo" && album.coverPhotoId === p.id}
                    onOpen={() => (shift.current ? toggle(p.id) : setOpen(p.index))}
                    onToggle={() => toggle(p.id)}
                  />
                )}
              />
            </section>
          ))
        )}
        <div ref={sentinel} />
        {hasMore && <p className="py-6 text-center text-sm text-night-muted">{t("library.loadingMore")}</p>}
      </div>

      {selected.size > 0 && (
        <div className="glass-dark modal-in fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-2xl p-2 pl-4 text-white">
          <span className="mr-2 text-sm font-semibold tabular-nums">{t("library.selected", { count: selected.size })}</span>
          {single && (
            <Button size="sm" variant="night" disabled={single.status !== "READY"} loading={makeCover.isPending} onClick={() => makeCover.mutate(single.id)}>
              <Star className="size-3.5" /> {t("library.useAsCover")}
            </Button>
          )}
          {selected.size < order.length && (
            <Button size="sm" variant="night" onClick={() => setSelected(new Set(order))}>
              <Check className="size-3.5" /> {t("library.selectAll")}
            </Button>
          )}
          <Button size="sm" variant="night" className="text-[#ff9a90]" onClick={() => setConfirmDelete(true)}>
            <Trash2 className="size-3.5" /> {t("library.deleteConfirm", { count: selected.size })}
          </Button>
          <Button size="sm" variant="night" onClick={clearSelection} aria-label={t("library.clearSelection")} title={t("library.clearHint")}>
            <X className="size-3.5" />
          </Button>
        </div>
      )}

      {confirmDelete && (
        <ConfirmDialog
          title={t("library.deleteTitle", { count: selected.size })}
          body={t("library.deleteBody", { count: selected.size })}
          confirmLabel={t("library.deleteConfirm", { count: selected.size })}
          loading={removeSelected.isPending}
          error={removeSelected.error}
          onConfirm={() => removeSelected.mutate()}
          onCancel={() => setConfirmDelete(false)}
        />
      )}

      {open !== null && photos[open] && <PhotoViewer photos={photos} index={open} onIndex={setOpen} album={album} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** The circle on a time-group header: select or deselect every photo in that group. */
function GroupCheck({
  ids,
  selected,
  selecting,
  onSet,
  label,
}: {
  ids: string[];
  selected: Set<string>;
  selecting: boolean;
  onSet: (ids: string[], on: boolean) => void;
  label: string;
}) {
  const { t } = useTranslation();
  const all = ids.length > 0 && ids.every((id) => selected.has(id));
  return (
    <button
      type="button"
      onClick={() => onSet(ids, !all)}
      aria-pressed={all}
      aria-label={all ? t("library.deselectGroup", { group: label }) : t("library.selectGroup", { group: label })}
      title={all ? t("library.deselectGroup", { group: label }) : t("library.selectGroup", { group: label })}
      className={`focus-ring grid size-5 shrink-0 place-items-center rounded-full border-2 transition-all ${
        all
          ? "border-primary bg-primary text-white"
          : `border-white/70 text-transparent hover:border-white ${selecting ? "opacity-100" : "opacity-0 group-hover/h:opacity-100 focus-visible:opacity-100"}`
      }`}
    >
      <Check className="size-3" strokeWidth={3} />
    </button>
  );
}

