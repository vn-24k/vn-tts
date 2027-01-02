import { NextResponse } from 'next/server';
import fs from 'fs';

export const dynamic = 'force-dynamic';

function getBridgeUrl(reqUrl?: string): string {
  try {
    const configPath = '/root/.config/bridge_tunnel_url';
    if (fs.existsSync(configPath)) {
      const saved = fs.readFileSync(configPath, 'utf8').trim();
      if (saved.startsWith('http')) return saved;
    }
  } catch (e) {}

  return process.env.WHATSAPP_BRIDGE_URL || 'https://launched-threats-constitute-cellular.trycloudflare.com';
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const customUrl = searchParams.get('bridgeUrl');
  const targetBridgeUrl = process.env.VN_SECURE_BRIDGE_URL || getBridgeUrl();

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);

    const resp = await fetch(`${targetBridgeUrl}/health`, {
      signal: controller.signal,
      headers: { 'Accept': 'application/json', 'Authorization': `Bearer ${process.env.VN_LOCAL_SIGNING_KEY?.trim()}` },
      cache: 'no-store'
    });
    clearTimeout(timeout);

    if (resp.ok) {
      const data = await resp.json();
      const accountsList = Array.isArray(data.accounts) ? data.accounts : [];
      const findAcc = (id: string, fallbackPhone: string, fallbackConnected = false) => {
        const found = accountsList.find((a: any) => a.id === id);
        if (found) {
          return { connected: !!found.connected, phone: found.phone || fallbackPhone, label: found.label };
        }
        if (data[id]) {
          return { connected: !!data[id].connected, phone: data[id].phone || fallbackPhone };
        }
        return { connected: fallbackConnected, phone: fallbackPhone };
      };

      return NextResponse.json({
        ok: true,
        bridgeUrl: targetBridgeUrl,
        connected: data.connected,
        primary: findAcc('primary', data.phone || '5511995685756', !!data.connected),
        secondary: findAcc('secondary', '6285142001939', false),
        tertiary: findAcc('tertiary', '5511933352986', false),
        quaternary: findAcc('quaternary', '5511910896158', false),
        accounts: accountsList,
        phone: data.phone || '5511995685756',
        activeUserJid: data.activeUserJid
      });
    }

    return NextResponse.json({
      ok: false,
      bridgeUrl: targetBridgeUrl,
      error: `Bridge HTTP ${resp.status}`
    }, { status: 502 });
  } catch (err: any) {
    const isConnError = err.name !== 'AbortError';
    return NextResponse.json({
      ok: false,
      bridgeUrl: targetBridgeUrl,
      error: err.name === 'AbortError'
        ? `Tempo limite ao contatar a Ponte WhatsApp (${targetBridgeUrl}).`
        : `Falha de conexão com a Ponte WhatsApp (${targetBridgeUrl}). Verifique se o daemon está ativo no dispositivo ou atualize a URL do túnel.`
    }, { status: 503 });
  }
}
