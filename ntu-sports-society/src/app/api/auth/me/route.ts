import { NextRequest, NextResponse } from "next/server";

const SESSION_COOKIE = "ntu_session";

export async function GET(req: NextRequest) {
  const raw = req.cookies.get(SESSION_COOKIE)?.value;
  if (!raw) {
    return NextResponse.json({ authenticated: false, user: null });
  }

  try {
    const payload = JSON.parse(Buffer.from(raw, "base64").toString("utf-8"));
    return NextResponse.json({
      authenticated: true,
      user: {
        email: payload.email,
        role: payload.role,
        name: payload.name || payload.email.split("@")[0],
        ...(payload.role === "head" ? { headId: payload.headId, sportId: payload.sportId } : {}),
      },
    });
  } catch {
    return NextResponse.json({ authenticated: false, user: null });
  }
}
