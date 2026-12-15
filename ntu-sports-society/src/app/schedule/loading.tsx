import { PageLoadingSkeleton } from "@/components/ui/PageLoadingSkeleton";

export default function ScheduleLoading() {
  return (
    <PageLoadingSkeleton
      title="Loading Tournament Schedule…"
      subtitle="Fetching fixtures and day timings"
      cards={3}
    />
  );
}
