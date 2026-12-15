import { PageLoadingSkeleton } from "@/components/ui/PageLoadingSkeleton";

export default function DashboardLoading() {
  return (
    <PageLoadingSkeleton
      title="Opening Team Dashboard…"
      subtitle="Loading class fixtures and squad shortcuts"
      cards={3}
    />
  );
}
