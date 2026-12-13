"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { PhotoLightbox } from "@/components/ui/PhotoLightbox";
import { getHeadCategory, isCoHead, sortHeadsByCategory } from "@/lib/head-ordering";
import type { CommitteeMember, PublicHead } from "@/lib/types";

interface AboutLeadershipProps {
  committee: CommitteeMember[];
  heads: PublicHead[];
  sportsById: Record<string, string>;
}

interface LeadershipCardProps {
  href: string;
  name: string;
  title: string;
  detail: string;
  image?: string;
}

function LeadershipCard({
  href,
  name,
  title,
  detail,
  image,
}: LeadershipCardProps) {
  const initials = name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <article className="relative flex h-full flex-col items-center rounded-3xl border border-line bg-surface p-6 text-center shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
      <Link
        href={href}
        aria-label={`View ${name}'s profile`}
        className="absolute inset-0 z-0 rounded-3xl focus-visible:outline focus-visible:outline-4 focus-visible:outline-primary"
      >
        <span className="sr-only">View profile</span>
      </Link>
      {image ? (
        <PhotoLightbox
          src={image}
          alt={name}
          sizes="192px"
          imageClassName="object-cover"
          className="relative z-10 mb-5 h-48 w-48 overflow-hidden rounded-2xl bg-primary-soft shadow-sm"
        />
      ) : (
        <div className="relative z-10 mb-5 flex h-48 w-48 items-center justify-center overflow-hidden rounded-2xl bg-primary-soft shadow-sm">
          <span className="flex h-full items-center justify-center font-display text-3xl font-bold text-primary">
            {initials || "NT"}
          </span>
        </div>
      )}
      <div className="pointer-events-none relative z-10">
        <h3 className="break-words font-display text-lg font-bold text-ink">
          {name}
        </h3>
        <p className="mt-1 text-sm font-semibold text-primary">{title}</p>
        <p className="mt-2 text-sm text-muted">{detail}</p>
        <p className="mt-4 text-xs font-semibold text-primary">
          View profile and contact details
        </p>
      </div>
    </article>
  );
}

