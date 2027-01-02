import { NextRequest, NextResponse } from "next/server";
import fs from "fs";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

const DEFAULT_VOICE_REF_ID = "d34eb157e1e7474c98c9c63d79f7ce9a";

// Contact resolver matching local phone directory & rules
function resolvePhone(input: string): string {
  if (!input) return "";
  const trimmed = input.trim();
  const lower = trimmed.toLowerCase();

  if (lower === "mae" || lower === "mãe" || lower.includes("mãe") || lower.includes("mae")) {
    return "5511976909265";
  }
  if (lower === "namorada" || lower === "tawan" || lower.includes("namorada") || lower.includes("tawan")) {
    return "66832024232";
  }
  if (lower === "nina" || lower.includes("nina")) {
    return "5511910765838";
  }

  const hadPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");

  if (!digits) return "";

  // 1. If user explicitly typed +, trust the full E.164 digits directly for ANY country in the world
  if (hadPlus) return digits;

  // 2. If 12 or more digits, it is already an international number with DDI
  if (digits.length >= 12) return digits;

  // 3. If already starts with 55
  if (digits.startsWith("55")) return digits;

  // 4. Only prefix 55 if typical Brazilian local DDD + number (10 or 11 digits, DDD 11-99) without leading 0
  if ((digits.length === 10 || digits.length === 11) && !digits.startsWith("0")) {
    const ddd = parseInt(digits.slice(0, 2), 10);
    if (ddd >= 11 && ddd <= 99) {
      return `55${digits}`;
    }
  }

  return digits;
}

const DEFAULT_ACCOUNT_PHONES: Record<string, string> = {
  primary: "5511995685756",
  secondary: "6285142001939",
  tertiary: "5511933352986",
  quaternary: "5511910896158",
};

function resolveFallbackSenderPhone(account?: string): string {
  const key = String(account || "primary").toLowerCase().trim();
  return DEFAULT_ACCOUNT_PHONES[key] || DEFAULT_ACCOUNT_PHONES.primary;
}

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

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      text,
      phone,
      audioBase64,
      videoBase64,
      type,
      ptv,
      caption,
      bridgeUrl,
      account = "primary",
      voiceId,
      referenceId,
      viewOnce
    } = body;

    const targetPhone = resolvePhone(phone);
    if (!targetPhone) {
      return NextResponse.json({ ok: false, error: "Número de telefone ou destinatário não informado." }, { status: 400 });
    }

    const activeBridge = process.env.VN_SECURE_BRIDGE_URL || getBridgeUrl();
    const activeVoiceRef = referenceId || voiceId || DEFAULT_VOICE_REF_ID;

    // 1. VIDEO DISPATCH (Standard MP4 or Push-to-Video Note)
    if (type === "video" || videoBase64) {
      if (!videoBase64) {
        return NextResponse.json({ ok: false, error: "Dados do vídeo (base64) não informados." }, { status: 400 });
      }

      let rawVideoBase64 = videoBase64;
      if (rawVideoBase64.includes(";base64,")) {
        rawVideoBase64 = rawVideoBase64.split(";base64,")[1];
      }

      let bridgeResp: Response;
      try {
        const bridgeController = new AbortController();
        const bridgeTimeout = setTimeout(() => bridgeController.abort(), 40000);

        bridgeResp = await fetch(`${activeBridge}/send-video`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            phone: targetPhone,
            videoBase64: rawVideoBase64,
            caption: caption || text || undefined,
            ptv: ptv === true,
            account,
            viewOnce: viewOnce === true,
          }),
          signal: bridgeController.signal,
        });
        clearTimeout(bridgeTimeout);
      } catch (connErr: any) {
        return NextResponse.json({
          ok: false,
          error: connErr.name === "AbortError"
            ? `Tempo limite ao enviar vídeo para a ponte WhatsApp (${activeBridge}).`
            : `Falha de conexão com a ponte WhatsApp (${activeBridge}). Verifique se o daemon está ativo no dispositivo ou atualize a URL da ponte.`,
          bridgeUrl: activeBridge,
        }, { status: 502 });
      }

      if (!bridgeResp.ok) {
        const errDetail = await bridgeResp.text();
        return NextResponse.json({
          ok: false,
          error: `Erro ao enviar vídeo via WhatsApp Bridge (${bridgeResp.status}): ${errDetail}`,
          bridgeUrl: activeBridge,
        }, { status: 502 });
      }

      const bridgeResult = await bridgeResp.json();
      return NextResponse.json({
        ok: true,
        type: "video",
        ptv: ptv === true,
        account: bridgeResult.account || account,
        sender: bridgeResult.sentFrom || resolveFallbackSenderPhone(account),
        sentTo: bridgeResult.sentTo || targetPhone,
        messageId: bridgeResult.messageId,
        bridgeUrl: activeBridge,
        status: "delivered",
      });
    }

    // 2. AUDIO DISPATCH
    // A Vercel só registra a tarefa. A síntese e o WhatsApp continuam na ponte, sem o limite da função.
    if (!audioBase64 && (!text || typeof text !== "string" || !text.trim())) {
      return NextResponse.json({ ok: false, error: "Texto obrigatório para sintetização de voz." }, { status: 400 });
    }

    let bridgeResp: Response;
    try {
      const bridgeController = new AbortController();
      const bridgeTimeout = setTimeout(() => bridgeController.abort(), 8000);

      bridgeResp = await fetch(`${activeBridge}/send-audio`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${process.env.VN_LOCAL_SIGNING_KEY?.trim()}`,
        },
        body: JSON.stringify({
          phone: targetPhone,
          text,
          audioBase64: audioBase64 || undefined,
          ptt: true,
          account,
          viewOnce: viewOnce === true,
          referenceId: activeVoiceRef,
          async: true,
        }),
        signal: bridgeController.signal,
      });
      clearTimeout(bridgeTimeout);
    } catch (connErr: any) {
      return NextResponse.json({
        ok: false,
        error: connErr.name === "AbortError"
          ? `Tempo limite ao registrar o áudio na ponte WhatsApp (${activeBridge}).`
          : `Falha de conexão com a ponte WhatsApp (${activeBridge}). Verifique se o daemon está ativo no dispositivo ou atualize a URL da ponte.`,
        bridgeUrl: activeBridge,
      }, { status: 502 });
    }

    if (!bridgeResp.ok) {
      const errDetail = await bridgeResp.text();
      return NextResponse.json({
        ok: false,
        error: `Erro ao registrar o áudio na ponte WhatsApp (${bridgeResp.status}): ${errDetail}`,
        bridgeUrl: activeBridge,
      }, { status: 502 });
    }

    const bridgeResult = await bridgeResp.json();
    if (!bridgeResult.jobId) {
      return NextResponse.json({
        ok: false,
        error: "A ponte não aceitou o envio em segundo plano. Reinicie a ponte e tente novamente.",
        bridgeUrl: activeBridge,
      }, { status: 502 });
    }

    return NextResponse.json({
      ok: true,
      pending: true,
      type: "audio",
      jobId: bridgeResult.jobId,
      account,
      bridgeUrl: activeBridge,
      ptt: true,
      status: "queued",
    });
  } catch (err: any) {
    const isTimeout = err.name === "AbortError";
    return NextResponse.json({
      ok: false,
      error: isTimeout
        ? "Tempo limite esgotado ao contatar a ponte WhatsApp. Certifique-se de que o daemon está ativo (`start-whatsapp`)."
        : err.message || "Erro interno ao processar disparo WhatsApp.",
    }, { status: 500 });
  }
}
