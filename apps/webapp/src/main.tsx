import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import "./index.css";
import "./i18n";
import { initAnalytics } from "@spottie/ui";

import { AppLayout, PublicLayout } from "./components/Layout";
import { AlbumPage } from "./routes/AlbumPage";
import { LibraryPage } from "./routes/LibraryPage";
import { AlbumsPage } from "./routes/AlbumsPage";
import { SettingsPage } from "./routes/SettingsPage";
import { AuthPage } from "./routes/AuthPage";
import { Dashboard } from "./routes/Dashboard";
import { GuestAlbum } from "./routes/GuestAlbum";
import { GuestMatch } from "./routes/GuestMatch";
import { DemoStart } from "./routes/DemoStart";
import { NotFound } from "./routes/NotFound";

initAnalytics("webapp");

/**
 * Page data is kept between pages: going back to a page shows it at once from memory, and it is only fetched
 * again once it is older than `staleTime` (or when the tab comes back into focus). Refetches are cheap: the
 * API answers 304 when nothing changed (ETags). Albums that are processing still poll (lib/queries.ts).
 *
 * So that cached pages never show stale data after a change, any successful change marks the owner's data as
 * stale: what is on screen refetches now, everything else on its next visit.
 */
const OWNER_DATA = new Set(["me", "albums", "album", "photos", "imports"]);
const queryClient: QueryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000, gcTime: 15 * 60_000, refetchOnWindowFocus: true } },
  mutationCache: new MutationCache({
    onSuccess: () => queryClient.invalidateQueries({ predicate: (q) => OWNER_DATA.has(q.queryKey[0] as string) }),
  }),
});

// app.spottie.co: the app lives at the root. The marketing site is apps/landing (spottie.co).
const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    children: [
      { path: "/sign-in", element: <AuthPage mode="sign-in" /> },
      { path: "/sign-up", element: <AuthPage mode="sign-up" /> },
      { path: "/demo", element: <DemoStart /> },
      { path: "/a/:slug", element: <GuestAlbum /> },
      { path: "/a/:slug/m/:matchId", element: <GuestMatch /> },
      { path: "/a/:slug/all", element: <GuestMatch /> },
    ],
  },
  {
    path: "/",
    element: <AppLayout />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: "albums", element: <AlbumsPage /> },
      { path: "albums/:id", element: <AlbumPage /> },
      { path: "albums/:id/photos", element: <LibraryPage /> },
      { path: "settings", element: <SettingsPage /> },
    ],
  },
  { path: "*", element: <NotFound /> },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
