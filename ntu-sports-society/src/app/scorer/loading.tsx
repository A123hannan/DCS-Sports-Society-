import { PageLoadingSkeleton } from "@/components/ui/PageLoadingSkeleton";

export default function ScorerLoading() {
  return (
    <PageLoadingSkeleton
      title="Opening Live Scorer Console…"
      subtitle="Loading assigned matches and live scoring controls"
      cards={3}
    />
  );
}
