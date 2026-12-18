import { Link } from "react-router";
import { Logo } from "@/components/ui";

export function NotFound() {
  return (
    <div className="backdrop grid min-h-dvh place-items-center p-4">
      <div className="window w-full max-w-md p-10 text-center">
        <Logo />
        <h1 className="mt-8 text-2xl font-semibold">Nothing here</h1>
        <p className="mt-2 text-muted">This link may have expired, or the album's guest link was turned off.</p>
        <Link to="/" className="focus-ring mt-6 inline-flex h-10 items-center rounded-xl bg-primary px-4 text-sm font-medium text-white hover:bg-primary-hover">
          Go home
        </Link>
      </div>
    </div>
  );
}
