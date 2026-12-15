import { PageLoadingSkeleton } from "@/components/ui/PageLoadingSkeleton";

export default function ResultsLoading() {
  return (
    <PageLoadingSkeleton
      title="Loading Results & Brackets…"
      subtitle="Fetching standings and knockout progression"
      cards={3}
    />
  );
}
