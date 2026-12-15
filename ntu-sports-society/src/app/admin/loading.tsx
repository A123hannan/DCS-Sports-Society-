import { PageLoadingSkeleton } from "@/components/ui/PageLoadingSkeleton";

export default function AdminLoading() {
  return (
    <PageLoadingSkeleton
      title="Opening Admin Control Panel…"
      subtitle="Loading tournaments, schedule, squads, and officials"
      cards={6}
    />
  );
}
