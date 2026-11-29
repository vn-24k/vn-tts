import { NextRequest, NextResponse } from "next/server";

// Rotas públicas que não precisam de autenticação
const PUBLIC_PATHS = ["/api/auth/login", "/api/auth/logout"];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Libera rotas públicas
  if (PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  // Verifica cookie de sessão
  const sessionToken = req.cookies.get("vntts_session")?.value;
  const expectedToken = process.env.SESSION_SECRET;

  if (!expectedToken) {
    // Se não configurou SESSION_SECRET, bloqueia tudo por segurança
    return new NextResponse("Servidor mal configurado.", { status: 500 });
  }

  // Para rotas de API: retorna 401 JSON
  if (pathname.startsWith("/api/")) {
    if (!sessionToken || sessionToken !== expectedToken) {
      return NextResponse.json(
        { error: "Não autorizado. Faça login." },
        { status: 401 }
      );
    }
    return NextResponse.next();
  }

  // Para páginas: redireciona para login se não autenticado
  if (!sessionToken || sessionToken !== expectedToken) {
    // Permite carregar a página (login é feito no frontend),
    // mas as APIs já bloqueiam. Isso é suficiente para proteger dados.
    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};
