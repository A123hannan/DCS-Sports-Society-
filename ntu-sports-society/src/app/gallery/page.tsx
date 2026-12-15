import type { Metadata } from "next";
import Link from "next/link";
import { PhotoLightbox } from "@/components/ui/PhotoLightbox";
import { VideoLightbox } from "@/components/ui/VideoLightbox";
import { getGalleryAsync } from "@/lib/portal-data";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Tournament Gallery | NTU Sports Society",
  description:
    "Photos and videos from previous NTU DCS Sports Society tournaments.",
};

export default async function GalleryPage() {
  const gallery = await getGalleryAsync();

  return (
    <div className="mx-auto w-full max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link
            href="/"
            className="text-sm font-semibold text-primary hover:text-blue-800"
          >
            ← Home
          </Link>
          <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Tournament Gallery
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
            Photos and videos from previous DCS Sports Society tournaments.
          </p>
        </div>
        <span className="text-sm font-semibold text-muted">
          {gallery.length} {gallery.length === 1 ? "moment" : "moments"}
        </span>
      </header>

      {gallery.length > 0 ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {gallery.map((moment) => (
            <article
              key={moment.id}
              className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm transition-shadow hover:shadow-md"
            >
              {moment.videoUrl ? (
                <VideoLightbox
                  src={moment.videoUrl}
                  alt={moment.label}
                  className="relative aspect-[4/3] w-full bg-surface-alt"
                  videoClassName="object-cover"
                />
              ) : moment.photoUrl ? (
                <PhotoLightbox
                  src={moment.photoUrl}
                  alt={moment.label}
                  className="relative block aspect-[4/3] w-full bg-surface-alt"
                  imageClassName="object-cover"
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                />
              ) : (
                <div
                  className="flex aspect-[4/3] items-center justify-center p-6 text-center font-display text-lg font-bold text-ink"
                  style={{ backgroundColor: moment.color }}
                >
                  {moment.label}
                </div>
              )}
              <div className="p-4">
                <h2 className="font-display text-base font-bold text-ink">
                  {moment.label}
                </h2>
                <p className="mt-1 text-xs capitalize text-muted">
                  {moment.sport}
                </p>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-line bg-surface p-10 text-center">
          <p className="font-display text-lg font-bold text-ink">
            Gallery moments are coming soon
          </p>
          <p className="mt-2 text-sm text-muted">
            Tournament moments will be added to the gallery as they become available.
          </p>
        </div>
      )}
    </div>
  );
}
