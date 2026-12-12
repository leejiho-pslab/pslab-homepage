"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { SITE } from "@/lib/site";

/**
 * ALWAYS ON "샘플 콘텐츠 3건 무료 신청" 폼 (/always-on#sample).
 * 기존 문의 API(/api/inquiry)를 그대로 쓴다 — 저장·텔레그램·이메일 알림이 한 번에 처리된다.
 * 유입 경로는 주소의 ?from= 값(ig·threads·naver·blogger·youtube·dm…)을 함께 보낸다.
 */
const INDUSTRIES = ["음식점·카페", "뷰티·헬스", "병원·학원", "쇼핑몰·브랜드", "기타"];
const TOPIC = "ALWAYS ON 샘플 3건 신청";

export default function SampleForm() {
  const [industry, setIndustry] = useState(INDUSTRIES[0]);
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [from, setFrom] = useState("직접 방문");
  const companyRef = useRef<HTMLInputElement | null>(null);
  const accountRef = useRef<HTMLInputElement | null>(null);
  const managerRef = useRef<HTMLInputElement | null>(null);
  const contactRef = useRef<HTMLInputElement | null>(null);
  const msgRef = useRef<HTMLTextAreaElement | null>(null);
  const hpRef = useRef<HTMLInputElement | null>(null); // 허니팟(스팸봇 차단)

  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get("from");
    if (v) setFrom(v.slice(0, 40));
  }, []);

  const send = async () => {
    if (sending || sent) return;
    const company = companyRef.current?.value?.trim() || "";
    const account = accountRef.current?.value?.trim() || "";
    const manager = managerRef.current?.value?.trim() || "";
    const contact = contactRef.current?.value?.trim() || "";
    const note = msgRef.current?.value?.trim() || "";
    if (!company || !manager || !contact) {
      alert("가게·회사명, 성함, 연락처를 입력해 주세요.");
      return;
    }
    const isEmail = contact.includes("@");
    const d = {
      company: `${company} (${industry})`,
      manager,
      position: "",
      phone: isEmail ? "" : contact,
      email: isEmail ? contact : "",
      topic: TOPIC,
      budget: `유입: ${from}`,
      message: `[샘플 3건 신청]\n계정·사이트: ${account || "-"}\n업종: ${industry}\n고민: ${note || "-"}`,
    };
    setSending(true);
    try {
      const res = await fetch("/api/inquiry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...d, website: hpRef.current?.value || "" }),
      });
      setSending(false);
      if (res.ok) {
        setSent(true);
        return;
      }
    } catch {
      setSending(false);
    }
    // 최후: 방문자 메일 앱으로
    const body = encodeURIComponent(`${d.message}\n\n가게·회사명: ${d.company}\n성함: ${manager}\n연락처: ${contact}`);
    window.location.href = `mailto:${SITE.contact.email}?subject=${encodeURIComponent(`[ALWAYS ON 샘플 신청] ${company}`)}&body=${body}`;
    setSent(true);
  };

  const field: CSSProperties = {
    border: "1px solid var(--d-border)",
    borderRadius: 10,
    padding: "15px 16px",
    fontSize: 15,
    fontFamily: "inherit",
    background: "#0c0c0c",
    color: "#f5f5f2",
    outline: "none",
    width: "100%",
  };
  const label: CSSProperties = { fontSize: 13.5, fontWeight: 700, color: "#d8d8d4" };
  const group: CSSProperties = { display: "flex", flexDirection: "column", gap: 8 };
  const chip = (active: boolean): CSSProperties => ({
    borderRadius: 100,
    padding: "10px 16px",
    fontSize: 13.5,
    fontWeight: 700,
    cursor: "pointer",
    fontFamily: "inherit",
    background: active ? "#f5f5f2" : "transparent",
    color: active ? "#0c0c0c" : "#d8d8d4",
    border: `1px solid ${active ? "#f5f5f2" : "var(--d-border)"}`,
  });
  const req = <span style={{ color: "#ff6b57", marginLeft: 3 }}>*</span>;

  if (sent) {
    return (
      <div style={{ background: "var(--d-card)", border: "1px solid var(--d-border)", borderRadius: 18, padding: "56px 40px", textAlign: "center" }}>
        <p style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>신청이 접수되었습니다</p>
        <p style={{ margin: "14px 0 0", fontSize: 15, lineHeight: 1.7, color: "var(--d-muted)" }}>
          남겨 주신 계정을 보고 샘플 콘텐츠 3건을 만들어 연락드리겠습니다.
          <br />
          보통 영업일 기준 2일 안에 보내 드립니다.
        </p>
      </div>
    );
  }

  return (
    <div style={{ background: "var(--d-card)", border: "1px solid var(--d-border)", borderRadius: 18, padding: "40px 36px", display: "flex", flexDirection: "column", gap: 20, textAlign: "left" }}>
      <input ref={hpRef} type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: -9999, width: 1, height: 1, opacity: 0 }} />

      <div style={group}>
        <label style={label}>가게·회사명{req}</label>
        <input ref={companyRef} style={field} placeholder="예) 온기 베이커리" autoComplete="organization" />
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <label style={label}>업종</label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {INDUSTRIES.map((t) => (
            <button key={t} type="button" onClick={() => setIndustry(t)} style={chip(t === industry)}>
              {t}
            </button>
          ))}
        </div>
      </div>

      <div style={group}>
        <label style={label}>인스타그램 계정 또는 홈페이지 주소</label>
        <input ref={accountRef} style={field} placeholder="예) @ongi_bakery 또는 https://…" autoComplete="url" />
      </div>

      <div className="grid-2-keep" style={{ display: "grid", gridTemplateColumns: "1fr 1.3fr", gap: 12 }}>
        <div style={group}>
          <label style={label}>성함{req}</label>
          <input ref={managerRef} style={field} placeholder="예) 홍길동" autoComplete="name" />
        </div>
        <div style={group}>
          <label style={label}>연락처{req}</label>
          <input ref={contactRef} style={field} placeholder="전화 또는 이메일" autoComplete="tel" />
        </div>
      </div>

      <div style={group}>
        <label style={label}>지금 SNS에서 가장 답답한 점 (선택)</label>
        <textarea ref={msgRef} style={{ ...field, resize: "vertical" }} rows={3} placeholder="예) 사진은 많은데 올릴 시간이 없어요" />
      </div>

      <button type="button" onClick={send} disabled={sending} className="btn btn-cta-light" style={{ padding: "18px 24px", fontSize: 16, border: "none", cursor: "pointer", opacity: sending ? 0.6 : 1 }}>
        {sending ? "보내는 중…" : "샘플 3건 무료로 받아보기"}
      </button>
      <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.6, color: "#666" }}>남겨 주신 정보는 샘플 제작과 연락에만 사용합니다. 매주 5곳까지 순서대로 제작합니다.</p>
    </div>
  );
}
