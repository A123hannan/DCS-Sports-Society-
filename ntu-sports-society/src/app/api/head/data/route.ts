import { NextRequest, NextResponse } from "next/server";
import { getClasses, getSports } from "@/lib/data";
import * as classPoolStore from "@/lib/class-pool-store";
import * as headsStore from "@/lib/heads-store";
import * as squadStore from "@/lib/squad-store";
import * as umpiresStore from "@/lib/umpires-store";

export async function GET(req: NextRequest) {
  const rawSession = req.cookies.get("ntu_session")?.value;
  if (!rawSession) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  try {
    const session = JSON.parse(Buffer.from(rawSession, "base64").toString("utf-8")) as {
      role?: string;
      email?: string;
      headId?: string;
      headProof?: string;
      iat?: number;
    };
    if (session.role !== "head" || !session.email || !session.headId || !session.headProof || !session.iat) {
      return NextResponse.json({ error: "Sports head access required." }, { status: 403 });
    }
    const head = Object.prototype.hasOwnProperty.call(headsStore, "findHeadByEmailAsync")
      ? await headsStore.findHeadByEmailAsync(session.email)
      : headsStore.findHeadByEmail(session.email);
    const sessionAge = Date.now() - session.iat;
    if (
      !head ||
      head.id !== session.headId ||
      sessionAge < 0 ||
      sessionAge > 7 * 24 * 60 * 60 * 1000 ||
      !headsStore.verifyHeadSessionProof(head, session.iat, session.headProof)
    ) {
      return NextResponse.json({ error: "Sports head account is no longer active." }, { status: 403 });
    }

    const sports = getSports();
    const sport = sports.find((item) => item.id === head.sportId);
    if (!sport) {
      return NextResponse.json({ error: "This sports head is assigned to an unsupported sport." }, { status: 409 });
    }
    const poolClasses = Object.prototype.hasOwnProperty.call(classPoolStore, "getClassPoolAsync")
      ? await classPoolStore.getClassPoolAsync()
      : getClasses();
    const classNames = new Map<string, string>(
      getClasses().map((item) => [item.id, item.name])
    );
    for (const item of poolClasses) {
      classNames.set(item.id, item.name);
    }
    const allSquads = Object.prototype.hasOwnProperty.call(squadStore, "getAllSquadsAsync")
      ? await squadStore.getAllSquadsAsync()
      : squadStore.getAllSquads();
    const squads = allSquads
      .filter((squad) => squad.sportId === head.sportId)
      .map((squad) => ({
        ...squad,
        className: classNames.get(squad.teamId.replace(/-[mf]$/, "")) ?? squad.teamId,
        gender: squad.teamId.endsWith("-f") ? "female" : "male",
      }));
    const sportName = sport.name.toLowerCase();
    const allUmpires = Object.prototype.hasOwnProperty.call(umpiresStore, "getAllUmpiresAsync")
      ? await umpiresStore.getAllUmpiresAsync()
      : umpiresStore.getAllUmpires();
    const umpires = allUmpires
      .filter((umpire) => {
        const specialty = (umpire.specialtySport ?? "").trim().toLowerCase();
        return specialty === "all sports" || specialty === head.sportId || specialty === sportName;
      })
      .map(({ id, name, role, phone, specialtySport, email }) => ({
        id,
        name,
        role,
        phone: phone ?? "",
        specialtySport: specialtySport ?? "",
        email,
      }));

    return NextResponse.json({
      head: {
        id: head.id,
        name: head.name,
        sportId: head.sportId,
        sportName: sport.name,
        designation: head.designation,
        image: head.image,
      },
      squads,
      umpires,
    });
  } catch (error) {
    console.error("Could not load sports head portal data:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not load sports head data." },
      { status: 500 },
    );
  }
}
