import React, { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import "../assets/Login.css";
export default function Login() {
  const { user, loading, login } = useAuth(),
    navigate = useNavigate();
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [remember, setRemember] = useState(false),
    [show, setShow] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  if (loading) return <div className="lf-login-wait">جاري التحميل...</div>;
  if (user)
    return <Navigate to={user.role === "admin" ? "/" : "/plans"} replace />;
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await login(email, password, remember);
      navigate("/plans", { replace: true });
    } catch (err) {
      setError(
        err.response?.data?.error || "تعذر الاتصال بالنظام. حاول مرة أخرى.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="lf-login" dir="rtl">
      <section className="lf-login-form">
        <div className="lf-form-inner">
          <div className="lf-mark">LF</div>
          <small>LECTUREFLOW / SECURE ACCESS</small>
          <h1>مرحباً بعودتك</h1>
          <p>سجّل الدخول لإدارة خططك الأكاديمية ومتابعة التقارير.</p>
          <form onSubmit={submit}>
            <label htmlFor="lf-email">البريد الإلكتروني</label>
            <input
              id="lf-email"
              type="email"
              dir="ltr"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="name@example.com"
            />
            <label htmlFor="lf-password">كلمة المرور</label>
            <div className="lf-password">
              <input
                id="lf-password"
                type={show ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                aria-pressed={show}
              >
                {show ? "إخفاء" : "إظهار"}
              </button>
            </div>
            <label className="lf-remember">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />{" "}
              تذكر تسجيل دخولي
            </label>
            {error && (
              <div role="alert" className="lf-error">
                {error}
              </div>
            )}
            <button className="lf-submit" disabled={busy}>
              {busy ? "جاري تسجيل الدخول..." : "تسجيل الدخول ←"}
            </button>
          </form>
          <footer>للمساعدة، تواصل مع مدير النظام.</footer>
        </div>
      </section>
      <section className="lf-login-brand">
        <div className="lf-brand-name">
          LectureFlow <small>SUPERVISOR SYSTEM</small>
        </div>
        <div className="lf-art" aria-hidden="true">
          <div className="lf-art-top">
            Academic overview <span>● ● ●</span>
          </div>
          <div className="lf-art-cards">
            <i />
            <i />
            <i />
          </div>
          <div className="lf-bars">
            {[38, 62, 48, 83, 59, 95, 76].map((h, i) => (
              <i key={i} style={{ height: h + "%" }} />
            ))}
          </div>
        </div>
        <h2>إدارة أكاديمية أكثر ذكاءً.</h2>
        <p>خطط متكاملة، توزيع ذكي للمشرفين، وإحصائيات دقيقة في مكان واحد.</p>
        <div className="lf-features">
          ✓ إدارة الخطط ✓ التقارير ✓ الأرشيف
        </div>
        <footer>LectureFlow · Academic Management</footer>
      </section>
    </main>
  );
}
