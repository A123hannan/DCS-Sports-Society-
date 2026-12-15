import { PageLoadingSkeleton } from "@/components/ui/PageLoadingSkeleton";

export default function SquadsLoading() {
  return (
    <PageLoadingSkeleton
      title="Loading Squad Rosters…"
      subtitle="Fetching registered teams and players"
      cards={3}
    />
  );
}