export function AboutLeadership({
  committee,
  heads,
  sportsById,
}: AboutLeadershipProps) {
  const [selectedSport, setSelectedSport] = useState("all");
  const [selectedRole, setSelectedRole] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const sportOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ id: string; label: string }> = [];
    for (const head of heads) {
      if (seen.has(head.sportId)) continue;
      seen.add(head.sportId);
      list.push({
        id: head.sportId,
        label: sportsById[head.sportId] ?? head.sportId,
      });
    }
    return list;
  }, [heads, sportsById]);

  const filteredHeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return heads.filter((head) => {
      if (selectedSport !== "all" && head.sportId !== selectedSport) return false;
      const category = getHeadCategory(head);
      const coHead = isCoHead(head);
      if (selectedRole === "men" && (category !== "boys" || coHead)) return false;
      if (selectedRole === "women" && (category !== "girls" || coHead)) return false;
      if (selectedRole === "coheads" && !coHead) return false;
      if (!q) return true;
      const sportLabel = (sportsById[head.sportId] ?? head.sportId).toLowerCase();
      return (
        head.name.toLowerCase().includes(q) ||
        head.designation.toLowerCase().includes(q) ||
        sportLabel.includes(q)
      );
    });
  }, [heads, selectedSport, selectedRole, searchQuery, sportsById]);

  const groupedHeads = useMemo(() => ({
    boys: sortHeadsByCategory(filteredHeads.filter((head) => getHeadCategory(head) === "boys")),
    girls: sortHeadsByCategory(filteredHeads.filter((head) => getHeadCategory(head) === "girls")),
    other: sortHeadsByCategory(filteredHeads.filter((head) => getHeadCategory(head) === "other")),
  }), [filteredHeads]);

  return (
    <>
      <section
        id="committee"
        className="border-y border-line/60 bg-primary-soft/50 py-12 sm:py-16"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <header className="mb-8">
            <h2 className="font-display text-2xl font-bold text-ink sm:text-3xl">
              Executive Committee
            </h2>
            <p className="mt-2 text-sm text-muted">
              Student leadership coordinating the sports gala.
            </p>
          </header>
          {committee.length ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {committee.map((member) => (
                <LeadershipCard
                  key={member.id}
                  href={`/about/committee/${encodeURIComponent(member.id)}`}
                  name={member.name}
                  title={member.role}
                  detail={member.department || "Department of Computer Science"}
                  image={member.image || member.photo}
                />
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">
              Committee members will be listed here when added by the
              administrator.
            </p>
          )}
        </div>
      </section>

      <section id="heads" className="pb-12 pt-6 sm:pb-16 sm:pt-8">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold text-ink sm:text-3xl">
                Sports Heads
              </h2>
              <p className="mt-2 text-sm text-muted">
                Meet the leaders coordinating each sport.
              </p>
            </div>
            {heads.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter heads by role"
                  value={selectedRole}
                  onChange={(e) => setSelectedRole(e.target.value)}
                  className="min-h-10 rounded-xl border border-line bg-surface px-3 py-2 text-sm font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-primary/30"
                >
                  <option value="all">All Roles</option>
                  <option value="men">Men&apos;s Heads</option>
                  <option value="women">Women&apos;s Heads</option>
                  <option value="coheads">Co-Heads</option>
                </select>
                <select
                  aria-label="Filter heads by sport"
                  value={selectedSport}
                  onChange={(e) => setSelectedSport(e.target.value)}
                  className="min-h-10 rounded-xl border border-line bg-surface px-3 py-2 text-sm font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-primary/30"
                >
                  <option value="all">All Sports Heads ({heads.length})</option>
                  {sportOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <input
                  type="search"
                  aria-label="Search heads by name, role, or sport"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by name, role, or sport..."
                  className="min-h-10 w-full sm:w-56 rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
            )}
          </header>
          {filteredHeads.length ? (
            <div className="space-y-10">
              {groupedHeads.boys.length > 0 && (
                <section aria-labelledby="boys-heads-heading">
                  <h3 id="boys-heads-heading" className="mb-5 font-display text-xl font-bold text-ink">
                    Boys Heads &amp; Co-Heads
                  </h3>
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {groupedHeads.boys.map((head) => (
                      <LeadershipCard
                        key={head.id}
                        href={`/about/heads/${encodeURIComponent(head.id)}`}
                        name={head.name}
                        title={head.designation}
                        detail={sportsById[head.sportId] ?? head.sportId}
                        image={head.image}
                      />
                    ))}
                  </div>
                </section>
              )}
              {groupedHeads.girls.length > 0 && (
                <section aria-labelledby="girls-heads-heading">
                  <h3 id="girls-heads-heading" className="mb-5 font-display text-xl font-bold text-ink">
                    Girls Heads &amp; Co-Heads
                  </h3>
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {groupedHeads.girls.map((head) => (
                      <LeadershipCard
                        key={head.id}
                        href={`/about/heads/${encodeURIComponent(head.id)}`}
                        name={head.name}
                        title={head.designation}
                        detail={sportsById[head.sportId] ?? head.sportId}
                        image={head.image}
                      />
                    ))}
                  </div>
                </section>
              )}
              {groupedHeads.other.length > 0 && (
                <section aria-labelledby="other-heads-heading">
                  <h3 id="other-heads-heading" className="mb-5 font-display text-xl font-bold text-ink">
                    Other Sports Heads
                  </h3>
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {groupedHeads.other.map((head) => (
                      <LeadershipCard
                        key={head.id}
                        href={`/about/heads/${encodeURIComponent(head.id)}`}
                        name={head.name}
                        title={head.designation}
                        detail={sportsById[head.sportId] ?? head.sportId}
                        image={head.image}
                      />
                    ))}
                  </div>
                </section>
              )}
            </div>
          ) : heads.length > 0 ? (
            <div className="rounded-2xl border border-line bg-surface p-6 text-sm text-muted flex flex-wrap items-center justify-between gap-3">
              <span>No sports heads match your current role, sport, or search filters.</span>
              <button
                type="button"
                onClick={() => {
                  setSelectedSport("all");
                  setSelectedRole("all");
                  setSearchQuery("");
                }}
                className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <p className="text-sm text-muted">
              Sports heads will be listed here when added by the administrator.
            </p>
          )}
        </div>
      </section>
    </>
  );
}
