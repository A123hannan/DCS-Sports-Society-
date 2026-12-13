import { notFound } from "next/navigation";
import { LeadershipProfile } from "@/components/layout/LeadershipProfile";
import { getSports } from "@/lib/data";
import { getPublicHeads } from "@/lib/heads-store";

export const dynamic = "force-dynamic";

export default async function SportsHeadProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const head = getPublicHeads().find((entry) => entry.id === id);
  if (!head) notFound();

  const extraLabels: Record<string, string> = {
    egaming: "E-Gaming",
    ludo: "Ludo",
    management: "Management",
    graphics: "Graphics",
  };
  const sportName =
    getSports().find((sport) => sport.id === head.sportId)?.name ??
    extraLabels[head.sportId] ??
    head.sportId;

  return (
    <LeadershipProfile
      name={head.name}
      title={head.designation}
      detail={sportName}
      image={head.image}
      email={head.contactEmail}
      phone={head.phone}
      backHref="/about#heads"
    />
  );
}
