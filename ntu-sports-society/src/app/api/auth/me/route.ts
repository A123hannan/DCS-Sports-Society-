import { NextRequest, NextResponse } from "next/server";
import { getScorerIdentityAsync } from "@/lib/auth/scorer-authorization";

const SESSION_COOKIE = "ntu_session";

export async function GET(req: NextRequest) {
  const raw = req.cookies.get(SESSION_COOKIE)?.value;
  if (!raw) {
    return NextResponse.json({ authenticated: false, user: null });
  }

  try {
    const payload = JSON.parse(Buffer.from(raw, "base64").toString("utf-8"));
    const identity = ["admin", "scorer", "head"].includes(payload.role)
      ? await getScorerIdentityAsync(req)
      : null;
    if (["admin", "scorer", "head"].includes(payload.role)) {
      if (!identity || identity.role !== payload.role || identity.email !== payload.email?.toLowerCase().trim()) {
        return NextResponse.json({ authenticated: false, user: null });
      }
    }
    return NextResponse.json({
      authenticated: true,
      user: {
        email: payload.email,
        role: payload.role,
        name: payload.name || payload.email.split("@")[0],
        ...(payload.role === "head" ? { headId: payload.headId, sportId: identity?.sportId } : {}),
      },
    });
  } catch {
    return NextResponse.json({ authenticated: false, user: null });
  }
}
