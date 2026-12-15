import { notFound } from "next/navigation";
import { LeadershipProfile } from "@/components/layout/LeadershipProfile";
import { getCommitteeAsync } from "@/lib/portal-data";

export const revalidate = 300;

export default async function CommitteeMemberPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const member = (await getCommitteeAsync()).find((entry) => entry.id === id);
  if (!member) notFound();

  return (
    <LeadershipProfile
      name={member.name}
      title={member.role}
      detail={member.department || "Department of Computer Science"}
      image={member.image || member.photo}
      email={member.email}
      phone={member.phone}
      backHref="/about#committee"
    />
  );
}
