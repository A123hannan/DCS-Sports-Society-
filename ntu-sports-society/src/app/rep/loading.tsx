import { PageLoadingSkeleton } from "@/components/ui/PageLoadingSkeleton";

export default function RepLoading() {
  return (
    <PageLoadingSkeleton
      title="Opening Class Rep Portal…"
      subtitle="Loading your class squad rosters"
      cards={3}
    />
  );
}
