import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

// 상태 확인 + Supabase 활동 유지(keepalive) 엔드포인트.
//
// Supabase 무료 플랜은 일정 기간 프로젝트에 아무 요청이 없으면 자동 일시정지된다.
// 문의가 뜸한 주에도 정지되지 않도록 GitHub Actions가 주기적으로 이 주소를 호출한다
// (.github/workflows/supabase-keepalive.yml). 워크플로에 시크릿을 넣지 않아도 되도록
// 실제 DB 호출은 서버(Vercel 환경변수)에서 수행한다.
//
// 응답에는 어떤 문의 데이터도 담지 않는다 — 공개 주소이므로 상태만 반환.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 알림 설정 여부(값은 노출하지 않음) — 문의 텔레그램 푸시가 안 올 때 원인 확인용(2026-12-10)
async function telegramStatus(): Promise<string> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return "missing";
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/getMe`, { cache: "no-store" });
    if (!r.ok) return `token_invalid_${r.status}`;
    // 받는 방(채팅)에 실제로 닿는지 — 봇이 방에서 빠졌거나 ID가 틀리면 여기서 드러난다
    const ids = chat.split(",").map((x) => x.trim()).filter(Boolean);
    const res = await Promise.all(
      ids.map(async (id) => {
        const c = await fetch(`https://api.telegram.org/bot${token}/getChat?chat_id=${encodeURIComponent(id)}`, { cache: "no-store" });
        if (c.ok) return "ok";
        const j = (await c.json().catch(() => ({}))) as { description?: string };
        return `chat_error(${(j.description || c.status).toString().slice(0, 60)})`;
      })
    );
    return res.every((x) => x === "ok") ? `ok(${ids.length})` : res.join(",");
  } catch {
    return "unreachable";
  }
}

// 텔레그램 진단(2026-12-11): ?diag=telegram → 받는 방 종류·이름 일부, &send=1 → 점검 메시지 1건 실제 전송 결과
// 공개 주소라 이름은 앞 두 글자만, 전송은 서버 인스턴스당 5분에 1번으로 제한한다.
let lastDiagSend = 0;
async function telegramDiag(send: boolean) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return { configured: false };
  const out: Record<string, unknown>[] = [];
  for (const id of chat.split(",").map((x) => x.trim()).filter(Boolean)) {
    const c = (await (await fetch(`https://api.telegram.org/bot${token}/getChat?chat_id=${encodeURIComponent(id)}`, { cache: "no-store" })).json()) as {
      ok: boolean; description?: string; result?: { type?: string; title?: string; first_name?: string; username?: string };
    };
    const name = c.result?.title || c.result?.first_name || c.result?.username || "";
    const row: Record<string, unknown> = { ok: c.ok, type: c.result?.type, name: name ? name.slice(0, 2) + "…" : "", error: c.description };
    if (send && Date.now() - lastDiagSend > 5 * 60_000) {
      const r = (await (await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: id, text: "🔧 P.S.LAB 홈페이지 문의 알림 점검 메시지입니다." }),
      })).json()) as { ok: boolean; description?: string };
      row.send = r.ok ? "sent" : r.description;
    }
    out.push(row);
  }
  if (send) lastDiagSend = Date.now();
  const me = (await (await fetch(`https://api.telegram.org/bot${token}/getMe`, { cache: "no-store" })).json()) as { result?: { username?: string } };
  return { configured: true, bot: me.result?.username, chats: out };
}

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  if (q.get("diag") === "telegram") return NextResponse.json(await telegramDiag(q.get("send") === "1"));
  const telegram = await telegramStatus();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anon) {
    // DB 미설정 상태에서도 사이트 자체는 정상이므로 200으로 알린다.
    return NextResponse.json({ ok: true, db: "not_configured", telegram, ts: new Date().toISOString() });
  }

  try {
    const sb = createClient(url, anon);
    // 실제 Postgres 왕복이 일어나는 최소 질의. RLS 때문에 anon 에게는 행이
    // 보이지 않지만(=데이터 노출 없음) 요청 자체가 활동으로 집계된다.
    const { error } = await sb.from("inquiries").select("id", { head: true, count: "exact" }).limit(1);
    if (error) {
      return NextResponse.json({ ok: false, db: "error", telegram, detail: error.message }, { status: 503 });
    }
    return NextResponse.json({ ok: true, db: "reachable", telegram, ts: new Date().toISOString() });
  } catch (e) {
    return NextResponse.json({ ok: false, db: "unreachable", telegram, detail: String(e).slice(0, 200) }, { status: 503 });
  }
}
