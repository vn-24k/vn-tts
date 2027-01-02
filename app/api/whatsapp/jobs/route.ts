import { NextRequest, NextResponse } from "next/server";
import fs from "fs";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

function getBridgeUrl(custom?: string): string {
  if (custom && custom.startsWith("http")) return custom.trim().replace(/\/$/, "");

  try {
    const configPath = "/root/.config/bridge_tunnel_url";
    if (fs.existsSync(configPath)) {
      const saved = fs.readFileSync(configPath, "utf8").trim();
      if (saved.startsWith("http")) return saved.replace(/\/$/, "");
    }
  } catch (e) {}

  return (process.env.WHATSAPP_BRIDGE_URL || "https://launched-threats-constitute-cellular.trycloudflare.com").replace(/\/$/, "");
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const jobId = (searchParams.get("jobId") || "").trim();
  if (!/^aud_[a-z0-9_]+$/i.test(jobId)) {
    return NextResponse.json({ status: "error", error: "Tarefa inválida." }, { status: 400 });
  }

  const bridgeUrl = process.env.VN_SECURE_BRIDGE_URL || getBridgeUrl();
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const resp = await fetch(`${bridgeUrl}/jobs/${encodeURIComponent(jobId)}`, {
      cache: "no-store",
      signal: controller.signal,
      headers: { Accept: "application/json", Authorization: `Bearer ${process.env.VN_LOCAL_SIGNING_KEY?.trim()}` },
    });
    clearTimeout(timeout);
    const data = await resp.json().catch(() => null);
    if (!resp.ok) {
      return NextResponse.json({
        status: "error",
        error: data?.error || `A ponte respondeu HTTP ${resp.status}.`,
        bridgeUrl,
      }, { status: resp.status });
    }
    return NextResponse.json({ ...data, bridgeUrl });
  } catch (err: any) {
    return NextResponse.json({
      status: "retry",
      error: err?.name === "AbortError"
        ? "A consulta da tarefa demorou para responder."
        : "Falha momentânea ao consultar a tarefa.",
      bridgeUrl,
    }, { status: 503 });
  }
}
