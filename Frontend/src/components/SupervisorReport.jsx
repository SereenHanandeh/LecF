import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";

import Sidebar from "../components/Sidebar.jsx";
import {
  getPlans,
  getAcceptedSupervisorStats,
  getInitialSupervisorStats,
} from "../api.js";

import ExcelJS from "exceljs";

import "../assets/SupervisorReport.css";

// =====================================================
// Helpers
// =====================================================

// خطة 0: 5 تعيينات أو أقل = يوم واحد، أكثر من 5 = يومان
const INITIAL_DAYS_THRESHOLD = 5;

function getInitialDays(assignments) {
  return Number(assignments) > INITIAL_DAYS_THRESHOLD ? 2 : 1;
}

const toArray = (res) => {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.plans)) return res.plans;
  return [];
};

function formatDate(value) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return new Intl.DateTimeFormat("ar-SA", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

function formatDateRange(from, to) {
  if (!from || !to) return "-";

  return `${formatDate(from)} — ${formatDate(to)}`;
}

function formatWeekday(value) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat("ar-SA", { weekday: "long" }).format(date);
}

function formatWeekdayRange(from, to) {
  const a = formatWeekday(from);
  const b = formatWeekday(to);

  if (!a && !b) return "-";

  return a === b ? a : `${a} — ${b}`;
}

// عدد الأيام (شاملًا اليوم الأول والأخير)
function countDays(from, to) {
  const a = new Date(from);
  const b = new Date(to);

  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return "-";

  return Math.round((b - a) / 86400000) + 1;
}

// =====================================================
// Page
// =====================================================

