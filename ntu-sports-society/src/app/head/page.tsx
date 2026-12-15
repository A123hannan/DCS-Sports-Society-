"use client";

import Link from "next/link";
import { PhotoLightbox } from "@/components/ui/PhotoLightbox";
import { Spinner } from "@/components/ui/Spinner";
import { useEffect, useMemo, useState } from "react";

interface HeadPortalData {
  head: {
    id: string;
    name: string;
    sportId: string;
    sportName: string;
    designation: string;
    image: string;
  };
  squads: Array<{
    teamId: string;
    className: string;
    gender: "male" | "female";
    captain: string;
    captainPhone?: string;
    viceCaptain?: string;
    viceCaptainPhone?: string;
    manager?: string;
    players: Array<{ name: string; rollNo: string; position?: string }>;
  }>;
  umpires: Array<{
    id: string;
    name: string;
    role: string;
    phone: string;
    specialtySport: string;
    email: string;
  }>;
}

export default function SportsHeadPage() {
  const [data, setData] = useState<HeadPortalData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const [selectedClass, setSelectedClass] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/head/data", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not load sports head information.");
        if (!cancelled) setData(result as HeadPortalData);
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(reason instanceof Error ? reason.message : "Could not load sports head information.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const signOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      window.location.assign("/");
    }
  };

  const classOptions = useMemo(() => {
    if (!data?.squads) return [];
    return [...new Set(data.squads.map((s) => s.className))].sort((a, b) =>
      a.localeCompare(b)
    );
  }, [data]);

  const filteredSquads = useMemo(() => {
    if (!data?.squads) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.squads.filter((squad) => {
      if (selectedClass !== "all" && squad.className !== selectedClass) return false;
      if (!q) return true;
      return (
        squad.className.toLowerCase().includes(q) ||
        squad.captain.toLowerCase().includes(q) ||
        (squad.viceCaptain ?? "").toLowerCase().includes(q)
      );
    });
  }, [data, selectedClass, searchQuery]);

  if (loading) {
    return (
      <main className="mx-auto flex w-full max-w-7xl flex-col items-center justify-center gap-3 px-4 py-20 text-center text-muted" role="status">
        <Spinner size="lg" className="text-primary" />
        <p className="text-sm font-semibold">Loading sports head portal…</p>
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="mx-auto w-full max-w-7xl px-4 py-16">
        <h1 className="font-display text-3xl font-bold text-ink">Sports head portal</h1>
        <p role="alert" className="mt-4 rounded-xl border border-line bg-surface p-5 text-sm text-muted">
          {error || "Sports head information is unavailable."}
        </p>
        <Link className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-primary px-5 font-bold text-white" href="/auth/login">
          Return to sign in
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-7xl min-w-0 space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <header className="flex min-w-0 flex-col gap-5 rounded-2xl border border-line bg-surface p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
        <div className="flex min-w-0 items-center gap-4">
          <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-primary-soft">
            {data.head.image && (
              <PhotoLightbox
                src={data.head.image}
                alt={data.head.name}
                className="absolute inset-0 h-full w-full"
                imageClassName="object-contain"
                sizes="80px"
              />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-primary">{data.head.designation}</p>
            <h1 className="mt-1 break-words font-display text-2xl font-extrabold text-ink sm:text-3xl">
              Welcome, {data.head.name}
            </h1>
            <p className="mt-1 text-sm text-muted">{data.head.sportName} sports head portal</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/scorer" className="inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-sm font-bold text-white">
            Official Console
          </Link>
          <Link href="/about#committee" className="inline-flex min-h-11 items-center rounded-xl border border-line px-4 text-sm font-bold text-ink">
            Public committee
          </Link>
          <button
            type="button"
            onClick={signOut}
            disabled={signingOut}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-bold text-ink cursor-pointer disabled:opacity-60 disabled:cursor-wait"
          >
            {signingOut && <Spinner size="xs" />}
            <span>{signingOut ? "Signing out…" : "Sign out"}</span>
          </button>
        </div>
      </header>

      <section aria-labelledby="squads-heading" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="squads-heading" className="font-display text-2xl font-bold text-ink">Registered {data.head.sportName} squads</h2>
            <p className="mt-1 text-sm text-muted">Captain and vice-captain contact information for this sport only.</p>
          </div>
          {data.squads.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by class"
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="min-h-10 rounded-xl border border-line bg-surface px-3 py-2 text-sm font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                <option value="all">All Classes ({data.squads.length})</option>
                {classOptions.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
              <input
                type="search"
                aria-label="Search class or captain"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search class or captain..."
                className="min-h-10 w-full sm:w-56 rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
          )}
        </div>
        {filteredSquads.length ? (
          <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredSquads.map((squad) => (
              <article key={squad.teamId} className="min-w-0 rounded-2xl border border-line bg-surface p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="font-display text-lg font-bold text-ink">{squad.className}</h3>
                  <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-bold text-primary">
                    {squad.gender === "male" ? "Men" : "Women"}
                  </span>
                </div>
                <dl className="mt-4 space-y-3 text-sm">
                  <div>
                    <dt className="font-semibold text-muted">Captain</dt>
                    <dd className="mt-0.5 break-words font-bold text-ink">{squad.captain || "Not provided"}</dd>
                    {squad.captainPhone && (
                      <dd><a className="text-primary underline" href={`tel:${squad.captainPhone}`}>{squad.captainPhone}</a></dd>
                    )}
                  </div>
                  <div>
                    <dt className="font-semibold text-muted">Vice-captain</dt>
                    <dd className="mt-0.5 break-words font-bold text-ink">{squad.viceCaptain || "Not provided"}</dd>
                    {squad.viceCaptainPhone && (
                      <dd><a className="text-primary underline" href={`tel:${squad.viceCaptainPhone}`}>{squad.viceCaptainPhone}</a></dd>
                    )}
                  </div>
                  <div className="border-t border-line pt-3 text-muted">
                    {squad.players.length} registered {squad.players.length === 1 ? "player" : "players"}
                  </div>
                </dl>
              </article>
            ))}
          </div>
        ) : data.squads.length > 0 ? (
          <p className="rounded-xl border border-line bg-surface p-5 text-sm text-muted">
            No {data.head.sportName} squads match the selected class filter.
          </p>
        ) : (
          <p className="rounded-xl border border-line bg-surface p-5 text-sm text-muted">
            No {data.head.sportName} squads have been submitted yet.
          </p>
        )}
      </section>

      <section aria-labelledby="umpires-heading" className="space-y-4">
        <div>
          <h2 id="umpires-heading" className="font-display text-2xl font-bold text-ink">{data.head.sportName} umpires</h2>
          <p className="mt-1 text-sm text-muted">Officials assigned to {data.head.sportName} and all-sports officials.</p>
        </div>
        {data.umpires.length ? (
          <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.umpires.map((umpire) => (
              <article key={umpire.id} className="min-w-0 rounded-2xl border border-line bg-surface p-5">
                <h3 className="break-words font-display text-lg font-bold text-ink">{umpire.name}</h3>
                <p className="mt-1 text-sm text-muted">{umpire.role}</p>
                <p className="mt-3 break-all text-sm">
                  <a className="text-primary underline" href={`mailto:${umpire.email}`}>{umpire.email}</a>
                </p>
                {umpire.phone && <p className="mt-1 text-sm"><a className="text-primary underline" href={`tel:${umpire.phone}`}>{umpire.phone}</a></p>}
              </article>
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-line bg-surface p-5 text-sm text-muted">
            No umpires are registered for {data.head.sportName} yet.
          </p>
        )}
      </section>
    </main>
  );
}
