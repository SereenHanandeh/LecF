import React, { useEffect, useMemo, useRef, useState } from "react";
import { getRecoverablePlans, restoreSelectedPlans } from "../api.js";
import "../assets/RestoreSemesterPlans.css";

const statuses = { accepted: "مقبولة", draft: "مسودة", rejected: "مرفوضة" };

export default function RestoreSemesterPlans({ semester, activeSemester, onClose, onRestored }) {
  const [plans, setPlans] = useState([]);
  const [selected, setSelected] = useState([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const panelRef = useRef(null);

  useEffect(() => {
    panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setSelected([]);
    setError("");
    getRecoverablePlans(semester.id)
      .then((res) => {
        if (!cancelled) {
          if (!Array.isArray(res.data)) throw new Error("استجابة الخطط غير متوقعة.");
          setPlans(res.data);
        }
      })
      .catch(err => {
        if (!cancelled) setError(err.response?.data?.error || err.message);
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [semester.id]);

  const filtered = useMemo(() => plans.filter(plan =>
    (status === "all" || plan.status === status) &&
    String(plan.name || "").toLowerCase().includes(query.trim().toLowerCase())
  ), [plans, query, status]);

  const eligible = filtered.filter(p => p.has_snapshot && !p.already_restored);
  const allSelected = eligible.length > 0 && eligible.every(p => selected.includes(p.id));

  function toggle(id) {
    setSelected(prev => prev.includes(id) ? prev.filter(value => value !== id) : [...prev, id]);
  }

  function toggleAll() {
    const ids = eligible.map(p => p.id);
    setSelected(prev => allSelected
      ? prev.filter(id => !ids.includes(id))
      : [...new Set([...prev, ...ids])]);
  }

  async function submit() {
    if (saving || !selected.length) return;
    if (selected.length > 200) {
      setError("اختر 200 خطة أو أقل في كل عملية.");
      return;
    }
    if (!window.confirm(
      `استرجاع ${selected.length} خطة إلى ${activeSemester.name} (${activeSemester.code}) كمسودات جديدة؟\nستبقى النسخ الأصلية في الأرشيف.`
    )) return;
    try {
      setSaving(true);
      setError("");
      const response = await restoreSelectedPlans(semester.id, activeSemester.id, selected);
      await onRestored(response.data.restoredCount);
    } catch (err) {
      setError(err.response?.data?.error || err.message || "تعذر استرجاع الخطط.");
      setSaving(false);
    }
  }

  return (
    <section ref={panelRef} className="recovery-panel" dir="rtl" aria-labelledby="recovery-heading">
      <header className="recovery-header">
        <div>
          <h2 id="recovery-heading">استرجاع خطط محددة</h2>
          <p>{semester.name} ({semester.code}) ← المصدر</p>
          <p>الفصل المستهدف: {activeSemester.name} ({activeSemester.code})</p>
        </div>
        <button type="button" className="semester-button secondary" disabled={saving} onClick={onClose}>إغلاق</button>
      </header>
      <p className="recovery-note">تُنسخ الخطط دون حذف الأصل، وتبدأ كمسودات حتى تقرري قبولها. التواريخ الأصلية محفوظة.</p>
      {error && <div className="semester-message error" role="alert">{error}</div>}
      {loading ? <p>جاري تحميل الخطط...</p> : (
        <>
          <div className="recovery-filters">
            <input aria-label="البحث باسم الخطة" placeholder="البحث باسم الخطة" value={query}
              disabled={saving} onChange={event => setQuery(event.target.value)} />
            <select aria-label="حالة الخطة" value={status} disabled={saving}
              onChange={event => setStatus(event.target.value)}>
              <option value="all">جميع الحالات</option>
              <option value="accepted">مقبولة</option>
              <option value="draft">مسودات</option>
              <option value="rejected">مرفوضة</option>
            </select>
            <label className="recovery-select">
              <input type="checkbox" checked={allSelected} onChange={toggleAll}
                disabled={saving || !eligible.length} />
              تحديد جميع النتائج المتاحة
            </label>
          </div>
          <div className="recovery-table-wrap">
            <table className="recovery-table">
              <thead><tr><th>اختيار</th><th>الخطة</th><th>التاريخ</th><th>الحالة الأصلية</th><th>الاسترجاع</th></tr></thead>
              <tbody>
                {!filtered.length && <tr><td colSpan={5}>لا توجد خطط مطابقة.</td></tr>}
                {filtered.map(plan => (
                  <tr key={plan.id}>
                    <td><input type="checkbox" aria-label={`تحديد ${plan.name || plan.id}`}
                      disabled={saving || plan.already_restored || !plan.has_snapshot}
                      checked={selected.includes(plan.id)} onChange={() => toggle(plan.id)} /></td>
                    <td>{plan.name || plan.id}</td>
                    <td>{plan.date_from} – {plan.date_to}</td>
                    <td>{statuses[plan.status] || plan.status}</td>
                    <td>{plan.already_restored ? "مسترجعة سابقًا" : !plan.has_snapshot ? "لا توجد نسخة تاريخية" : "متاحة"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <footer className="recovery-footer">
            <strong>{selected.length} خطة محددة</strong>
            <button type="button" className="semester-button secondary" disabled={saving || !selected.length}
              onClick={() => setSelected([])}>إلغاء التحديد</button>
            <button type="button" className="semester-button primary" disabled={saving || !selected.length}
              onClick={submit}>{saving ? "جاري الاسترجاع..." : "استرجاع الخطط المحددة"}</button>
          </footer>
        </>
      )}
    </section>
  );
}
