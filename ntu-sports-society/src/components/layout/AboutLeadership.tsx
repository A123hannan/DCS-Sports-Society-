"use client";

import React from "react";
import Link from "next/link";
import { PhotoLightbox } from "@/components/ui/PhotoLightbox";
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
          <header className="mb-8">
            <h2 className="font-display text-2xl font-bold text-ink sm:text-3xl">
              Sports Heads
            </h2>
            <p className="mt-2 text-sm text-muted">
              Meet the leaders coordinating each sport.
            </p>
          </header>
          {heads.length ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {heads.map((head) => (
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
