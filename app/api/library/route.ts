import { NextRequest, NextResponse } from "next/server";
import fs from "fs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function getBridgeUrl(custom?: string): string {
  if (custom && custom.startsWith("http")) return custom.trim().replace(/\/$/, "");

  try {
    const configPath = "/root/.config/bridge_tunnel_url";
    if (fs.existsSync(configPath)) {
      const saved = fs.readFileSync(configPath, "utf8").trim();
      if (saved.startsWith("http")) return saved.replace(/\/$/, "");
    }
  } catch (e) {}

  return (process.env.WHATSAPP_BRIDGE_URL || "https://always-chairs-evaluated-flyer.trycloudflare.com").replace(/\/$/, "");
}

async function parseBridgeJson(res: Response, targetBridge: string) {
  const raw = await res.text();
  if (!res.ok) {
    const isCf1033 = res.status === 530 || raw.includes("1033") || raw.includes("Cloudflare Tunnel error");
    const msg = isCf1033
      ? `Túnel da Ponte WhatsApp offline (${targetBridge}). Aguarde alguns segundos ou reinicie o túnel.`
      : `Bridge retornou HTTP ${res.status}: ${raw.slice(0, 200)}`;
    throw new Error(msg);
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(`Resposta inválida da Ponte WhatsApp (${targetBridge}).`);
  }
}

function normalizeAudios(data: any, targetBridge: string) {
  if (data.audios && Array.isArray(data.audios)) {
    data.audios = data.audios.map((a: any) => ({
      ...a,
      streamUrl: a.streamUrl && !a.streamUrl.startsWith("http") ? `${targetBridge}${a.streamUrl}` : a.streamUrl,
      sampleUrl: a.sampleUrl && !a.sampleUrl.startsWith("http") ? `${targetBridge}${a.sampleUrl}` : a.sampleUrl,
    }));
  }
  return data;
}

// GET: Listar pastas e áudios
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const targetBridge = getBridgeUrl(searchParams.get("bridgeUrl") || undefined);
    const res = await fetch(`${targetBridge}/library`, {
      method: "GET",
      cache: "no-store",
    });
    const data = normalizeAudios(await parseBridgeJson(res, targetBridge), targetBridge);
    return NextResponse.json(data);
  } catch (err: any) {
    // Fallback gracioso com pastas padrão caso a ponte esteja indisponível
    return NextResponse.json({
      ok: true,
      folders: [
        { id: "geral", name: "Geral", icon: "folder" },
        { id: "vozes-geradas", name: "Minhas Vozes Geradas", icon: "mic" },
        { id: "girias-sp", name: "Gírias SP & Quebrada", icon: "zap" },
        { id: "policia-investigacao", name: "Polícia & Interceptações", icon: "shield" },
        { id: "entrevistas-podcasts", name: "Podcasts & Entrevistas", icon: "mic" }
      ],
      audios: []
    });
  }
}

// POST: Salvar áudio ou criar pasta
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, bridgeUrl } = body; // 'folder' | 'save'
    const targetBridge = getBridgeUrl(bridgeUrl);

    const endpoint = action === "folder" ? "/library/folder" : "/library/save";
    const res = await fetch(`${targetBridge}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });

    const data = normalizeAudios(await parseBridgeJson(res, targetBridge), targetBridge);
    return NextResponse.json(data);
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || "Erro ao salvar na biblioteca." }, { status: 502 });
  }
}

// DELETE: Remover áudio ou pasta
export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const audioId = searchParams.get("audioId");
    const folderId = searchParams.get("folderId");
    const targetBridge = getBridgeUrl(searchParams.get("bridgeUrl") || undefined);

    let endpoint = "";
    if (audioId) endpoint = `/library/audio/${encodeURIComponent(audioId)}`;
    else if (folderId) endpoint = `/library/folder/${encodeURIComponent(folderId)}`;
    else return NextResponse.json({ ok: false, error: "ID não fornecido." }, { status: 400 });

    const res = await fetch(`${targetBridge}${endpoint}`, {
      method: "DELETE",
      cache: "no-store",
    });

    const data = normalizeAudios(await parseBridgeJson(res, targetBridge), targetBridge);
    return NextResponse.json(data);
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || "Erro ao deletar da biblioteca." }, { status: 502 });
  }
}
