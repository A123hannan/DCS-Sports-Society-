import { PageLoadingSkeleton } from "@/components/ui/PageLoadingSkeleton";

export default function HeadLoading() {
  return (
    <PageLoadingSkeleton
      title="Opening Sports Head Portal…"
      subtitle="Loading sport squads and umpires"
      cards={3}
    />
  );
}
