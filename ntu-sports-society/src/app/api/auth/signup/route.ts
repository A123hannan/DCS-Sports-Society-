import { NextResponse } from "next/server";
import { createFastSupabaseClient, isSupabaseTemporarilyUnavailable } from "@/lib/supabase-store";

const SESSION_COOKIE = "ntu_session";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

function makeSession(email: string, role: string, name: string) {
  return Buffer.from(
    JSON.stringify({ email, role, name, iat: Date.now() })
  ).toString("base64");
}

export async function POST(req: Request) {
  const { email, password, name } = await req.json();

  if (!email || !password) {
    return NextResponse.json({ error: "Missing required fields." }, { status: 400 });
  }
  if (password.length < 6) {
    return NextResponse.json({ error: "Password must be at least 6 characters." }, { status: 400 });
  }

  // All self-registered users are assigned the 'visitor' role.
  // Scorers, class/team representatives, and heads are assigned exclusively by the admin.
  const role = "visitor";

  const adminEmail = process.env.ADMIN_EMAIL ?? "";
  // adminPassword is reserved for future server-side verification
  void process.env.ADMIN_PASSWORD;

  // Block creation of admin account via signup form
  if (email.toLowerCase().trim() === adminEmail.toLowerCase()) {
    return NextResponse.json({ error: "This email is reserved." }, { status: 400 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey || isSupabaseTemporarilyUnavailable()) {
    return NextResponse.json(
      { error: "Sign-up service is temporarily unavailable. Please try again later." },
      { status: 503 }
    );
  }

  const supabase = createFastSupabaseClient(supabaseUrl, supabaseKey);

  try {
    // ── Check if user already exists in our custom users table ──
    const { data: existing } = await supabase
      .from("app_users")
      .select("id")
      .eq("email", email.toLowerCase().trim())
      .maybeSingle();

    if (existing) {
      return NextResponse.json({ error: "An account with this email already exists." }, { status: 400 });
    }

    // ── Insert new user (password stored as plain text for demo — in production use bcrypt) ──
    const { data: newUser, error: insertError } = await supabase
      .from("app_users")
      .insert({
        email: email.toLowerCase().trim(),
        password_plain: password,
        role,
        name: name || email.split("@")[0],
      })
      .select("id, email, role, name")
      .single();

    if (insertError) {
      console.error("Signup insert error:", insertError);
      // If table doesn't exist yet, fall back to Supabase Auth signup
      return await supabaseAuthFallback(supabase, email, password, role, name);
    }

    // Issue our session cookie
    const payload = makeSession(newUser.email, newUser.role, newUser.name);
    const res = NextResponse.json({ ok: true, role: newUser.role });
    res.cookies.set(SESSION_COOKIE, payload, {
      httpOnly: false,
      sameSite: "lax",
      path: "/",
      maxAge: COOKIE_MAX_AGE,
    });
    return res;
  } catch {
    return NextResponse.json(
      { error: "Sign-up service is temporarily unavailable. Please try again later." },
      { status: 503 }
    );
  }
}

async function supabaseAuthFallback(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: Record<string, any>,
  email: string,
  password: string,
  role: string,
  name: string
) {
  // Try Supabase Auth as fallback
  const { error: signUpError } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { role, name } },
  });

  if (signUpError) {
    return NextResponse.json({ error: signUpError.message }, { status: 400 });
  }

  // Issue cookie immediately — don't wait for email confirmation
  const payload = makeSession(email.toLowerCase().trim(), role, name || email.split("@")[0]);
  const res = NextResponse.json({
    ok: true,
    role,
    message: "Account created. Check your email to confirm (if required).",
  });
  res.cookies.set("ntu_session", payload, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}
