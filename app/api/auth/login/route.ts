import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sessionToken = req.cookies.get("vntts_session")?.value;
  const expectedToken = process.env.SESSION_SECRET;
  if (!expectedToken || !sessionToken || sessionToken !== expectedToken) {
    return NextResponse.json({ ok: false, authenticated: false }, { status: 401 });
  }
  return NextResponse.json({ ok: true, authenticated: true });
}

export async function POST(req: NextRequest) {
  try {
    const { password } = await req.json();

    const correctPassword = process.env.SITE_PASSWORD;
    const sessionSecret = process.env.SESSION_SECRET;

    if (!correctPassword || !sessionSecret) {
      return NextResponse.json(
        { error: "Servidor mal configurado." },
        { status: 500 }
      );
    }

    if (!password || password.trim() !== correctPassword) {
      // Delay artificial para dificultar força bruta
      await new Promise((r) => setTimeout(r, 1200));
      return NextResponse.json(
        { error: "Senha incorreta. Acesso negado." },
        { status: 401 }
      );
    }

    // Login correto — seta cookie httpOnly seguro
    const res = NextResponse.json({ ok: true });
    res.cookies.set("vntts_session", sessionSecret, {
      httpOnly: true,       // JavaScript não consegue ler
      secure: true,         // Apenas HTTPS
      sameSite: "strict",   // Proteção CSRF
      maxAge: 60 * 60 * 24 * 365 * 10, // 10 anos (permanente na prática)
      path: "/",
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Erro interno." }, { status: 500 });
  }
}
