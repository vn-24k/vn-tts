import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set("vntts_session", "", {
    httpOnly: true,
    secure: true,
    sameSite: "strict",
    maxAge: 0, // Expira imediatamente
    path: "/",
  });
  return res;
}
