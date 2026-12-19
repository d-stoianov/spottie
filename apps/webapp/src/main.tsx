import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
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