export default function SupervisorReport() {
  const navigate = useNavigate();
  const { supervisorId } = useParams();
  const [searchParams] = useSearchParams();
  const semesterId = searchParams.get("semesterId");

  const [stats, setStats] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [initialStats, setInitialStats] = useState([]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setLoading(true);
        setError("");

        const [statsRes, plansRes, initialRes] = await Promise.allSettled([
          getAcceptedSupervisorStats(semesterId),
          getPlans(semesterId),
          getInitialSupervisorStats(semesterId),
        ]);

        if (cancelled) return;

        if (statsRes.status === "rejected") {
          throw statsRes.reason;
        }

        setStats(toArray(statsRes.value));

        setPlans(
          plansRes.status === "fulfilled" ? toArray(plansRes.value) : [],
        );

        // فشل تحميل خطة 0 لا يمنع التقرير
        setInitialStats(
          initialRes.status === "fulfilled" ? toArray(initialRes.value) : [],
        );
      } catch (err) {
        if (cancelled) return;

        setError(
          err?.response?.data?.error ||
            err?.response?.data?.message ||
            err?.message ||
            "تعذر تحميل التقرير.",
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [supervisorId, semesterId]);

  // نفس ترقيم صفحة الخطط: حسب تاريخ الإنشاء تصاعديًا
  const planNumbers = useMemo(() => {
    const accepted = plans.filter(
      (plan) => (plan.status ?? plan.plan_status ?? "draft") === "accepted",
    );

    const sorted = [...accepted].sort(
      (a, b) =>
        new Date(a.created_at ?? 0).getTime() -
        new Date(b.created_at ?? 0).getTime(),
    );

    const map = new Map();

    sorted.forEach((plan, index) => map.set(String(plan.id), index + 1));

    return map;
  }, [plans]);

  const initialItem = useMemo(
    () =>
      initialStats.find(
        (item) => String(item.supervisor_id) === String(supervisorId),
      ),
    [initialStats, supervisorId],
  );

  const initialCount = Number(initialItem?.initial_count || 0);

  const supervisor = useMemo(() => {
    const found = stats.find(
      (item) => String(item.supervisor_id) === String(supervisorId),
    );

    if (found) return found;

    // مشرف لديه رصيد ابتدائي فقط ولم يظهر في أي خطة مقبولة
    if (initialItem && initialCount > 0) {
      return {
        supervisor_id: initialItem.supervisor_id,
        supervisor_name: initialItem.supervisor_name,
        plans: [],
      };
    }

    return undefined;
  }, [stats, supervisorId, initialItem, initialCount]);

  const rows = useMemo(() => {
    const raw = Array.isArray(supervisor?.plans) ? supervisor.plans : [];

    const planRows = raw
      .map((p) => ({
        planId: p.plan_id ?? p.id,
        dateFrom: p.date_from,
        dateTo: p.date_to,
        days: Number(countDays(p.date_from, p.date_to)) || 0,
        periods: Number(p.periods ?? 0),
        assignments: Number(p.assignments ?? 0),
      }))
      .sort(
        (a, b) =>
          new Date(a.dateFrom ?? 0).getTime() -
          new Date(b.dateFrom ?? 0).getTime(),
      );

    if (initialCount > 0) {
      return [
        {
          planId: "initial",
          isInitial: true,
          dateFrom: null,
          dateTo: null,
          // 5 تعيينات أو أقل = يوم، أكثر من 5 = يومان
          days: getInitialDays(initialCount),
          periods: initialCount, // تُضاف إلى الفترات
          assignments: initialCount, // وتُضاف إلى التعيينات
        },
        ...planRows,
      ];
    }

    return planRows;
  }, [supervisor, initialCount]);

  const totals = useMemo(
    () => ({
      plans: rows.filter((r) => !r.isInitial).length,
      days: rows.reduce((sum, r) => sum + (Number(r.days) || 0), 0),
      periods: rows.reduce((sum, r) => sum + r.periods, 0),
      assignments: rows.reduce((sum, r) => sum + r.assignments, 0),
    }),
    [rows],
  );

  const printedAt = useMemo(() => formatDate(new Date()), []);

  const downloadExcel = async () => {
    try {
      if (!supervisor || rows.length === 0) {
        alert("لا توجد بيانات لتنزيلها.");
        return;
      }

      const FONT = { name: "Calibri", size: 14, bold: true };
      const SIDE = { style: "thin", color: { argb: "FF000000" } };
      const BORDER = { top: SIDE, bottom: SIDE, left: SIDE, right: SIDE };

      const columns = [
        { header: "#", key: "index" },
        { header: "الخطة", key: "plan" },
        { header: "التاريخ", key: "date" },
        { header: "الأيام", key: "weekdays" },
        { header: "عدد الأيام", key: "days" },
        { header: "الفترات", key: "periods" },
        { header: "التعيينات", key: "assignments" },
      ];

      const dataRows = rows.map((row, i) => ({
        index: i + 1,
        plan: row.isInitial
          ? "خطة 0"
          : `خطة ${planNumbers.get(String(row.planId)) ?? row.planId}`,
        date: row.isInitial
          ? "رصيد ابتدائي — قبل تاريخ خطة 1"
          : formatDateRange(row.dateFrom, row.dateTo),
        weekdays: row.isInitial
          ? "-"
          : formatWeekdayRange(row.dateFrom, row.dateTo),
        days: row.days,
        periods: row.periods,
        assignments: row.assignments,
      }));

      const totalRow = {
        index: "",
        plan: "الإجمالي",
        date: "",
        weekdays: "",
        days: totals.days,
        periods: totals.periods,
        assignments: totals.assignments,
      };

      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Lecture Supervisor System";
      workbook.created = new Date();

      const sheet = workbook.addWorksheet("تقرير المشرف", {
        views: [{ rightToLeft: true }],
      });

      // عنوان واسم المشرف
      sheet.addRow([`تقرير المشرف: ${supervisor.supervisor_name}`]);
      sheet.addRow([`تاريخ التقرير: ${printedAt}`]);
      sheet.addRow([]);

      const headerRowNumber = 4;
      sheet.addRow(columns.map((c) => c.header));
      dataRows.forEach((r) => sheet.addRow(columns.map((c) => r[c.key])));
      sheet.addRow(columns.map((c) => totalRow[c.key]));

      // عرض الأعمدة حسب المحتوى
      const allRows = [...dataRows, totalRow];
      columns.forEach((col, i) => {
        const maxLen = allRows.reduce(
          (max, r) => Math.max(max, String(r[col.key] ?? "").length),
          col.header.length,
        );
        sheet.getColumn(i + 1).width = Math.min(
          60,
          Math.max(14, Math.ceil(maxLen * 1.5) + 4),
        );
      });

      // تنسيق العنوان
      sheet.mergeCells(1, 1, 1, columns.length);
      sheet.mergeCells(2, 1, 2, columns.length);
      [1, 2].forEach((r) => {
        const cell = sheet.getRow(r).getCell(1);
        cell.font = { name: "Calibri", size: r === 1 ? 16 : 13, bold: true };
        cell.alignment = { vertical: "middle", horizontal: "center" };
        sheet.getRow(r).height = r === 1 ? 34 : 26;
      });

      // تنسيق الجدول
      const lastRow = sheet.rowCount;
      for (let r = headerRowNumber; r <= lastRow; r++) {
        const row = sheet.getRow(r);
        row.height = r === headerRowNumber ? 34 : 28;

        for (let c = 1; c <= columns.length; c++) {
          const cell = row.getCell(c);
          cell.border = BORDER;
          cell.alignment = {
            vertical: "middle",
            horizontal: "center",
            wrapText: true,
          };

          if (r === headerRowNumber) {
            cell.font = { ...FONT, color: { argb: "FFFFFFFF" } };
            cell.fill = {
              type: "pattern",
              pattern: "solid",
              fgColor: { argb: "FF2563EB" },
            };
          } else if (r === lastRow) {
            cell.font = FONT;
            cell.fill = {
              type: "pattern",
              pattern: "solid",
              fgColor: { argb: "FFE5E7EB" },
            };
          } else {
            cell.font = FONT;
          }
        }
      }

      // دمج خلايا الإجمالي (الخطة + التاريخ + الأيام)
      sheet.mergeCells(lastRow, 1, lastRow, 4);
      sheet.getRow(lastRow).getCell(1).value = "الإجمالي";

      // تنزيل الملف
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `تقرير_${supervisor.supervisor_name}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("❌ Supervisor report Excel error:", err);
      alert("حدث خطأ أثناء إنشاء ملف Excel.");
    }
  };

  // =====================================================
  // Render
  // =====================================================

  return (
    <div className="report-layout" dir="rtl">
      <Sidebar />

      <main className="report-main">
        {/* أزرار الشاشة فقط */}
        <div className="report-toolbar no-print">
          <button
            type="button"
            className="report-btn"
            onClick={() =>
              navigate(
                semesterId ? `/plans?semesterId=${semesterId}` : "/plans",
              )
            }
          >
            ← رجوع للخطط
          </button>

          <button
            type="button"
            className="report-btn primary"
            onClick={() => window.print()}
            disabled={!supervisor}
          >
            🖨️ طباعة التقرير
          </button>

          <button
            type="button"
            className="report-btn"
            onClick={downloadExcel}
            disabled={!supervisor}
          >
            📥 تنزيل Excel
          </button>
        </div>

        {loading && <div className="report-state">جاري تحميل التقرير...</div>}

        {!loading && error && <div className="report-state error">{error}</div>}

        {!loading && !error && !supervisor && (
          <div className="report-state">
            لا توجد بيانات لهذا المشرف في الخطط المقبولة.
          </div>
        )}

        {!loading && !error && supervisor && (
          <article className="report-sheet">
            {/* Header */}
            <header className="report-header">
              <div>
                <div className="report-eyebrow">LectureFlow</div>
                <h1>تقرير المشرف</h1>
                <p className="report-name">{supervisor.supervisor_name}</p>
              </div>

              <div className="report-meta">
                <span>تاريخ التقرير</span>
                <strong>{printedAt}</strong>
              </div>
            </header>

            {/* Summary */}
            <section className="report-summary">
              <div className="report-stat">
                <span>إجمالي الأيام</span>
                <strong>{totals.days}</strong>
              </div>

              <div className="report-stat">
                <span>عدد الخطط</span>
                <strong>{totals.plans}</strong>
              </div>

              <div className="report-stat">
                <span>إجمالي الفترات</span>
                <strong>{totals.periods}</strong>
              </div>

              <div className="report-stat">
                <span>إجمالي التعيينات</span>
                <strong>{totals.assignments}</strong>
              </div>
            </section>

            {/* Table */}
            <section>
              <h2 className="report-section-title">الخطط المعيّن لها</h2>

              {rows.length === 0 ? (
                <div className="report-state">لا توجد خطط لعرضها.</div>
              ) : (
                <table className="report-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>الخطة</th>
                      <th>التاريخ</th>
                      <th>الأيام</th>
                      <th>عدد الأيام</th>
                      <th>الفترات</th>
                      <th>التعيينات</th>
                    </tr>
                  </thead>

                  <tbody>
                    {rows.map((row, index) => (
                      <tr key={row.planId}>
                        <td>{index + 1}</td>

                        <td>
                          <strong>
                            {row.isInitial
                              ? "خطة 0"
                              : `خطة ${planNumbers.get(String(row.planId)) ?? row.planId}`}
                          </strong>
                        </td>

                        <td>
                          {row.isInitial
                            ? "رصيد ابتدائي — قبل تاريخ خطة 1"
                            : formatDateRange(row.dateFrom, row.dateTo)}
                        </td>

                        <td>
                          {row.isInitial
                            ? "-"
                            : formatWeekdayRange(row.dateFrom, row.dateTo)}
                        </td>

                        {/* خطة 0: يوم واحد (≤ 5 تعيينات) أو يومان (> 5) */}
                        <td>{row.days}</td>

                        <td>{row.periods}</td>

                        <td>{row.assignments}</td>
                      </tr>
                    ))}
                  </tbody>

                  <tfoot>
                    <tr>
                      <td colSpan={4}>الإجمالي</td>
                      <td>{totals.days}</td>
                      <td>{totals.periods}</td>
                      <td>{totals.assignments}</td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </section>

            <footer className="report-footer">
              <span>LectureFlow</span>
              <span>{supervisor.supervisor_name}</span>
            </footer>
          </article>
        )}
      </main>
    </div>
  );
}
