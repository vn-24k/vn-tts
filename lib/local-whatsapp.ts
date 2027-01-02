let ticket = "";

export async function localWhatsApp(path: string, init: RequestInit = {}) {
  if (!ticket || Number(ticket.split(".")[0]) < Date.now() + 10000) {
    const response = await fetch("/api/whatsapp/local", { cache: "no-store" });
    if (!response.ok) throw new Error("Entre novamente no VN TTS.");
    ticket = (await response.json()).token;
  }
  const headers = new Headers(init.headers);
  headers.set("Authorization", "Bearer " + ticket);
  try {
    const response = await fetch("http://127.0.0.1:5015" + path, {
      ...init, headers, cache: "no-store", credentials: "omit", redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    if (response.status === 401) ticket = "";
    return response;
  } catch {
    throw new Error("Confira a ponte neste celular e permita o acesso à rede local no navegador.");
  }
}
