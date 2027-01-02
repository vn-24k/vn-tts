import { createHmac } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  const key = process.env.VN_LOCAL_SIGNING_KEY?.trim();
  const session = process.env.SESSION_SECRET;
  if (!key || !session || req.cookies.get("vntts_session")?.value !== session) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const expiry = String(Date.now() + 120000);
  const mac = createHmac("sha256", key).update(expiry).digest("hex");
  return NextResponse.json({ token: expiry + "." + mac }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
