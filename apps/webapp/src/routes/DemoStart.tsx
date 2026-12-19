import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import type { AlbumDto, MeDto } from "@spottie/shared";
import { ErrorNote, Mark } from "@/components/ui";
import { api } from "@/lib/api";
import { track } from "@spottie/ui";
import { authClient } from "@/lib/auth";

/**
 * "Try it free" from the landing site lands here: start an anonymous demo session and
 * create the sample album (photos already in it), then open it. Signed-in visitors go home.
 */
export function DemoStart() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // StrictMode runs effects twice in dev
    started.current = true;
    (async () => {
      try {
        const me = await api<MeDto>("/me").catch(() => null);
        if (me) return navigate("/", { replace: true });
        const res = await authClient.signIn.anonymous();
        if (res.error) throw new Error(res.error.message ?? t("landing.demoError"));
        const album = await api<AlbumDto>("/albums", { method: "POST", json: { name: t("landing.demoAlbumName"), sample: true } });
        track("demo_started");
        await qc.invalidateQueries({ queryKey: ["me"] });
        navigate(`/albums/${album.id}`, { replace: true });
      } catch (e) {
        setError(e);
      }
    })();
  }, [navigate, qc, t]);

  return (
    <div className="backdrop grid min-h-dvh place-items-center p-4">
      <div className="window peek w-full max-w-sm p-10 text-center">
        <Mark className="mx-auto size-20" />
        {error ? (
          <>
            <div className="mt-6">
              <ErrorNote error={error} />
            </div>
            <Link to="/sign-up" className="btn btn-md btn-primary mt-6">
              {t("common.createFreeAccount")}
            </Link>
          </>
        ) : (
          <p className="mt-6 font-[family-name:var(--font-display)] text-xl font-bold text-ink">{t("demo.preparing")}</p>
        )}
      </div>
    </div>
  );
}
