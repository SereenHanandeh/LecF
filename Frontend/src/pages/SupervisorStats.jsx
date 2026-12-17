import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import Sidebar from "../components/Sidebar.jsx";
import {
  getSupervisors,
  getAcceptedSupervisorStats,
  getInitialSupervisorStats,
  setInitialSupervisorStat,
  getPlans,
  getPlan,
  listRooms,
} from "../api.js";
import ExcelJS from "exceljs";

import DutyReports from "../components/Dutyreports.jsx";

import "../assets/Plan.css";

const TabIcons = {
  professors: (
    <svg viewBox="0 0 24 24">
      <path d="M2 9l10-5 10 5-10 5-10-5ZM6 11v6c3 3 9 3 12 0v-6M22 9v7" />
    </svg>
  ),
  studios: (
    <svg viewBox="0 0 24 24">
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 10h18M9 10v10" />
    </svg>
  ),
  stats: (
    <svg viewBox="0 0 24 24">
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </svg>
  ),
  day: (
    <svg viewBox="0 0 24 24">
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M16 2v4M8 2v4M3 9h18" />
    </svg>
  ),
  period: (
    <svg viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  ),
  weekday: (
    <svg viewBox="0 0 24 24">
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M16 2v4M8 2v4M3 9h18M8 14h3" />
    </svg>
  ),
};

const TABS = [
  { key: "stats", label: "الإحصائيات" },
  { key: "studios", label: "إحصائيات الاستديوهات" },
  { key: "professors", label: "إحصائيات الدكاترة" },
  { key: "day", label: "تقرير يوم محدد" },
  { key: "weekday", label: "تقرير حسب اليوم" },
  { key: "period", label: "تقرير حسب الفترة" },
];

const NO_CATEGORY = "بدون فئة";
const INITIAL_DAYS_THRESHOLD = 5;

const Icons = {
  refresh: (
    <svg viewBox="0 0 24 24">
      <path d="M20 11a8 8 0 0 0-14.9-4M4 4v5h5" />
      <path d="M4 13a8 8 0 0 0 14.9 4M20 20v-5h-5" />
    </svg>
  ),
  arrow: (
    <svg viewBox="0 0 24 24">
      <path d="M9 18l6-6-6-6" />
    </svg>
  ),
  print: (
    <svg viewBox="0 0 24 24">
      <path d="M6 9V3h12v6" />
      <rect x="4" y="9" width="16" height="9" rx="2" />
      <path d="M7 14h10v7H7z" />
    </svg>
  ),
};

// =====================================================
// Helpers (نفس المستخدمة سابقًا في صفحة الخطط)
// =====================================================

function toArray(res) {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.supervisors)) return res.supervisors;
  if (Array.isArray(res?.data?.supervisors)) return res.data.supervisors;
  if (Array.isArray(res?.plans)) return res.plans;
  return [];
}

function categoryText(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "object") {
    return categoryText(
      value.name ?? value.name_ar ?? value.label ?? value.title ?? null,
    );
  }
  const text = String(value).trim();
  return text || null;
}

function pickCategory(item) {
  if (!item || typeof item !== "object") return null;

  const knownKeys = [
    "category",
    "category_name",
    "categoryName",
    "supervisor_category",
    "supervisorCategory",
    "category_title",
    "group_name",
    "groupName",
    "group",
    "type",
    "supervisor_type",
    "class",
    "tier",
    "grade",
    "الفئة",
    "فئة",
  ];

  for (const key of knownKeys) {
    const text = categoryText(item[key]);
    if (text) return text;
  }

  for (const [key, value] of Object.entries(item)) {
    if (/id$/i.test(key)) continue;
    if (/categ|group|tier|grade|فئ/i.test(key)) {
      const text = categoryText(value);
      if (text) return text;
    }
  }

  return null;
}

function normalizeName(value) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function categoriesFromPlans(supervisor) {
  const plans = Array.isArray(supervisor?.plans) ? supervisor.plans : [];
  const byCat = new Map();

  plans.forEach((p) => {
    const cat = categoryText(p.category);
    if (!cat) return;
    byCat.set(cat, (byCat.get(cat) || 0) + Number(p.periods || 0));
  });

  return byCat;
}

