
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import Sidebar from "./Sidebar.jsx";

import {
  getSemesters,
  rolloverSemester,
  reopenSemester,
} from "../api.js";

import "../assets/Semesters.css";
import RestoreSemesterPlans from "./RestoreSemesterPlans.jsx";

export default function Semesters() {
  const navigate = useNavigate();

  const [semesters, setSemesters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [restoreSource, setRestoreSource] = useState(null);

  const activeSemester = semesters.find(
    (semester) => semester.is_active
  );

  const archivedSemesters = semesters.filter(
    (semester) => !semester.is_active
  );

  async function loadSemesters() {
    try {
      setLoading(true);
      setError("");

      const response = await getSemesters();

      const rows = response?.data?.data ?? response?.data ?? response;
      if (!Array.isArray(rows)) throw new Error("استجابة الفصول الدراسية غير متوقعة.");

      setSemesters(
        Array.isArray(rows) ? rows : []
      );
    } catch (err) {
      setError(
        err.response?.data?.error ||
        err.message ||
        "تعذر تحميل الفصول الدراسية."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSemesters();
  }, []);

  async function handleRollover(event) {
    event.preventDefault();

    if (!activeSemester || saving) return;

    if (!name.trim() || !code.trim()) {
      setError("يرجى إدخال اسم الفصل ورقمه.");
      return;
    }

    if (!confirmed) {
      setError("يرجى تأكيد أرشفة الفصل الحالي.");
      return;
    }

    if (
      semesters.some(
        (semester) => String(semester.code) === code.trim()
      )
    ) {
      setError("رقم الفصل الدراسي موجود مسبقًا.");
      return;
    }

    const approved = window.confirm(
      `سيتم أرشفة ${activeSemester.name} ${activeSemester.code} ` +
      `وبدء فصل جديد باسم ${name} ${code}.\n\n` +
      "هل تريدين المتابعة؟"
    );

    if (!approved) return;

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      await rolloverSemester({
        currentSemesterId: activeSemester.id,
        name: name.trim(),
        code: code.trim(),
      });

      setName("");
      setCode("");
      setConfirmed(false);
      setShowForm(false);

      setSuccess(
        "تمت أرشفة الفصل السابق وبدء الفصل الجديد بنجاح."
      );

      await loadSemesters();
    } catch (err) {
      setError(
        err.response?.data?.error ||
        err.message ||
        "تعذر بدء الفصل الجديد."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleReopen(semester) {
    if (!activeSemester || saving) return;
    const ok = window.confirm(
      `سيتم أرشفة الفصل النشط ${activeSemester.name} (${activeSemester.code}) وتفعيل فصل ${semester.name} (${semester.code}) بكل خططه. لن يتم حذف أو دمج أي خطط. هل تريدين المتابعة؟`
    );
    if (!ok) return;
    try {
      setSaving(true);
      setError("");
      setSuccess("");
      await reopenSemester(semester.id, activeSemester.id);
      setShowForm(false);
      setRestoreSource(null);
      await loadSemesters();
      setSuccess("تم إلغاء الأرشفة وتفعيل الفصل المختار بنجاح.");
    } catch (err) {
      setError(err.response?.data?.error || err.message || "تعذر تفعيل الفصل.");
    } finally {
      setSaving(false);
    }
  }

  function formatDate(value) {
    if (!value) return "—";

    return new Date(value).toLocaleDateString("ar-SA", {
      calendar: "gregory",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  }

  return (
    <div className="semester-layout" dir="rtl">
      <Sidebar />

      <main className="semester-main">

        <header className="semester-header">
          <div>
            <span className="semester-eyebrow">
              LectureFlow / Academic Semesters
            </span>

            <h1>الفصول الدراسية والأرشيف</h1>

            <p>
              إدارة الفصول الدراسية وحفظ الخطط
              والإحصائيات السابقة.
            </p>
          </div>

          <button
            className="semester-button secondary"
            onClick={loadSemesters}
            disabled={loading || saving || !!restoreSource}
          >
            تحديث البيانات
          </button>
        </header>

        {error && (
          <div className="semester-message error">
            {error}
          </div>
        )}

        {success && (
          <div className="semester-message success">
            {success}
          </div>
        )}

        {loading ? (
          <div className="semester-empty">
            جاري تحميل الفصول الدراسية...
          </div>
        ) : (
          <>
            <section className="semester-active-card">

              <div className="semester-card-top">
                <span className="semester-status active">
                  الفصل الدراسي النشط
                </span>

                <span className="semester-folder">
                  📂
                </span>
              </div>

              {activeSemester ? (
                <>
                  <h2>
                    {activeSemester.name}{" "}
                    {activeSemester.code}
                  </h2>

                  <p>
                    تاريخ البدء:{" "}
                    {formatDate(activeSemester.created_at)}
                  </p>

                  <div className="semester-metrics">
                    <div className="semester-metric">
                      <span>عدد الخطط</span>
                      <strong>
                        {activeSemester.plans_count ?? 0}
                      </strong>
                    </div>

                    <div className="semester-metric">
                      <span>رقم الفصل</span>
                      <strong>
                        {activeSemester.code}
                      </strong>
                    </div>

                    <div className="semester-metric">
                      <span>الحالة</span>
                      <strong>نشط</strong>
                    </div>
                  </div>

                  <div className="semester-actions">

                    <button
                      className="semester-button secondary"
                      onClick={() => navigate("/plans")}
                    >
                      عرض الخطط
                    </button>

                    <button
                      className="semester-button secondary"
                      onClick={() =>
                        navigate("/supervisor-stats")
                      }
                    >
                      عرض الإحصائيات
                    </button>

                    <button
                      className="semester-button primary"
                      disabled={saving || !!restoreSource}
                      onClick={() => setShowForm(!showForm)}
                    >
                      إنهاء الفصل وأرشفة الخطط
                    </button>

                  </div>
                </>
              ) : (
                <p>لا يوجد فصل دراسي نشط.</p>
              )}
            </section>

            {showForm && activeSemester && !restoreSource && (
              <form
                className="semester-form"
                onSubmit={handleRollover}
              >
                <h2>أرشفة الفصل الحالي وبدء فصل جديد</h2>

                <div className="semester-form-grid">

                  <label>
                    اسم الفصل الدراسي

                    <input
                      value={name}
                      onChange={(e) =>
                        setName(e.target.value)
                      }
                      placeholder="الفصل الثاني"
                      required
                      disabled={saving}
                    />
                  </label>

                  <label>
                    رقم الفصل الدراسي

                    <input
                      value={code}
                      onChange={(e) =>
                        setCode(e.target.value)
                      }
                      placeholder="188420"
                      required
                      disabled={saving}
                    />
                  </label>

                </div>

                <div className="semester-warning">
                  <strong>تنبيه قبل إنهاء الفصل</strong>

                  <p>
                    سيتم حفظ الخطط والتعيينات والإحصائيات
                    السابقة داخل أرشيف الفصل الحالي،
                    وسيبدأ الفصل الجديد بخطط ورصيد
                    ابتدائي جديد.
                  </p>
                </div>

                <label className="semester-confirm">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) =>
                      setConfirmed(e.target.checked)
                    }
                    disabled={saving}
                  />

                  أوافق على أرشفة الفصل الدراسي الحالي.
                </label>

                <div className="semester-actions">

                  <button
                    type="submit"
                    className="semester-button primary"
                    disabled={
                      saving ||
                      !confirmed ||
                      !name.trim() ||
                      !code.trim()
                    }
                  >
                    {saving
                      ? "جاري أرشفة الفصل..."
                      : "أرشفة وبدء الفصل الجديد"}
                  </button>

                  <button
                    type="button"
                    className="semester-button secondary"
                    disabled={saving}
                    onClick={() => setShowForm(false)}
                  >
                    إلغاء
                  </button>

                </div>
              </form>
            )}

            {restoreSource && activeSemester && (
              <RestoreSemesterPlans
                key={restoreSource.id}
                semester={restoreSource}
                activeSemester={activeSemester}
                onClose={() => setRestoreSource(null)}
                onRestored={async (count) => {
                  setRestoreSource(null);
                  await loadSemesters();
                  setSuccess(`تم استرجاع ${count} خطة كمسودات في الفصل الحالي.`);
                }}
              />
            )}

            <section className="semester-archive">

              <div className="semester-section-header">
                <h2>أرشيف الفصول الدراسية</h2>

                <span>
                  {archivedSemesters.length} فصل مؤرشف
                </span>
              </div>

              {archivedSemesters.length === 0 ? (
                <div className="semester-empty">
                  <span>🗂️</span>
                  <h3>لا توجد فصول مؤرشفة</h3>
                  <p>
                    ستظهر الفصول السابقة هنا عند
                    بدء فصل دراسي جديد.
                  </p>
                </div>
              ) : (
                <div className="semester-archive-grid">

                  {archivedSemesters.map((semester) => (
                    <article
                      key={semester.id}
                      className="semester-archive-card"
                    >
                      <div className="semester-card-top">
                        <span className="semester-folder">
                          📁
                        </span>

                        <span className="semester-status archived">
                          مؤرشف
                        </span>
                      </div>

                      <h3>
                        {semester.name} {semester.code}
                      </h3>

                      <p>
                        عدد الخطط:{" "}
                        {semester.plans_count ?? 0}
                      </p>

                      <p>
                        تاريخ الأرشفة:{" "}
                        {formatDate(semester.archived_at)}
                      </p>
                      <p>
                        مقبولة: {semester.accepted_count ?? 0} | مسودات: {semester.draft_count ?? 0} | مرفوضة: {semester.rejected_count ?? 0}
                      </p>

                      <div className="semester-actions">

                        <button
                          className="semester-button primary"
                          onClick={() =>
                            navigate(
                              `/plans?semesterId=${semester.id}`
                            )
                          }
                        >
                          فتح الخطط
                        </button>

                        <button
                          className="semester-button secondary"
                          onClick={() =>
                            navigate(
                              `/supervisor-stats?semesterId=${semester.id}`
                            )
                          }
                        >
                          الإحصائيات والتقارير
                        </button>
                        <button type="button"
                          className="semester-button secondary recovery-action"
                          disabled={!activeSemester || saving || !!restoreSource}
                          onClick={() => {
                            setShowForm(false);
                            setError("");
                            setSuccess("");
                            setRestoreSource(semester);
                          }}>
                          استرجاع خطط محددة
                        </button>

                        <button type="button"
                          className="semester-button secondary recovery-action"
                          disabled={!activeSemester || saving || !!restoreSource}
                          onClick={() => handleReopen(semester)}>
                          إلغاء أرشفة الفصل
                        </button>

                      </div>
                    </article>
                  ))}

                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
