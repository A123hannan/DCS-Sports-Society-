import React from "react";
import Link from "next/link";
import { PhotoLightbox } from "@/components/ui/PhotoLightbox";

interface LeadershipProfileProps {
  name: string;
  title: string;
  detail?: string;
  image?: string;
  email?: string;
  phone?: string;
  backHref: string;
}

export function LeadershipProfile({
  name,
  title,
  detail,
  image,
  email,
  phone,
  backHref,
}: LeadershipProfileProps) {
  const initials = name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 sm:py-16">
      <Link
        href={backHref}
        className="inline-flex min-h-11 items-center rounded-xl text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      >
        ← Back to About
      </Link>
      <article className="mt-6 grid overflow-hidden rounded-3xl border border-line bg-surface shadow-sm md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="relative min-h-[360px] bg-primary-soft sm:min-h-[480px]">
          {image ? (
            <PhotoLightbox
              src={image}
              alt={name}
              sizes="(max-width: 768px) 100vw, 45vw"
              imageClassName="object-contain"
              className="absolute inset-0 h-full w-full"
            />
          ) : (
            <div className="flex h-full min-h-[360px] items-center justify-center font-display text-6xl font-bold text-primary sm:min-h-[480px]">
              {initials || "NT"}
            </div>
          )}
        </div>
        <div className="flex flex-col justify-center p-6 sm:p-10">
          <span className="text-sm font-semibold uppercase tracking-wide text-primary">Leadership profile</span>
          <h1 className="mt-3 break-words font-display text-3xl font-extrabold text-ink sm:text-4xl">{name}</h1>
          <p className="mt-3 text-lg font-semibold text-primary">{title}</p>
          {detail && <p className="mt-2 text-base text-muted">{detail}</p>}

          {(email || phone) && (
            <section aria-labelledby="member-contact-heading" className="mt-8 border-t border-line pt-6">
              <h2 id="member-contact-heading" className="font-display text-lg font-bold text-ink">Contact details</h2>
              <dl className="mt-4 space-y-4 text-sm">
                {email && (
                  <div>
                    <dt className="font-semibold text-muted">Email</dt>
                    <dd className="mt-1 break-all">
                      <a className="text-primary underline" href={`mailto:${email}`}>{email}</a>
                    </dd>
                  </div>
                )}
                {phone && (
                  <div>
                    <dt className="font-semibold text-muted">Phone</dt>
                    <dd className="mt-1">
                      <a className="text-primary underline" href={`tel:${phone}`}>{phone}</a>
                    </dd>
                  </div>
                )}
              </dl>
            </section>
          )}
        </div>
      </article>
    </div>
  );
}