function formatDate(dateValue) {
  if (!dateValue) return "-";
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return "-";

  return new Intl.DateTimeFormat("ar-SA", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

function countDays(from, to) {
  if (!from || !to) return 0;
  const a = new Date(from);
  const b = new Date(to);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
  return Math.max(0, Math.round((b - a) / 86400000) + 1);
}

function getInitialDays(count) {
  const n = Number(count) || 0;
  if (n <= 0) return 0;
  return n > INITIAL_DAYS_THRESHOLD ? 2 : 1;
}

const WEEKDAYS = [
  { value: 0, label: "الأحد" },
  { value: 1, label: "الاثنين" },
  { value: 2, label: "الثلاثاء" },
  { value: 3, label: "الأربعاء" },
  { value: 4, label: "الخميس" },
  { value: 5, label: "الجمعة" },
  { value: 6, label: "السبت" },
];

// يرجّع YYYY-MM-DD بالتوقيت المحلي
function toDateKey(value) {
  if (!value) return "";
  if (typeof value === "string") {
    const v = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

const PERIOD_WORDS = [
  "الأولى",
  "الثانية",
  "الثالثة",
  "الرابعة",
  "الخامسة",
  "السادسة",
  "السابعة",
  "الثامنة",
  "التاسعة",
  "العاشرة",
];

const PERIOD_STEMS = [
  "اول",
  "ثان",
  "ثالث",
  "رابع",
  "خامس",
  "سادس",
  "سابع",
  "ثامن",
  "تاسع",
  "عاشر",
];

// رقم الفترة (1 = الأولى) أو null إذا لم تُفهم
function periodIndex(value) {
  const text = String(value ?? "")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .trim();

  if (!text) return null;

  // ساعات مثل 08:30 ليست رقم فترة
  if (!text.includes(":")) {
    const num = text.match(/\d+/);
    if (num) return Number(num[0]);
  }

  const norm = text.replace(/[أإآ]/g, "ا").replace(/ة/g, "ه");
  const i = PERIOD_STEMS.findIndex((stem) => norm.includes(stem));
  return i >= 0 ? i + 1 : null;
}

// "فترة 1" / "1" / "الفترة الأولى" -> "الأولى"
function normalizePeriod(value) {
  const idx = periodIndex(value);
  if (idx && idx <= PERIOD_WORDS.length) return PERIOD_WORDS[idx - 1];
  return String(value ?? "").trim();
}

// ترتيب الفترات حسب رقمها
function sortedPeriods(set) {
  return [...set].sort(
    (a, b) => (periodIndex(a) ?? 99) - (periodIndex(b) ?? 99),
  );
}

// 2026-10-11 -> 11/10/2026
function formatDateClear(dateKey) {
  if (!dateKey) return "-";
  const [y, m, d] = dateKey.split("-");
  return `${d}/${m}/${y}`;
}

// 2026-10-11 -> Date (UTC) ليُكتب في الإكسل كتاريخ حقيقي بدون انزياح يوم
function dateKeyToExcelDate(dateKey) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function weekdayOf(dateKey) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, m - 1, d).getDay();
}

function WeekdayReport({ allSupervisors = [], semesterId = null }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [rows, setRows] = useState([]); // { date, supervisorId, supervisor, period, plan }
  const [weekday, setWeekday] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setLoading(true);
        setError("");

        const plansRes = await getPlans(semesterId);
        const plans = toArray(plansRes);

        const results = await Promise.all(
          plans.map((p) => getPlan(p.id).catch(() => null)),
        );

        const collected = [];
        const seen = new Set();

        results.forEach((res, i) => {
          const data = res?.data;
          if (!data || data.status !== "accepted") return;

          const planName =
            data.name ?? plans[i]?.name ?? `خطة #${plans[i]?.id}`;
          const groups = Array.isArray(data.groups) ? data.groups : [];
          const groupsMap = new Map(
            groups.map((g) => [String(g.id ?? g.session_group_id), g]),
          );

          const assignments = Array.isArray(data.assignments)
            ? data.assignments
            : [];

          assignments.forEach((a) => {
            const group = groupsMap.get(
              String(a.session_group_id ?? a.sessionGroupId ?? a.group_id),
            );

            const date = toDateKey(a.date ?? group?.date);
            const supervisor =
              a.supervisor_name ?? a.supervisorName ?? a.supervisor ?? "";
            const supervisorId =
              a.supervisor_id ?? a.supervisorId ?? supervisor;
            const period = normalizePeriod(
              a.period_label ??
                a.period ??
                group?.period_label ??
                group?.period ??
                "",
            );

            if (!date || !supervisor) return;

            const key = `${data.id ?? i}|${date}|${supervisorId}|${period}`;
            if (seen.has(key)) return;
            seen.add(key);

            collected.push({
              date,
              supervisorId: String(supervisorId),
              supervisor,
              period,
              plan: planName,
            });
          });
        });

        if (!cancelled) setRows(collected);
      } catch (err) {
        if (!cancelled) {
          setError(
            err?.response?.data?.error ?? err?.message ?? "تعذر تحميل التقرير.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [semesterId]);

  // الصفوف الخاصة باليوم المختار
  const dayRows = useMemo(
    () => rows.filter((r) => weekdayOf(r.date) === weekday),
    [rows, weekday],
  );

  // تاريخ -> مشرف -> فترات
  const byDate = useMemo(() => {
    const map = new Map();

    dayRows.forEach((r) => {
      if (!map.has(r.date)) map.set(r.date, new Map());
      const sups = map.get(r.date);

      if (!sups.has(r.supervisorId)) {
        sups.set(r.supervisorId, {
          name: r.supervisor,
          periods: new Set(),
          plans: new Set(),
        });
      }

      const entry = sups.get(r.supervisorId);
      if (r.period) entry.periods.add(r.period);
      entry.plans.add(r.plan);
    });

    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, sups]) => ({
        date,
        supervisors: [...sups.values()].sort((a, b) =>
          a.name.localeCompare(b.name, "ar"),
        ),
      }));
  }, [dayRows]);

  // ملخص: كم يوم اشتغل كل مشرف في هذا اليوم من الأسبوع
  const summary = useMemo(() => {
    const map = new Map();

    // الجميع أولًا بقيمة 0
    allSupervisors.forEach((s) => {
      if (!s.name) return;
      map.set(normalizeName(s.name), { name: s.name, days: 0, periods: 0 });
    });

    byDate.forEach(({ supervisors }) => {
      supervisors.forEach((s) => {
        const key = normalizeName(s.name);
        const cur = map.get(key) ?? { name: s.name, days: 0, periods: 0 };
        cur.days += 1;
        cur.periods += s.periods.size;
        map.set(key, cur);
      });
    });

    return [...map.values()].sort(
      (a, b) =>
        b.days - a.days ||
        b.periods - a.periods ||
        a.name.localeCompare(b.name, "ar"),
    );
  }, [byDate, allSupervisors]);

  const label = WEEKDAYS.find((d) => d.value === weekday)?.label;

  const downloadExcel = async () => {
    try {
      if (!byDate.length && !summary.length) {
        alert("لا توجد بيانات لتنزيلها.");
        return;
      }

      const FONT = { name: "Calibri", size: 14, bold: true };
      const SIDE = { style: "thin", color: { argb: "FF000000" } };
      const BORDER = { top: SIDE, bottom: SIDE, left: SIDE, right: SIDE };

      const styleSheet = (sheet, colCount) => {
        sheet.eachRow((row, rowNumber) => {
          row.height = rowNumber === 1 ? 34 : 28;

          for (let c = 1; c <= colCount; c++) {
            const cell = row.getCell(c);
            cell.border = BORDER;
            cell.alignment = {
              vertical: "middle",
              horizontal: "center",
              wrapText: true,
            };

            if (rowNumber === 1) {
              cell.font = { ...FONT, color: { argb: "FFFFFFFF" } };
              cell.fill = {
                type: "pattern",
                pattern: "solid",
                fgColor: { argb: "FF2563EB" },
              };
            } else {
              cell.font = FONT;
            }
          }
        });
      };

      const fitWidths = (sheet, rowsData, columns) => {
        sheet.columns = columns.map((col) => {
          const maxLen = rowsData.reduce(
            (max, row) => Math.max(max, String(row[col.key] ?? "").length),
            col.header.length,
          );

          return {
            ...col,
            width: Math.min(60, Math.max(14, Math.ceil(maxLen * 1.5) + 4)),
          };
        });
      };

      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Lecture Supervisor System";
      workbook.created = new Date();

      // ===== شيت التقرير =====
      const reportColumns = [
        { header: "اليوم", key: "weekday" },
        { header: "التاريخ", key: "date" },
        { header: "المشرف", key: "supervisor" },
        { header: "الفترات", key: "periods" },
      ];

      const reportRows = byDate.flatMap(({ date, supervisors }) =>
        supervisors.map((s) => ({
          weekday: label,
          date: dateKeyToExcelDate(date),
          supervisor: s.name,
          periods: sortedPeriods(s.periods).join("، ") || "-",
        })),
      );

      const reportSheet = workbook.addWorksheet("التقرير", {
        views: [{ rightToLeft: true }],
      });

      fitWidths(reportSheet, reportRows, reportColumns);
      reportSheet.getColumn(2).width = 18;
      reportRows.forEach((row) => reportSheet.addRow(row));
      styleSheet(reportSheet, reportColumns.length);
      // عرض التاريخ بصيغة واضحة
      reportSheet.getColumn(2).eachCell((cell, rowNumber) => {
        if (rowNumber > 1) {
          cell.numFmt = "dd/mm/yyyy";
          cell.alignment = { vertical: "middle", horizontal: "center" };
        }
      });

      // دمج خلايا اليوم والتاريخ للتاريخ المكرر
      let startRow = 2; // الصف الأول للبيانات (الصف 1 هو الهيدر)

      byDate.forEach(({ supervisors }) => {
        const endRow = startRow + supervisors.length - 1;

        if (endRow > startRow) {
          reportSheet.mergeCells(`A${startRow}:A${endRow}`); // اليوم
          reportSheet.mergeCells(`B${startRow}:B${endRow}`); // التاريخ
        }

        startRow = endRow + 1;
      });

      // ===== شيت الملخص =====
      const summaryColumns = [
        { header: "المشرف", key: "name" },
        { header: "عدد الأيام", key: "days" },
        { header: "عدد الفترات", key: "periods" },
      ];

      const summarySheet = workbook.addWorksheet("الملخص", {
        views: [{ rightToLeft: true }],
      });

      fitWidths(summarySheet, summary, summaryColumns);
      summary.forEach((row) => summarySheet.addRow(row));
      styleSheet(summarySheet, summaryColumns.length);

      // ===== تنزيل الملف =====
      const buffer = await workbook.xlsx.writeBuffer();

      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = `تقرير_يوم_${label}.xlsx`;

      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("❌ Weekday Excel error:", err);
      alert("حدث خطأ أثناء إنشاء ملف Excel.");
    }
  };

  return (
    <section className="sup-stats-card">
      <div className="sup-stats-head">
        <div>
          <h2>تقرير حسب اليوم</h2>
          <p>كل تواريخ اليوم المختار في الخطط المقبولة ومن اشتغل فيها.</p>
        </div>

        <div className="sup-stats-chips">
          <div className="sup-chip">
            <span>عدد التواريخ</span>
            <strong>{byDate.length}</strong>
          </div>
          <div className="sup-chip">
            <span>المشرفون</span>
            <strong>{summary.length}</strong>
          </div>
        </div>
      </div>

      <div className="sr-tabs no-print">
        {WEEKDAYS.map((d) => (
          <button
            key={d.value}
            type="button"
            className={`sr-tab ${weekday === d.value ? "active" : ""}`}
            onClick={() => setWeekday(d.value)}
          >
            {d.label}
          </button>
        ))}
      </div>

      {byDate.length > 0 && (
        <div className="sr-excel-bar no-print">
          <button
            type="button"
            className="sr-excel-btn"
            onClick={downloadExcel}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
            </svg>
            <span>تنزيل Excel</span>
          </button>
        </div>
      )}

      {loading && (
        <div className="plans-loading">
          <div className="loading-spinner" />
          <span>جاري تحميل التقرير...</span>
        </div>
      )}

      {!loading && error && (
        <div className="supervisor-stats-empty">{error}</div>
      )}

      {!loading && !error && byDate.length > 0 && (
        <>
          <div className="sup-stats-table-wrap">
            <table className="sup-stats-table">
              <thead>
                <tr>
                  <th>التاريخ</th>
                  <th>المشرف</th>
                  <th>الفترات</th>
                  <th>الخطة</th>
                </tr>
              </thead>

              <tbody>
                {byDate.flatMap(({ date, supervisors }) =>
                  supervisors.map((s, i) => (
                    <tr key={`${date}-${s.name}`}>
                      {i === 0 && (
                        <td rowSpan={supervisors.length}>
                          <strong dir="ltr">{formatDateClear(date)}</strong>
                        </td>
                      )}
                      <td>{s.name}</td>
                      <td>{sortedPeriods(s.periods).join("، ") || "-"}</td>
                      <td>{[...s.plans].join("، ")}</td>
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </div>

          <div className="sup-category-block">
            <div className="sup-category-head">
              <h3>ملخص أيام {label}</h3>
              <span>عدد المرات التي عمل فيها كل مشرف في هذا اليوم</span>
            </div>

            <table className="sup-category-table">
              <thead>
                <tr>
                  <th>المشرف</th>
                  <th>عدد الأيام</th>
                  <th>عدد الفترات</th>
                </tr>
              </thead>
              <tbody>
                {summary.map((s) => (
                  <tr key={s.name}>
                    <td>{s.name}</td>
                    <td>{s.days}</td>
                    <td>{s.periods}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

// =====================================================
// Page
// =====================================================

function StudioStats({ semesterId }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [exporting, setExporting] = useState(false);
  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      setRows([]);
      try {
        const plans = toArray(await getPlans(semesterId)).filter(
          (p) => (p.status ?? p.plan_status) === "accepted",
        );
        const map = new Map();
        const roomKey = (value) =>
          String(value ?? "")
            .trim()
            .replace(/\s+/g, " ")
            .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));
        const ensure = (value) => {
          const name = roomKey(value);
          if (!name || name === "-" || name === "—") return null;
          if (!map.has(name)) map.set(name, new Set());
          return map.get(name);
        };
        if (semesterId === null) {
          const response = await listRooms(true);
          const inventory = Array.isArray(response)
            ? response
            : (response?.data ?? response?.rooms);
          if (!Array.isArray(inventory))
            throw new Error("تعذر قراءة قائمة الاستديوهات.");
          inventory.forEach((r) => {
            if (!["6", "42"].includes(roomKey(r.room_number)))
              ensure(r.room_number);
          });
        }
        // Process in small batches; never silently skip failed plans.
        for (let i = 0; i < plans.length; i += 6) {
          const batch = await Promise.all(
            plans.slice(i, i + 6).map((p) => getPlan(p.id)),
          );
          for (const response of batch) {
            const data = response?.data ?? response;
            if (!Array.isArray(data?.rooms) || !Array.isArray(data?.groups))
              throw new Error("بيانات الاستديوهات أو المحاضرات غير مكتملة.");
            const exact = new Map(),
              defaults = new Map();
            for (const r of data.rooms) {
              const professor = String(r.professor_id ?? "");
              if (!professor) continue;
              const date = toDateKey(r.date),
                period = normalizePeriod(r.period_label);
              const key = JSON.stringify([professor, date, period]);
              if (date && period && !exact.has(key))
                exact.set(key, r.room_number);
              if (!r.date && !defaults.has(professor))
                defaults.set(professor, r.room_number);
            }
            for (const g of data.groups) {
              const date = toDateKey(g.date),
                period = normalizePeriod(g.period_label);
              const professor = String(g.professor_id ?? "");
              if (!date || !period || !professor) continue;
              const key = JSON.stringify([professor, date, period]);
              const room = exact.get(key) ?? defaults.get(professor);
              ensure(room)?.add(JSON.stringify([date, period]));
            }
          }
        }
        if (!cancelled)
          setRows(
            [...map]
              .map(([name, slots]) => ({ name, count: slots.size }))
              .sort(
                (a, b) =>
                  b.count - a.count ||
                  a.name.localeCompare(b.name, "ar", { numeric: true }),
              ),
          );
      } catch (e) {
        if (!cancelled)
          setError(
            e?.response?.data?.error ??
              e.message ??
              "تعذر تحميل إحصائيات الاستديوهات.",
          );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [semesterId, revision]);
  const total = rows.reduce((sum, r) => sum + r.count, 0);
  const max = rows[0]?.count ?? 0,
    min = rows.at(-1)?.count ?? 0;
  async function download() {
    setExporting(true);
    try {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("إحصائيات الاستديوهات", {
        views: [{ rightToLeft: true }],
      });
      ws.columns = [
        { header: "الاستديو", key: "name", width: 30 },
        { header: "عدد مرات الاستخدام", key: "count", width: 24 },
      ];
      rows.forEach((r) => ws.addRow(r));
      ws.addRow({ name: "الإجمالي", count: total });
      ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
      ws.getRow(1).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF2563EB" },
      };
      const url = URL.createObjectURL(
        new Blob([await wb.xlsx.writeBuffer()], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = `إحصائيات_الاستديوهات_${semesterId ?? "الحالي"}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch  {
      alert("تعذر تنزيل Excel.");
    } finally {
      setExporting(false);
    }
  }
  return (
    <section className="sup-stats-card">
      <div className="sup-stats-head">
        <div>
          <h2>إحصائيات الاستديوهات</h2>
          <p>
            عدد الفترات الفريدة لكل استديو في الخطط المقبولة —{" "}
            {semesterId ? "الفصل المؤرشف" : "الفصل الحالي"}
          </p>
        </div>
        <button
          className="refresh-button no-print"
          disabled={loading}
          onClick={() => setRevision((v) => v + 1)}
          title="تحديث"
        >
          {Icons.refresh}
        </button>
      </div>
      {loading ? (
        <div className="plans-loading">جاري تحميل إحصائيات الاستديوهات...</div>
      ) : error ? (
        <div className="plans-error">{error}</div>
      ) : (
        <>
          <div className="sup-stats-chips" style={{ flexWrap: "wrap" }}>
            <div className="sup-chip">
              <span>أكثر استخدامًا (MAX)</span>
              <strong>
                {total
                  ? rows
                      .filter((r) => r.count === max)
                      .map((r) => r.name)
                      .join("، ")
                  : "—"}
              </strong>
              <span>{max} فترة</span>
            </div>
            <div className="sup-chip">
              <span>أقل استخدامًا (MIN)</span>
              <strong>
                {rows.length
                  ? rows
                      .filter((r) => r.count === min)
                      .map((r) => r.name)
                      .join("، ")
                  : "—"}
              </strong>
              <span>{min} فترة</span>
            </div>
            <div className="sup-chip">
              <span>إجمالي الاستخدام</span>
              <strong>{total}</strong>
            </div>
            <div className="sup-chip">
              <span>عدد الاستديوهات</span>
              <strong>{rows.length}</strong>
            </div>
          </div>
          {semesterId !== null && (
            <p className="sup-initial-note">
              الأرشيف يعرض الاستديوهات المستخدمة المحفوظة في الخطط؛ لا يتضمن
              الاستديوهات غير المستخدمة إذا لم تُحفظ قائمتها تاريخيًا.
            </p>
          )}
          {rows.length ? (
            <>
              <div className="sup-print-bar no-print">
                <button
                  className="sr-excel-btn"
                  disabled={exporting}
                  onClick={download}
                >
                  {exporting ? "جاري التنزيل..." : "تنزيل Excel"}
                </button>
                <button
                  className="sup-print-btn"
                  onClick={() => window.print()}
                >
                  طباعة
                </button>
              </div>
              <div className="sup-stats-table-wrap">
                <table className="sup-stats-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>الاستديو</th>
                      <th>عدد مرات الاستخدام</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={r.name}>
                        <td>{i + 1}</td>
                        <td>{r.name}</td>
                        <td>
                          <div className="sup-progress-cell">
                            <span>{r.count}</span>
                            <div className="sup-progress">
                              <div
                                className="sup-progress-fill"
                                style={{
                                  width: `${max ? (r.count / max) * 100 : 0}%`,
                                }}
                              />
                            </div>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={2}>الإجمالي</td>
                      <td>{total}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </>
          ) : (
            <div className="supervisor-stats-empty">
              لا توجد بيانات استديوهات.
            </div>
          )}
        </>
      )}
    </section>
  );
}

function ProfessorStats({ semesterId }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      setRows([]);
      try {
        const plans = toArray(await getPlans(semesterId)).filter(
          (p) => (p.status ?? p.plan_status) === "accepted",
        );
        const map = new Map();
        for (let i = 0; i < plans.length; i += 6) {
          const batch = plans.slice(i, i + 6);
          const results = await Promise.all(batch.map((p) => getPlan(p.id)));
          results.forEach((response, index) => {
            const data = response?.data ?? response;
            if (!Array.isArray(data?.groups))
              throw new Error("بيانات محاضرات الخطة غير مكتملة.");
            for (const g of data.groups) {
              const date = toDateKey(g.date);
              const period = normalizePeriod(g.period_label);
              const name = String(g.professor_name ?? "").trim();
              const id = String(g.professor_id ?? normalizeName(name));
              if (!id || !date || !period) continue;
              if (!map.has(id))
                map.set(id, {
                  id,
                  name: name || `دكتور #${id}`,
                  slots: new Set(),
                  plans: new Set(),
                });
              const entry = map.get(id);
              if (name) entry.name = name;
              entry.slots.add(JSON.stringify([date, period]));
              entry.plans.add(String(batch[index].id));
            }
          });
        }
        if (!cancelled)
          setRows(
            [...map.values()]
              .map((r) => ({
                id: r.id,
                name: r.name,
                count: r.slots.size,
                plans: r.plans.size,
              }))
              .sort(
                (a, b) =>
                  b.count - a.count || a.name.localeCompare(b.name, "ar"),
              ),
          );
      } catch (e) {
        if (!cancelled)
          setError(
            e?.response?.data?.error ??
              e.message ??
              "تعذر تحميل إحصائيات الدكاترة.",
          );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [semesterId, revision]);

  const total = rows.reduce((sum, r) => sum + r.count, 0);
  const max = rows[0]?.count ?? 0,
    min = rows.at(-1)?.count ?? 0;
  async function download() {
    setExporting(true);
    try {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("إحصائيات الدكاترة", {
        views: [{ rightToLeft: true }],
      });
      ws.columns = [
        { header: "الدكتور", key: "name", width: 36 },
        { header: "عدد الفترات", key: "count", width: 20 },
        { header: "عدد الخطط", key: "plans", width: 20 },
      ];
      rows.forEach((r) => ws.addRow(r));
      ws.addRow({ name: "الإجمالي", count: total });
      ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
      ws.getRow(1).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF2563EB" },
      };
      const url = URL.createObjectURL(
        new Blob([await wb.xlsx.writeBuffer()], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = `إحصائيات_الدكاترة_${semesterId ?? "الحالي"}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      alert("تعذر تنزيل Excel.");
    } finally {
      setExporting(false);
    }
  }
  return (
    <section className="sup-stats-card">
      <div className="sup-stats-head">
        <div>
          <h2>إحصائيات الدكاترة</h2>
          <p>
            فترات التدريس الفريدة في الخطط المقبولة —{" "}
            {semesterId ? "الفصل المؤرشف" : "الفصل الحالي"}
          </p>
        </div>
        <button
          className="refresh-button no-print"
          disabled={loading}
          onClick={() => setRevision((v) => v + 1)}
          title="تحديث"
        >
          {Icons.refresh}
        </button>
      </div>
      {loading ? (
        <div className="plans-loading">جاري تحميل إحصائيات الدكاترة...</div>
      ) : error ? (
        <div className="plans-error">{error}</div>
      ) : (
        <>
          <div className="sup-stats-chips" style={{ flexWrap: "wrap" }}>
            <div className="sup-chip">
              <span>أكثر دكتور أعطى (MAX)</span>
              <strong>
                {rows.length
                  ? rows
                      .filter((r) => r.count === max)
                      .map((r) => r.name)
                      .join("، ")
                  : "—"}
              </strong>
              <span>{max} فترة</span>
            </div>
            <div className="sup-chip">
              <span>أقل دكتور أعطى (MIN)</span>
              <strong>
                {rows.length
                  ? rows
                      .filter((r) => r.count === min)
                      .map((r) => r.name)
                      .join("، ")
                  : "—"}
              </strong>
              <span>{min} فترة</span>
            </div>
            <div className="sup-chip">
              <span>إجمالي الفترات</span>
              <strong>{total}</strong>
            </div>
            <div className="sup-chip">
              <span>عدد الدكاترة</span>
              <strong>{rows.length}</strong>
            </div>
          </div>
          <p className="sup-initial-note">
            يشمل التقرير الدكاترة الموجودين في محاضرات الخطط المقبولة فقط. يُحسب
            لكل دكتور التاريخ والفترة مرة واحدة مهما تكررت الشعب أو المشرفون.
          </p>
          {rows.length ? (
            <>
              <div className="sup-print-bar no-print">
                <button
                  className="sr-excel-btn"
                  disabled={exporting}
                  onClick={download}
                >
                  {exporting ? "جاري التنزيل..." : "تنزيل Excel"}
                </button>
                <button
                  className="sup-print-btn"
                  onClick={() => window.print()}
                >
                  طباعة
                </button>
              </div>
              <div className="sup-stats-table-wrap">
                <table className="sup-stats-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>الدكتور</th>
                      <th>عدد الفترات</th>
                      <th>عدد الخطط</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={r.id}>
                        <td>{i + 1}</td>
                        <td>{r.name}</td>
                        <td>
                          <div className="sup-progress-cell">
                            <span>{r.count}</span>
                            <div className="sup-progress">
                              <div
                                className="sup-progress-fill"
                                style={{
                                  width: `${max ? (r.count / max) * 100 : 0}%`,
                                }}
                              />
                            </div>
                          </div>
                        </td>
                        <td>{r.plans}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={2}>الإجمالي</td>
                      <td>{total}</td>
                      <td>—</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </>
          ) : (
            <div className="supervisor-stats-empty">
              لا توجد بيانات دكاترة في الخطط المقبولة.
            </div>
          )}
        </>
      )}
    </section>
  );
}

export default function SupervisorStats() {
  const navigate = useNavigate();

  const [searchParams] = useSearchParams();

  const semesterId = searchParams.get("semesterId");

  const isArchive = semesterId !== null;
  const [tab, setTab] = useState("stats");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [supervisorStats, setSupervisorStats] = useState([]);
  const [supervisorsList, setSupervisorsList] = useState([]);
  const [initialStats, setInitialStats] = useState([]);

  const [editingInitialId, setEditingInitialId] = useState(null);
  const [editingInitialValue, setEditingInitialValue] = useState("");
  const [savingInitialId, setSavingInitialId] = useState(null);

  const skipInitialSaveRef = useRef(false);

  // ===================================================
  // Load
  // ===================================================

  async function loadData(showRefresh = false) {
    try {
      if (showRefresh) setRefreshing(true);
      else setLoading(true);

      setError("");

      const statsResponse = await getAcceptedSupervisorStats(semesterId);
      let initialResponse = { data: [] };
      try {
        initialResponse = await getInitialSupervisorStats(semesterId);
      } catch (e) {
        console.error("⚠️ Failed to load initial stats (plan 0):", e);
      }

      let supervisorsResponse = { data: [] };
      try {
        supervisorsResponse = await getSupervisors(semesterId);
      } catch (e) {
        console.error("⚠️ Failed to load supervisors (categories):", e);
      }

      setSupervisorStats(toArray(statsResponse));
      setInitialStats(toArray(initialResponse));
      setSupervisorsList(toArray(supervisorsResponse));
    } catch (err) {
      console.error("🔴 ERROR LOADING STATS:", err);

      setError(
        err?.response?.data?.error ??
          err?.response?.data?.message ??
          err?.message ??
          "تعذر تحميل الإحصائيات.",
      );

      setSupervisorStats([]);
      setInitialStats([]);
      setSupervisorsList([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [semesterId]);

  // ===================================================
  // Categories
  // ===================================================

  const categoryBySupervisor = useMemo(() => {
    const byId = new Map();
    const byName = new Map();

    supervisorsList.forEach((item) => {
      const category = pickCategory(item);
      if (!category) return;

      const id = item.id ?? item.supervisor_id;
      if (id !== undefined && id !== null) byId.set(String(id), category);

      const name = normalizeName(
        item.name ?? item.supervisor_name ?? item.full_name,
      );
      if (name) byName.set(name, category);
    });

    return { byId, byName };
  }, [supervisorsList]);

  // ===================================================
  // Merged stats
  // ===================================================

  const mergedSupervisorStats = useMemo(() => {
    const map = new Map();

    supervisorStats.forEach((supervisor) => {
      map.set(String(supervisor.supervisor_id), {
        ...supervisor,
        initial_count: 0,
      });
    });

    initialStats.forEach((item) => {
      const key = String(item.supervisor_id);
      const initial = Number(item.initial_count || 0);
      const existing = map.get(key);

      if (existing) {
        existing.initial_count = initial;

        if (!pickCategory(existing) && pickCategory(item)) {
          existing.category = pickCategory(item);
        }
        return;
      }

      map.set(key, {
        supervisor_id: item.supervisor_id,
        supervisor_name: item.supervisor_name,
        category: pickCategory(item),
        total_periods: 0,
        total_assignments: 0,
        accepted_plans: 0,
        plans: [],
        initial_count: initial,
      });
    });

    if (!isArchive) {
      supervisorsList
        .filter((s) => s.active === true)
        .forEach((s) => {
          const key = String(s.id);
          if (!map.has(key))
            map.set(key, {
              supervisor_id: s.id,
              supervisor_name: s.name,
              total_periods: 0,
              total_assignments: 0,
              accepted_plans: 0,
              plans: [],
              initial_count: 0,
            });
        });
    }
    return [...map.values()]
      .map((supervisor) => {
        const initial = Number(supervisor.initial_count || 0);

        const planCategories = categoriesFromPlans(supervisor);
        const categoryList = [...planCategories.keys()];

        const category =
          categoryList.length > 0
            ? categoryList.join("، ")
            : (pickCategory(supervisor) ??
              categoryBySupervisor.byId.get(String(supervisor.supervisor_id)) ??
              categoryBySupervisor.byName.get(
                normalizeName(supervisor.supervisor_name),
              ) ??
              NO_CATEGORY);

        const planDays = (
          Array.isArray(supervisor.plans) ? supervisor.plans : []
        ).reduce((sum, p) => sum + countDays(p.date_from, p.date_to), 0);

        return {
          ...supervisor,
          category,
          planCategories,
          initial_count: initial,
          grand_periods: Number(supervisor.total_periods || 0) + initial,
          grand_assignments:
            Number(supervisor.total_assignments || 0) + initial,
          grand_days: planDays + getInitialDays(initial),
        };
      })
      .sort((a, b) => {
        if (b.grand_periods !== a.grand_periods) {
          return b.grand_periods - a.grand_periods;
        }
        return String(a.supervisor_name || "").localeCompare(
          String(b.supervisor_name || ""),
          "ar",
        );
      });
  }, [
    supervisorStats,
    initialStats,
    categoryBySupervisor,
    supervisorsList,
    isArchive,
  ]);

  const statsSummary = useMemo(() => {
    const counts = mergedSupervisorStats.map((s) =>
      Number(s.grand_periods || 0),
    );

    const max = counts.length ? Math.max(...counts) : 0;
    const min = counts.length ? Math.min(...counts) : 0;

    return {
      supervisors: mergedSupervisorStats.length,
      totalPeriods: counts.reduce((sum, n) => sum + n, 0),
      max,
      difference: max - min,
    };
  }, [mergedSupervisorStats]);

  // ===================================================
  // Category stats
  // ===================================================

  const categoryStats = useMemo(() => {
    const map = new Map();

    initialStats.forEach((item) => {
      const n = Number(item.initial_count || 0);
      if (!n) return;

      const key = "متطلبات";
      const current = map.get(key) ?? {
        category: key,
        supervisorIds: new Set(),
        periods: 0,
        assignments: 0,
      };

      current.supervisorIds.add(String(item.supervisor_id));
      current.periods += n;
      current.assignments += n;
      map.set(key, current);
    });

    mergedSupervisorStats.forEach((supervisor) => {
      (Array.isArray(supervisor.plans) ? supervisor.plans : []).forEach((p) => {
        const key = categoryText(p.category) || NO_CATEGORY;

        const current = map.get(key) ?? {
          category: key,
          supervisorIds: new Set(),
          periods: 0,
          assignments: 0,
        };

        current.supervisorIds.add(String(supervisor.supervisor_id));
        current.periods += Number(p.periods || 0);
        current.assignments += Number(p.assignments || 0);
        map.set(key, current);
      });
    });

    return [...map.values()]
      .map((c) => ({
        category: c.category,
        supervisorIds: c.supervisorIds,
        supervisors: c.supervisorIds.size,
        periods: c.periods,
        assignments: c.assignments,
      }))
      .sort((a, b) => {
        if (b.assignments !== a.assignments) {
          return b.assignments - a.assignments;
        }
        return String(a.category).localeCompare(String(b.category), "ar");
      });
  }, [initialStats, mergedSupervisorStats]);

  const categoryTotals = useMemo(
    () => ({
      supervisors: new Set(categoryStats.flatMap((c) => [...c.supervisorIds]))
        .size,
      periods: categoryStats.reduce((sum, c) => sum + c.periods, 0),
      assignments: categoryStats.reduce((sum, c) => sum + c.assignments, 0),
    }),
    [categoryStats],
  );

  const printedAt = useMemo(() => formatDate(new Date()), []);

  // ===================================================
  // Initial value edit
  // ===================================================

  function startInitialEdit(supervisor) {
    if (isArchive) return;
    skipInitialSaveRef.current = false;
    setEditingInitialId(String(supervisor.supervisor_id));
    setEditingInitialValue(String(supervisor.initial_count ?? 0));
  }

  function cancelInitialEdit() {
    skipInitialSaveRef.current = true;
    setEditingInitialId(null);
    setEditingInitialValue("");
  }

  async function saveInitialEdit(supervisor) {
    if (skipInitialSaveRef.current) {
      skipInitialSaveRef.current = false;
      return;
    }

    const value = Number(editingInitialValue);
    setEditingInitialId(null);

    if (!Number.isInteger(value) || value < 0) {
      alert("أدخلي رقمًا صحيحًا أكبر من أو يساوي 0.");
      return;
    }

    if (value === Number(supervisor.initial_count || 0)) return;

    try {
      setSavingInitialId(String(supervisor.supervisor_id));
      if (isArchive) {
        alert("لا يمكن تعديل رصيد فصل مؤرشف.");
        return;
      }

      await setInitialSupervisorStat(
        supervisor.supervisor_id,
        value,
        semesterId,
      );

      setInitialStats((current) => {
        const exists = current.some(
          (item) =>
            String(item.supervisor_id) === String(supervisor.supervisor_id),
        );

        if (exists) {
          return current.map((item) =>
            String(item.supervisor_id) === String(supervisor.supervisor_id)
              ? { ...item, initial_count: value }
              : item,
          );
        }

        return [
          ...current,
          {
            supervisor_id: supervisor.supervisor_id,
            supervisor_name: supervisor.supervisor_name,
            initial_count: value,
          },
        ];
      });
    } catch (err) {
      console.error("🔴 SAVE INITIAL STAT ERROR:", err);

      alert(
        err?.response?.data?.error ??
          err?.response?.data?.message ??
          err?.message ??
          "تعذر حفظ القيمة الابتدائية.",
      );
    } finally {
      setSavingInitialId(null);
    }
  }

  function openSupervisorReport(supervisorId) {
    navigate(
      `/supervisor-report/${supervisorId}${
        semesterId ? `?semesterId=${semesterId}` : ""
      }`,
    );
  }

  const downloadStatsExcel = async () => {
    try {
      if (!mergedSupervisorStats.length) {
        alert("لا توجد بيانات لتنزيلها.");
        return;
      }

      const FONT = { name: "Calibri", size: 14, bold: true };
      const SIDE = { style: "thin", color: { argb: "FF000000" } };
      const BORDER = { top: SIDE, bottom: SIDE, left: SIDE, right: SIDE };

      const styleSheet = (sheet, colCount) => {
        sheet.eachRow((row, rowNumber) => {
          row.height = rowNumber === 1 ? 34 : 28;
          for (let c = 1; c <= colCount; c++) {
            const cell = row.getCell(c);
            cell.border = BORDER;
            cell.alignment = {
              vertical: "middle",
              horizontal: "center",
              wrapText: true,
            };
            if (rowNumber === 1) {
              cell.font = { ...FONT, color: { argb: "FFFFFFFF" } };
              cell.fill = {
                type: "pattern",
                pattern: "solid",
                fgColor: { argb: "FF2563EB" },
              };
            } else {
              cell.font = FONT;
            }
          }
        });
      };

      const fitWidths = (sheet, rowsData, columns) => {
        sheet.columns = columns.map((col) => {
          const maxLen = rowsData.reduce(
            (max, row) => Math.max(max, String(row[col.key] ?? "").length),
            col.header.length,
          );
          return {
            ...col,
            width: Math.min(60, Math.max(14, Math.ceil(maxLen * 1.5) + 4)),
          };
        });
      };

      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Lecture Supervisor System";
      workbook.created = new Date();

      // ===== شيت المشرفين =====
      const statsColumns = [
        { header: "#", key: "rank" },
        { header: "المشرف", key: "name" },
        { header: "الفئة", key: "category" },
        { header: "الفترات", key: "periods" },
        { header: "الأيام", key: "days" },
        { header: "خطة 0", key: "initial" },
        { header: "التعيينات", key: "assignments" },
        { header: "الخطط", key: "plans" },
      ];

      const statsRows = mergedSupervisorStats.map((s, i) => ({
        rank: i + 1,
        name: s.supervisor_name || "غير معروف",
        category: s.planCategories?.size
          ? [...s.planCategories.entries()]
              .map(([cat, n]) => `${cat} (${n})`)
              .join("، ")
          : s.category,
        periods: Number(s.grand_periods || 0),
        days: Number(s.grand_days || 0),
        initial: Number(s.initial_count || 0),
        assignments: Number(s.grand_assignments || 0),
        plans: Number(s.accepted_plans || 0),
      }));

      const statsSheet = workbook.addWorksheet("الإحصائيات", {
        views: [{ rightToLeft: true }],
      });
      fitWidths(statsSheet, statsRows, statsColumns);
      statsRows.forEach((row) => statsSheet.addRow(row));
      styleSheet(statsSheet, statsColumns.length);

      // ===== شيت الفئات =====
      if (categoryStats.length > 0) {
        const catColumns = [
          { header: "الفئة", key: "category" },
          { header: "عدد المشرفين", key: "supervisors" },
          { header: "الفترات", key: "periods" },
          { header: "التعيينات", key: "assignments" },
          { header: "النسبة", key: "percent" },
        ];

        const catRows = categoryStats.map((c) => ({
          category: c.category,
          supervisors: c.supervisors,
          periods: c.periods,
          assignments: c.assignments,
          percent: categoryTotals.periods
            ? `${Math.round((c.periods / categoryTotals.periods) * 100)}%`
            : "0%",
        }));

        catRows.push({
          category: "الإجمالي",
          supervisors: categoryTotals.supervisors,
          periods: categoryTotals.periods,
          assignments: categoryTotals.assignments,
          percent: "",
        });

        const catSheet = workbook.addWorksheet("حسب الفئة", {
          views: [{ rightToLeft: true }],
        });
        fitWidths(catSheet, catRows, catColumns);
        catRows.forEach((row) => catSheet.addRow(row));
        styleSheet(catSheet, catColumns.length);
      }

      // ===== تنزيل =====
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "إحصائيات_المشرفين.xlsx";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("❌ Stats Excel error:", err);
      alert("حدث خطأ أثناء إنشاء ملف Excel.");
    }
  };

  // ===================================================
  // Render
  // ===================================================

  return (
    <div className="plans-layout sr-root" dir="rtl">
      <Sidebar />

      <main className="plans-main">
        <header className="plans-header">
          <div>
            <div className="plans-breadcrumb">
              LectureFlow
              <span>/</span>
              إحصائيات المشرفين
            </div>

            <h1>إحصائيات المشرفين</h1>

            <p>إجمالي الفترات والأيام والتعيينات لكل مشرف في الخطط المقبولة.</p>
          </div>

          <button
            className="refresh-button"
            onClick={() => loadData(true)}
            disabled={refreshing}
            title="تحديث"
          >
            <span className={refreshing ? "refresh-spinning" : ""}>
              {Icons.refresh}
            </span>
          </button>
        </header>

        <div className="sr-tabs no-print">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              className={`sr-tab ${tab === t.key ? "active" : ""}`}
              onClick={() => setTab(t.key)}
            >
              {TabIcons[t.key]}
              {t.label}
            </button>
          ))}
        </div>

        {tab === "studios" && <StudioStats semesterId={semesterId} />}
        {tab === "professors" && <ProfessorStats semesterId={semesterId} />}

        {(tab === "day" || tab === "period") && (
          <section className="sr-panel">
            <DutyReports
              key={`${tab}-${semesterId ?? "active"}`}
              mode={tab}
              semesterId={semesterId}
            />{" "}
          </section>
        )}

        {tab === "weekday" && (
          <WeekdayReport
            semesterId={semesterId}
            allSupervisors={mergedSupervisorStats.map((s) => ({
              id: String(s.supervisor_id),
              name: s.supervisor_name,
            }))}
          />
        )}

        {tab === "stats" && loading && (
          <section className="plans-table-card">
            <div className="plans-loading">
              <div className="loading-spinner" />
              <span>جاري تحميل الإحصائيات...</span>
            </div>
          </section>
        )}

        {tab === "stats" && !loading && error && (
          <section className="plans-table-card">
            <div className="plans-error">
              <div className="error-symbol">!</div>
              <div>
                <strong>حدث خطأ أثناء تحميل الإحصائيات</strong>
                <span>{error}</span>
              </div>
              <button onClick={() => loadData()}>إعادة المحاولة</button>
            </div>
          </section>
        )}

        {tab === "stats" && !loading && !error && (
          <section className="sup-stats-card">
            <div className="print-only sup-print-title">
              <h2>تقرير إحصائيات المشرفين — LectureFlow</h2>
              <span>تاريخ الطباعة: {printedAt}</span>
            </div>

            <div className="sup-stats-head">
              <div>
                <h2>إحصائيات المشرفين</h2>
                <p>شاملةً رصيده الابتدائي (خطة 0). اضغط على الاسم لعرض خططه.</p>
              </div>

              {mergedSupervisorStats.length > 0 && (
                <div className="sup-stats-chips">
                  <div className="sup-chip">
                    <span>المشرفون</span>
                    <strong>{statsSummary.supervisors}</strong>
                  </div>
                  <div className="sup-chip">
                    <span>إجمالي الفترات</span>
                    <strong>{statsSummary.totalPeriods}</strong>
                  </div>
                  <div className="sup-chip">
                    <span>فرق التوزيع</span>
                    <strong>{statsSummary.difference}</strong>
                  </div>
                </div>
              )}
            </div>

            {mergedSupervisorStats.length > 0 && (
              <div className="sup-print-bar no-print">
                <button
                  type="button"
                  className="sup-print-btn"
                  onClick={() => window.print()}
                  title="طباعة كل الإحصائيات"
                >
                  <span className="sup-print-icon">{Icons.print}</span>
                  طباعة الإحصائيات
                </button>

                <button
                  type="button"
                  className="sr-excel-btn"
                  onClick={downloadStatsExcel}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                  </svg>
                  <span>تنزيل Excel</span>
                </button>
              </div>
            )}

            {mergedSupervisorStats.length === 0 ? (
              <div className="supervisor-stats-empty">
                لا توجد بيانات إحصائية للخطط المقبولة.
              </div>
            ) : (
              <div className="sup-stats-table-wrap">
                <table className="sup-stats-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>المشرف</th>
                      <th>الفئة</th>
                      <th>الفترات</th>
                      <th>خطة 0</th>
                      <th>التعيينات</th>
                      <th>الخطط</th>
                    </tr>
                  </thead>

                  <tbody>
                    {mergedSupervisorStats.map((supervisor, index) => {
                      const id = supervisor.supervisor_id;
                      const periods = Number(supervisor.grand_periods || 0);
                      const initial = Number(supervisor.initial_count || 0);
                      const percent = statsSummary.max
                        ? Math.round((periods / statsSummary.max) * 100)
                        : 0;

                      const isEditingInitial = editingInitialId === String(id);
                      const isSavingInitial = savingInitialId === String(id);

                      return (
                        <tr className="sup-row" key={id}>
                          <td>
                            <span
                              className={`sup-rank rank-${index < 3 ? index + 1 : "n"}`}
                            >
                              {index + 1}
                            </span>
                          </td>

                          <td>
                            <button
                              type="button"
                              className="sup-name-btn no-print"
                              onClick={() => openSupervisorReport(id)}
                              title="عرض تقرير المشرف"
                            >
                              <span className="sup-avatar">
                                {String(
                                  supervisor.supervisor_name || "?",
                                ).charAt(0)}
                              </span>

                              <span className="sup-name">
                                {supervisor.supervisor_name || "غير معروف"}
                              </span>

                              <span className="sup-chevron">{Icons.arrow}</span>
                            </button>

                            <span className="print-only sup-print-name">
                              {supervisor.supervisor_name || "غير معروف"}
                            </span>
                          </td>

                          <td>
                            <span className="sup-category">
                              {supervisor.planCategories?.size
                                ? [...supervisor.planCategories.entries()]
                                    .map(([cat, n]) => `${cat} (${n})`)
                                    .join("، ")
                                : supervisor.category}
                            </span>
                          </td>

                          <td>
                            <div className="sup-progress-cell">
                              <span className="stats-period-count">
                                {periods}
                              </span>

                              <div className="sup-progress">
                                <div
                                  className="sup-progress-fill"
                                  style={{ width: `${percent}%` }}
                                />
                              </div>
                            </div>
                          </td>

                          <td
                            className={
                              isSavingInitial ? "sup-initial-saving" : ""
                            }
                          >
                            <span className="print-only sup-print-initial">
                              {initial}
                            </span>

                            {isEditingInitial ? (
                              <input
                                className="sup-initial-input no-print"
                                type="number"
                                min="0"
                                step="1"
                                autoFocus
                                value={editingInitialValue}
                                onChange={(e) =>
                                  setEditingInitialValue(e.target.value)
                                }
                                onBlur={() => saveInitialEdit(supervisor)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") e.currentTarget.blur();
                                  if (e.key === "Escape") cancelInitialEdit();
                                }}
                              />
                            ) : (
                              <button
                                type="button"
                                className="sup-initial-badge no-print"
                                disabled={isArchive}
                                onClick={() => startInitialEdit(supervisor)}
                                title="تعديل الرصيد الابتدائي (خطة 0)"
                              >
                                {initial}
                              </button>
                            )}
                          </td>

                          <td>{Number(supervisor.grand_assignments || 0)}</td>

                          <td>
                            <span className="sup-plans-count">
                              {Number(supervisor.accepted_plans || 0)}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {categoryStats.length > 0 && (
              <div className="sup-category-block">
                <div className="sup-category-head">
                  <h3>التعيينات حسب الفئة</h3>
                  <span>توزيع الفترات على فئات الخطط</span>
                </div>

                <table className="sup-category-table">
                  <thead>
                    <tr>
                      <th>الفئة</th>
                      <th>عدد المشرفين</th>
                      <th>الفترات</th>
                      <th>التعيينات</th>
                      <th className="sup-category-bar">النسبة</th>
                    </tr>
                  </thead>

                  <tbody>
                    {categoryStats.map((item) => {
                      const percent = categoryTotals.periods
                        ? Math.round(
                            (item.periods / categoryTotals.periods) * 100,
                          )
                        : 0;

                      return (
                        <tr key={item.category}>
                          <td>
                            <span
                              className={`sup-cat-badge ${
                                item.category === NO_CATEGORY
                                  ? "no-category"
                                  : ""
                              }`}
                            >
                              {item.category}
                            </span>
                          </td>
                          <td>{item.supervisors}</td>
                          <td>{item.periods}</td>
                          <td>{item.assignments}</td>
                          <td className="sup-category-bar">
                            <div className="sup-cat-progress">
                              <div
                                className="sup-cat-progress-fill"
                                style={{ width: `${percent}%` }}
                              />
                              <span>{percent}%</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>

                  <tfoot>
                    <tr>
                      <td>الإجمالي</td>
                      <td>{categoryTotals.supervisors}</td>
                      <td>{categoryTotals.periods}</td>
                      <td>{categoryTotals.assignments}</td>
                      <td className="sup-category-bar" />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}

            <p className="sup-initial-note">
              خطة 0 = رصيد ابتدائي (من جدول المتطلبات السابق) يُضاف إلى الفترات
              والتعيينات معًا، ويُحسب في الأيام: يوم واحد لـ 5 تعيينات أو أقل،
              ويومان لأكثر من 5. اضغطي على الرقم لتعديله.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
