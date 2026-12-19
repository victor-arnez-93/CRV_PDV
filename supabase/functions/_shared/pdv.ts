import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};

export function resposta(body: unknown, status = 200) {
  return Response.json(body, { status, headers: cors });
}

export function clienteSupabase(chave: string, autorizacao?: string) {
  return createClient(Deno.env.get("SUPABASE_URL")!, chave, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: autorizacao ? { headers: { Authorization: autorizacao } } : undefined,
  });
}

export function chavePublica() {
  return Deno.env.get("SUPABASE_ANON_KEY")!;
}

export function uuid(valor: unknown): valor is string {
  return typeof valor === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(valor);
}

export function servir(operacao: (
  contexto: {
    sb: ReturnType<typeof clienteSupabase>;
    usuario: { id: string; email?: string };
    empresa: string;
    body: Record<string, unknown>;
  },
) => Promise<Response>) {
  Deno.serve(async req => {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (req.method !== "POST") return resposta({ codigo: "metodo" }, 405);

    try {
      const autorizacao = req.headers.get("Authorization");
      if (!autorizacao?.startsWith("Bearer ")) return resposta({ codigo: "sessao" }, 401);
      const sb = clienteSupabase(chavePublica(), autorizacao);
      const { data: { user }, error } = await sb.auth.getUser(autorizacao.slice(7));
      if (error || !user) return resposta({ codigo: "sessao" }, 401);

      const body = await req.json().catch(() => null);
      if (!body || typeof body !== "object" || !uuid(body.empresaId)) {
        return resposta({ codigo: "dados" }, 400);
      }

      const { data: acesso, error: erroAcesso } = await sb.from("usuarios")
        .select("empresa_id").eq("id", user.id).eq("empresa_id", body.empresaId).maybeSingle();
      if (erroAcesso) return resposta({ codigo: "indisponivel" }, 503);
      if (!acesso) return resposta({ codigo: "acesso" }, 403);

      return await operacao({ sb, usuario: user, empresa: acesso.empresa_id, body });
    } catch {
      return resposta({ codigo: "indisponivel" }, 503);
    }
  });
}
