import { NextRequest, NextResponse } from "next/server";
import { createFastSupabaseClient, isSupabaseTemporarilyUnavailable } from "@/lib/supabase-store";
import * as umpiresStore from "@/lib/umpires-store";
import * as classRepsStore from "@/lib/class-reps-store";
import * as headsStore from "@/lib/heads-store";
import { createAdminSessionProof } from "@/lib/admin-session";
import { createScorerSessionProof } from "@/lib/auth/scorer-authorization";

const SESSION_COOKIE = "ntu_session";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

function makeSession(email: string, role: string, name?: string, extra: Record<string, string> = {}, iat = Date.now()) {
  const adminProof = role === "admin" ? createAdminSessionProof(email, iat) : undefined;
  const scorerProof = role === "scorer" ? createScorerSessionProof(email, iat) : undefined;
  return Buffer.from(
    JSON.stringify({
      email,
      role,
      name: name ?? "",
      ...extra,
      ...(adminProof ? { adminProof } : {}),
      ...(scorerProof ? { scorerProof } : {}),
      iat,
    })
  ).toString("base64");
}

function setCookieResponse(data: object, cookieValue: string) {
  const res = NextResponse.json(data);
  res.cookies.set(SESSION_COOKIE, cookieValue, {
    httpOnly: false,
    sameSite: "lax",
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  });
  return res;
}

export async function POST(req: NextRequest) {
  const { email, password } = await req.json();

  if (!email || !password) {
    return NextResponse.json({ error: "Email and password required." }, { status: 400 });
  }

  const normalizedEmail = email.toLowerCase().trim();
  const adminEmail = (process.env.ADMIN_EMAIL ?? "").toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD ?? "";

  // ── 1. Hardcoded admin check ──
  if (normalizedEmail === adminEmail && password === adminPassword) {
    const iat = Date.now();
    const cookie = makeSession(normalizedEmail, "admin", "Administrator", {}, iat);
    return setCookieResponse({ ok: true, role: "admin" }, cookie);
  }

  try {
    const head = Object.prototype.hasOwnProperty.call(headsStore, "findHeadByCredentialsAsync")
      ? await headsStore.findHeadByCredentialsAsync(normalizedEmail, password)
      : headsStore.findHeadByCredentials(normalizedEmail, password);
    if (head) {
      const iat = Date.now();
      const cookie = makeSession(head.email, "head", head.name, {
        headId: head.id,
        sportId: head.sportId,
        headProof: headsStore.createHeadSessionProof(head, iat),
      }, iat);
      return setCookieResponse({ ok: true, role: "head" }, cookie);
    }
  } catch (err) {
    console.error("Sports head credential check failed:", err);
    return NextResponse.json({ error: "Could not verify account credentials." }, { status: 500 });
  }

  // ── 2. Check umpires store (ensures generated umpire credentials always work immediately) ──
  try {
    const localUmpire = Object.prototype.hasOwnProperty.call(umpiresStore, "findUmpireByCredentialsAsync")
      ? await umpiresStore.findUmpireByCredentialsAsync(normalizedEmail, password)
      : umpiresStore.findUmpireByCredentials(normalizedEmail, password);
    if (localUmpire) {
      const cookie = makeSession(localUmpire.email, "scorer", localUmpire.name);
      return setCookieResponse({ ok: true, role: "scorer" }, cookie);
    }
  } catch (err) {
    console.error("Local umpire check error:", err);
  }

  // ── 3. Check class reps store ──
  try {
    const localRep = Object.prototype.hasOwnProperty.call(classRepsStore, "findClassRepByCredentialsAsync")
      ? await classRepsStore.findClassRepByCredentialsAsync(normalizedEmail, password)
      : classRepsStore.findClassRepByCredentials(normalizedEmail, password);
    if (localRep) {
      const cookie = makeSession(localRep.email, "class_rep", localRep.name);
      return setCookieResponse({ ok: true, role: "class_rep" }, cookie);
    }
  } catch (err) {
    console.error("Local class rep check error:", err);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey || isSupabaseTemporarilyUnavailable()) {
    return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
  }

  const supabase = createFastSupabaseClient(supabaseUrl, supabaseKey);

  // ── 2. Check custom app_users table ──
  try {
    const { data: user, error } = await supabase
      .from("app_users")
      .select("id, email, role, name, password_plain")
      .eq("email", normalizedEmail)
      .maybeSingle();

    if (!error && user) {
      if (user.password_plain !== password) {
        return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
      }
      const cookie = makeSession(user.email, user.role, user.name);
      return setCookieResponse({ ok: true, role: user.role }, cookie);
    }
  } catch {
    if (isSupabaseTemporarilyUnavailable()) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }
    // table doesn't exist yet — fall through to Supabase Auth
  }

  // ── 3. Check umpires table ──
  if (!isSupabaseTemporarilyUnavailable()) {
    try {
      const { data: umpire } = await supabase
        .from("umpires")
        .select("*")
        .eq("email", normalizedEmail)
        .eq("password_plain", password)
        .maybeSingle();

      if (umpire) {
        const cookie = makeSession(normalizedEmail, "scorer", umpire.name);
        return setCookieResponse({ ok: true, role: "scorer" }, cookie);
      }
    } catch {
      // umpires table may not exist — fall through
    }
  }

  // ── 4. Fallback: Supabase Auth ──
  if (!isSupabaseTemporarilyUnavailable()) {
    try {
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

      if (!authError && authData.user) {
        const role = (authData.user.user_metadata?.role as string) || "visitor";
        const name = (authData.user.user_metadata?.name as string) || "";
        const cookie = makeSession(normalizedEmail, role, name);
        return setCookieResponse({ ok: true, role }, cookie);
      }
    } catch {
      // ignore unreachable Supabase Auth
    }
  }

  return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
}
