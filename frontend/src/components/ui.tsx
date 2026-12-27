import type { ReactNode } from "react";
import { Link } from "react-router-dom";

export const Card = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <div className={`rounded-xl border border-gray-200 bg-white p-4 ${className}`}>{children}</div>
);

export const buttonClass =
  "inline-flex min-h-11 items-center justify-center rounded-lg bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-dark";

export const Skeleton = () => (
  <div className="mx-auto max-w-3xl space-y-4 px-4 py-6" role="status" aria-label="Loading">
    {["h-10", "h-40", "h-28"].map((h) => (
      <div key={h} className={`${h} animate-pulse rounded-xl bg-gray-200 motion-reduce:animate-none`} />
    ))}
  </div>
);

export const EmptyState = ({ title, hint, onRetry }: { title: string; hint: string; onRetry?: () => void }) => (
  <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-4 text-center">
    <h1 className="text-2xl font-bold">{title}</h1>
    <p className="text-sm text-gray-500">{hint}</p>
    {onRetry ? (
      <button onClick={onRetry} className={buttonClass}>Try again</button>
    ) : (
      <Link to="/" className={buttonClass}>Browse restaurants</Link>
    )}
  </div>
);
