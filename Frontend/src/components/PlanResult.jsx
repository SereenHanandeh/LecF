import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useLocation, useNavigate, useParams } from "react-router-dom";

import ExcelJS from "exceljs";

import "../assets/planResult.css";

import {
  getPlan,
  listSupervisors,
  moveAssignment,
  updatePlanStatus,
  updateProfessorRoom,
  updateSessionGroup,
  listRooms,
  deleteAssignments,
  moveAssignmentsToPlan,
  getPlans,
} from "../api.js";

// =====================================================
// Date Helper
// =====================================================

const formatDate = (value) => {
  if (!value) return "-";

  // إذا كانت القيمة أصلًا بصيغة YYYY-MM-DD
  if (typeof value === "string") {
    const trimmed = value.trim();

    const dateOnlyMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);

    if (dateOnlyMatch) {
      return `${dateOnlyMatch[3]}/${dateOnlyMatch[2]}/${dateOnlyMatch[1]}`;
    }

    // DD/MM/YYYY
    const slashMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);

    if (slashMatch) {
      return `${String(slashMatch[1]).padStart(2, "0")}/${String(
        slashMatch[2],
      ).padStart(2, "0")}/${slashMatch[3]}`;
    }
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();

  return `${day}/${month}/${year}`;
};

const getRoomNumber = (assignment) =>
  assignment.room_number ?? assignment.roomNumber ?? "-";

// =====================================================
// Date Value Helper
// =====================================================

const getDateValue = (dateValue) => {
  if (dateValue === null || dateValue === undefined || dateValue === "") {
    return "";
  }

  // Date object
  if (dateValue instanceof Date) {
    if (Number.isNaN(dateValue.getTime())) {
      return "";
    }

    const year = dateValue.getFullYear();
    const month = String(dateValue.getMonth() + 1).padStart(2, "0");
    const day = String(dateValue.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  if (typeof dateValue === "string") {
    const value = dateValue.trim();

    if (!value) {
      return "";
    }

    // YYYY-MM-DD
    const dateOnlyMatch = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);

    if (dateOnlyMatch) {
      return `${dateOnlyMatch[1]}-${dateOnlyMatch[2]}-${dateOnlyMatch[3]}`;
    }

    // DD/MM/YYYY
    const slashMatch = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);

    if (slashMatch) {
      const day = String(slashMatch[1]).padStart(2, "0");
      const month = String(slashMatch[2]).padStart(2, "0");
      const year = slashMatch[3];

      return `${year}-${month}-${day}`;
    }

    // ISO timestamp
    const isoMatch = value.match(/^(\d{4})-(\d{2})-(\d{2})T/);

    if (isoMatch) {
      const parsed = new Date(value);

      if (!Number.isNaN(parsed.getTime())) {
        const year = parsed.getFullYear();
        const month = String(parsed.getMonth() + 1).padStart(2, "0");
        const day = String(parsed.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
      }

      return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
    }

    const parsed = new Date(value);

    if (!Number.isNaN(parsed.getTime())) {
      const year = parsed.getFullYear();
      const month = String(parsed.getMonth() + 1).padStart(2, "0");
      const day = String(parsed.getDate()).padStart(2, "0");

      return `${year}-${month}-${day}`;
    }

    return value;
  }

  return "";
};

const getPlanDateRange = (data) => {
  const dates = [
    ...new Set(data.map((item) => getDateValue(item.date)).filter(Boolean)),
  ].sort();

  if (!dates.length) return "";

  const toFileFormat = (d) => d.split("-").reverse().join("-"); // YYYY-MM-DD -> DD-MM-YYYY

  const first = toFileFormat(dates[0]);
  const last = toFileFormat(dates[dates.length - 1]);

  return first === last ? first : `${first}_الى_${last}`;
};

const getPhone = (assignment) =>
  assignment.professor_phone ??
  assignment.professorPhone ??
  assignment.phone ??
  "-";

const getProfessorKey = (a) =>
  String(a.professor_id ?? a.professorId ?? getProfessorName(a));
// =====================================================
// Time Helpers
// =====================================================

const getTimeFrom = (assignment) =>
  assignment.time_from ??
  assignment.timeFrom ??
  assignment.from ??
  assignment.start_time ??
  assignment.startTime ??
  "-";

const getTimeTo = (assignment) =>
  assignment.time_to ??
  assignment.timeTo ??
  assignment.to ??
  assignment.end_time ??
  assignment.endTime ??
  "-";

const formatTime = (value) => {
  if (value === null || value === undefined || value === "") {
    return "-";
  }

  return String(value);
};

// period اختياري: إذا الوقت بدون علامة نستخدم الفترة لتحديد AM/PM
const parseTimeParts = (value) => {
  if (value === null || value === undefined || value === "") return null;

  const match = String(value)
    .trim()
    .match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp]\.?[Mm]\.?|ص|م)?$/);

  if (!match) return null;

  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const marker = (match[3] || "").toLowerCase().replace(/\./g, "");

  let meridiem;
  if (marker === "am" || marker === "ص") meridiem = "AM";
  else if (marker === "pm" || marker === "م") meridiem = "PM";
  else meridiem = hour >= 12 ? "PM" : "AM";
  return { hour, minute, meridiem };
};

const formatTime12Hour = (value, period) => {
  if (value === null || value === undefined || value === "") return "-";

  const parts = parseTimeParts(value, period);
  if (!parts) return String(value);

  const hour12 = parts.hour % 12 === 0 ? 12 : parts.hour % 12;

  return `${String(hour12).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")} ${parts.meridiem}`;
};

const timeToMinutes = (value, period) => {
  const parts = parseTimeParts(value, period);
  if (!parts) return Number.MAX_SAFE_INTEGER;

  let hour = parts.hour % 12;
  if (parts.meridiem === "PM") hour += 12;

  return hour * 60 + parts.minute;
};

// =====================================================
// Assignment Helpers
// =====================================================

const getSessionGroupId = (assignment) =>
  assignment.session_group_id ??
  assignment.sessionGroupId ??
  assignment.group_id ??
  assignment.groupId ??
  null;

const getSupervisorId = (assignment) => {
  return (
    assignment?.supervisor_id ??
    assignment?.supervisorId ??
    assignment?.supervisor?.id ??
    assignment?.supervisorId?.id ??
    null
  );
};

const getSupervisorName = (assignment) =>
  assignment.supervisor_name ??
  assignment.supervisorName ??
  assignment.supervisor ??
  assignment.name ??
  "-";

const getProfessorName = (assignment) =>
  assignment.professor_name ??
  assignment.professorName ??
  assignment.professor ??
  "-";

const getCourseName = (assignment) => {
  const value =
    assignment?.course_name ??
    assignment?.courseName ??
    assignment?.course ??
    assignment?.course_desc ??
    assignment?.["اسم المقرر"] ??
    assignment?.["المادة"];

  if (value === null || value === undefined || value === "") {
    return "-";
  }

  // إذا كانت قيمة الكورس Object
  if (typeof value === "object") {
    return (
      value.name ??
      value.course_name ??
      value.courseName ??
      value.label ??
      value.text ??
      value.description ??
      "-"
    );
  }

  return String(value);
};

const getPeriod = (assignment) =>
  assignment.period_label ?? assignment.period ?? "-";

// القيم القابلة للتعديل لصف واحد
const getEditableValues = (a) => {
  const clean = (v) =>
    v === "-" || v === null || v === undefined ? "" : String(v);

  return {
    crn: clean(a.crn),
    courseName: clean(getCourseName(a)),
    professorName: clean(getProfessorName(a)),
    phone: clean(getPhone(a)),
    date: getDateValue(a.date),
    period: clean(getPeriod(a)),
    timeFrom: clean(getTimeFrom(a)),
    timeTo: clean(getTimeTo(a)),
  };
};

// =====================================================
// Period Colors (Excel)
// =====================================================

const PERIOD_COLORS = [
  "FFDBEAFE", // أزرق فاتح
  "FFDCFCE7", // أخضر فاتح
  "FFFEF9C3", // أصفر فاتح
  "FFFCE7F3", // وردي فاتح
  "FFEDE9FE", // بنفسجي فاتح
  "FFFFEDD5", // برتقالي فاتح
  "FFCCFBF1", // تركوازي فاتح
  "FFFEE2E2", // أحمر فاتح
];

// =====================================================
// Excel Helpers
// =====================================================

// true  = ترتيب حسب التاريخ ثم From | false = حسب From فقط (ثم التاريخ)
const EXCEL_SORT_DATE_FIRST = false;

// false = شيتات المشرفين قيم عادية قابلة للتعديل
// true  = شيتات المشرفين معادلات مرتبطة بالشيت الرئيسي (السلوك القديم)
const EXCEL_LIVE_SUPERVISOR_SHEETS = true;

const EXCEL_FONT = { name: "Calibri", size: 15, bold: true };

// عمود CRN في شيتات المشرفين: خط أكبر
const CRN_FONT = { ...EXCEL_FONT, size: 23, bold: true };
const CRN_ROW_HEIGHT = 38;

const EXCEL_BORDER_SIDE = { style: "thin", color: { argb: "FF000000" } };
const EXCEL_BORDER = {
  top: EXCEL_BORDER_SIDE,
  bottom: EXCEL_BORDER_SIDE,
  left: EXCEL_BORDER_SIDE,
  right: EXCEL_BORDER_SIDE,
};
const EXCEL_HEADER_HEIGHT = 36;
const EXCEL_ROW_HEIGHT = 32;
const EXCEL_COLUMN_COUNT = 10;

const EXCEL_COLUMNS = [
  { header: "CRN", key: "crn" },
  { header: "Course Name", key: "courseName" },
  { header: "Professor", key: "professor" },
  { header: "Phone", key: "phone" },
  { header: "Studio", key: "room" },
  { header: "Date", key: "date" },
  { header: "Period", key: "period" },
  { header: "From", key: "from" },
  { header: "To", key: "to" },
  { header: "Supervisor", key: "supervisor" },
];

const toExcelRow = (assignment) => ({
  crn: assignment.crn ?? "-",
  courseName: getCourseName(assignment),
  professor: getProfessorName(assignment),
  phone: getPhone(assignment),
  room: getRoomNumber(assignment),
  date: formatDate(assignment.date),
  period: getPeriod(assignment),
  from: formatTime12Hour(getTimeFrom(assignment), getPeriod(assignment)),
  to: formatTime12Hour(getTimeTo(assignment), getPeriod(assignment)),
  supervisor: getSupervisorName(assignment),
});

// ترتيب حسب عمود From تصاعديًا
const sortForExcel = (data) =>
  [...data].sort((a, b) => {
    const dateCompare = getDateValue(a.date).localeCompare(
      getDateValue(b.date),
    );

    if (EXCEL_SORT_DATE_FIRST && dateCompare !== 0) return dateCompare;

    const fromA = timeToMinutes(getTimeFrom(a), getPeriod(a));
    const fromB = timeToMinutes(getTimeFrom(b), getPeriod(b));
    if (fromA !== fromB) return fromA - fromB;

    if (dateCompare !== 0) return dateCompare;

    const toA = timeToMinutes(getTimeTo(a), getPeriod(a));
    const toB = timeToMinutes(getTimeTo(b), getPeriod(b));
    if (toA !== toB) return toA - toB;

    return String(getProfessorName(a)).localeCompare(
      String(getProfessorName(b)),
      "ar",
    );
  });

// عرض كل عمود حسب أطول قيمة فيه (الخط 15 عريض فنضرب في 1.6)
const computeColumnWidths = (columns, rows) =>
  columns.map((col) => {
    const maxLen = rows.reduce(
      (max, row) => Math.max(max, String(row[col.key] ?? "").length),
      String(col.header).length,
    );

    return Math.min(60, Math.max(12, Math.ceil(maxLen * 1.6) + 4));
  });

const withWidths = (widths) =>
  EXCEL_COLUMNS.map((col, i) => ({ ...col, width: widths[i] }));

// عرض عمود CRN حسب أطول قيمة (الخط 23 أكبر من 15 فنضرب أكثر)
const computeCrnWidth = (rows) => {
  const maxLen = rows.reduce(
    (max, row) => Math.max(max, String(row.crn ?? "").length),
    String("CRN").length,
  );

  return Math.min(60, Math.max(14, Math.ceil(maxLen * 2.5) + 4));
};

// ارتفاع الصف حسب عدد الأسطر المتوقعة للنص الطويل
const computeRowHeight = (row, widths) => {
  let maxLines = 1;

  EXCEL_COLUMNS.forEach((col, i) => {
    const len = String(row[col.key] ?? "").length;
    const charsPerLine = Math.max(1, Math.floor((widths[i] - 2) / 1.6));
    maxLines = Math.max(maxLines, Math.ceil(len / charsPerLine));
  });

  return Math.max(EXCEL_ROW_HEIGHT, maxLines * 22);
};

const EXCLUDED_ROOMS = ["6", "42"];

// قاعات آخر أولوية: تُخفى من الإشغال إذا كانت فارغة، وتظهر آخر القائمة، مع تنبيه أصفر
const LAST_PRIORITY_ROOMS = ["100", "101", "102"];
const HIDE_IF_EMPTY_ROOMS = LAST_PRIORITY_ROOMS; // 6 صارت محذوفة أصلًا

// =====================================================
// Rooms Occupancy Helpers
// =====================================================

const LOW_ROOM_NUMBERS = ["1", "2", "3", "4", "5", "G 07 خدمات طلابية"];

const isStudentServices = (room) => String(room.tag || "").includes("خدمات");

// نفس منطق الداشبورد
const isRoomAllowedForCategory = (room, category) => {
  const isLow = LOW_ROOM_NUMBERS.includes(String(room.room_number).trim());

  switch (category) {
    case "مدمج":
      return true;
    case "دبلوم":
      return !isLow;
    case "متطلبات":
      return isLow || isStudentServices(room);
    default:
      return true; // فئة غير معروفة: اعرض كل القاعات
  }
};

// كل فترة تأخذ لونًا ثابتًا
const buildPeriodColorMap = (data) => {
  const periods = [
    ...new Set(data.map(getPeriod).filter((value) => value && value !== "-")),
  ].sort((a, b) => String(a).localeCompare(String(b), "ar"));

  const map = new Map();

  periods.forEach((period, index) => {
    map.set(period, PERIOD_COLORS[index % PERIOD_COLORS.length]);
  });

  return map;
};

const styleHeaderRow = (worksheet) => {
  const headerRow = worksheet.getRow(1);
  headerRow.height = EXCEL_HEADER_HEIGHT;

  for (let c = 1; c <= EXCEL_COLUMN_COUNT; c++) {
    const cell = headerRow.getCell(c);

    cell.font = { ...EXCEL_FONT, color: { argb: "FFFFFFFF" } };
    cell.alignment = {
      vertical: "middle",
      horizontal: "center",
      wrapText: true,
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF2563EB" },
    };
    cell.border = EXCEL_BORDER;
  }
};

// الخط والمحاذاة والارتفاع لكل الصفوف، والحدود حتى borderLastRow
const styleBodyRows = (
  worksheet,
  { borderLastRow, styleLastRow, heights = [] },
) => {
  for (let r = 2; r <= styleLastRow; r++) {
    const row = worksheet.getRow(r);
    row.height = heights[r - 2] ?? EXCEL_ROW_HEIGHT;

    for (let c = 1; c <= EXCEL_COLUMN_COUNT; c++) {
      const cell = row.getCell(c);

      cell.font = EXCEL_FONT;
      cell.alignment = {
        vertical: "middle",
        horizontal: "center",
        wrapText: true,
      };

      if (r <= borderLastRow) cell.border = EXCEL_BORDER;
    }
  }
};

// تلوين الصف حسب الفترة (يتحدّث تلقائيًا عند تعديل عمود Period)
const addPeriodConditionalFormatting = (worksheet, periodColorMap, lastRow) => {
  const rules = [];
  let priority = 1;

  periodColorMap.forEach((color, period) => {
    rules.push({
      type: "expression",
      priority: priority++,
      formulae: [`$G2="${String(period).replace(/"/g, '""')}"`],
      style: {
        fill: {
          type: "pattern",
          pattern: "solid",
          bgColor: { argb: color },
        },
      },
    });
  });

  if (rules.length) {
    worksheet.addConditionalFormatting({
      ref: `A2:J${lastRow}`,
      rules,
    });
  }
};

// حدود تظهر فقط على الصفوف التي فيها بيانات (تُبقي الصفوف الإضافية بلا حدود)
const addDynamicBorders = (worksheet, lastRow) => {
  const side = { style: "thin", color: { argb: "FF000000" } };

  worksheet.addConditionalFormatting({
    ref: `A2:J${lastRow}`,
    rules: [
      {
        type: "expression",
        priority: 100,
        formulae: ["LEN($A2&$B2&$C2&$D2&$E2&$F2&$G2&$H2&$I2&$J2)>0"],
        style: {
          border: { top: side, bottom: side, left: side, right: side },
        },
      },
    ],
  });
};

// الطباعة: صفوف البيانات فقط، أفقي، عرض الصفحة كاملًا، وتكرار الهيدر
const setupPrint = (worksheet, lastDataRow) => {
  worksheet.pageSetup = {
    paperSize: 9, // A4
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    printArea: `A1:J${lastDataRow}`,
    printTitlesRow: "1:1",
    horizontalCentered: true,
    margins: {
      left: 0.4,
      right: 0.4,
      top: 0.5,
      bottom: 0.5,
      header: 0.3,
      footer: 0.3,
    },
  };
};

// =====================================================
// Component
// =====================================================

export default function PlanResult() {
  const location = useLocation();
  const navigate = useNavigate();

  const { planId: routePlanId } = useParams();

  const statePlanId = location.state?.planId;

  const planId = routePlanId || statePlanId;
  const semesterId = new URLSearchParams(location.search).get("semesterId");
  const [planSemesterActive, setPlanSemesterActive] = useState(null);
  const isArchive = semesterId !== null || planSemesterActive === false;
  const readOnly = isArchive || planSemesterActive !== true;

  // =====================================================
  // State
  // =====================================================

  const [planData, setPlanData] = useState([]);
  const [conflicts, setConflicts] = useState([]);
  const [supervisors, setSupervisors] = useState([]);
  const [affinities, setAffinities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [allRooms, setAllRooms] = useState([]);

  const [bulkAction, setBulkAction] = useState("supervisor");
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const [availablePlans, setAvailablePlans] = useState([]);
  const [targetPlanId, setTargetPlanId] = useState("");
  const [bulkMoving, setBulkMoving] = useState(false);

  const [editingSupervisor, setEditingSupervisor] = useState("");
  const [allSupervisorsList, setAllSupervisorsList] = useState([]);
  const [editingShowAllSupervisors, setEditingShowAllSupervisors] =
    useState(false);

  const [selectedRowIds, setSelectedRowIds] = useState(new Set());
  const [bulkSupervisor, setBulkSupervisor] = useState("");
  const [bulkShowAllSupervisors, setBulkShowAllSupervisors] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);

  const [planCategory, setPlanCategory] = useState(
    location.state?.planCategory ?? "",
  );

  const [planName, setPlanName] = useState(location.state?.planName ?? "");

  // =====================================================
  // Plan Status (Accept / Reject)
  // =====================================================

  const [planStatus, setPlanStatus] = useState("draft");
  const [statusSaving, setStatusSaving] = useState(false);

  // =====================================================
  // Search / Filters
  // =====================================================

  const [search, setSearch] = useState("");
  const [filterSupervisor, setFilterSupervisor] = useState("");
  const [filterProfessor, setFilterProfessor] = useState("");
  const [filterDate, setFilterDate] = useState("");
  const [filterPeriod, setFilterPeriod] = useState("");

  // =====================================================
  // Selected supervisor from statistics
  // =====================================================

  const [selectedStatsSupervisor, setSelectedStatsSupervisor] = useState("");

  const [editingRoom, setEditingRoom] = useState("");

  // قيم باقي الأعمدة أثناء التعديل
  const [editingFields, setEditingFields] = useState({});

  const setEditField = (key, value) =>
    setEditingFields((prev) => ({ ...prev, [key]: value }));

  // =====================================================
  // Column Visibility
  //
  // Session Group removed from visible columns.
  // لكنه ما زال موجودًا داخليًا في البيانات لأن Edit/Save يحتاجه.
  // =====================================================

  const [visibleColumns, setVisibleColumns] = useState({
    crn: true,
    courseName: true,
    professor: true,
    phone: true,
    room: true,
    date: true,
    period: true,
    timeFrom: true,
    timeTo: true,
    supervisor: true,
  });

  // =====================================================
  // Editing
  // =====================================================

  const [editingId, setEditingId] = useState(null);
  const [savingId, setSavingId] = useState(null);

  // =====================================================
  // Mounted Ref
  // =====================================================

  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    listRooms(true)
      .then((list) =>
        setAllRooms(
          Array.isArray(list)
            ? list.filter(
                (r) => !EXCLUDED_ROOMS.includes(String(r.room_number).trim()),
              )
            : [],
        ),
      )
      .catch((err) => {
        console.error("❌ Failed to load rooms:", err);
        setAllRooms([]);
      });
  }, []);

  useEffect(() => {
    getPlans(semesterId)
      .then((res) => {
        const list = res?.data ?? res?.plans ?? res ?? [];

        const filtered = Array.isArray(list)
          ? list.filter(
              (p) =>
                String(p.id) !== String(planId) &&
                (p.status ?? p.plan_status ?? p.planStatus) === "accepted",
            )
          : [];

        setAvailablePlans(filtered);
      })
      .catch((err) => {
        console.error("❌ Failed to load plans list:", err);
        setAvailablePlans([]);
      });
  }, [planId, semesterId]);

  // =====================================================
  // Load Plan
  // =====================================================

  const fetchPlan = useCallback(
    async ({ silent = false } = {}) => {
      if (!planId) {
        if (isMountedRef.current) {
          setLoading(false);
          setError("لم يتم العثور على رقم الخطة.");
        }

        return;
      }

      try {
        if (!silent && isMountedRef.current) {
          setLoading(true);
        }

        if (isMountedRef.current) {
          setError("");
        }

        const res = await getPlan(planId);

        if (!res?.success) {
          throw new Error(res?.message || res?.error || "Failed to load plan");
        }

        const data = res.data || {};
        setPlanSemesterActive(data.plan?.semester_is_active ?? data.semester_is_active ?? null);

        const planAffinities = Array.isArray(data.affinities)
          ? data.affinities
          : [];

        if (isMountedRef.current) {
          setAffinities(planAffinities);
          setPlanStatus(data.status || "draft");
        }

        const name =
          data.name ?? data.plan_name ?? data.planName ?? data.plan?.name ?? "";
        if (name) setPlanName(name);

        const category =
          data.category ??
          data.plan_category ??
          data.planCategory ??
          data.plan?.category ??
          "";

        if (category) setPlanCategory(category);

        // =================================================
        // Assignments
        // =================================================

        let assignments = [];

        if (Array.isArray(data)) {
          assignments = data;
        } else if (Array.isArray(data.assignments)) {
          assignments = data.assignments;
        } else if (Array.isArray(data.result)) {
          assignments = data.result;
        } else if (Array.isArray(data.data)) {
          assignments = data.data;
        }

        // =================================================
        // Groups
        // =================================================

        const groups = Array.isArray(data.groups) ? data.groups : [];

        const groupsMap = new Map();

        groups.forEach((group) => {
          const groupId =
            group.id ?? group.session_group_id ?? group.sessionGroupId;

          if (groupId !== null && groupId !== undefined) {
            groupsMap.set(String(groupId), group);
          }
        });

        // =================================================
        // Enrich Assignments
        // =================================================

        assignments = assignments.map((assignment) => {
          const groupId =
            assignment.session_group_id ??
            assignment.sessionGroupId ??
            assignment.group_id ??
            assignment.groupId ??
            null;

          const group = groupsMap.get(String(groupId));

          if (!group) {
            return assignment;
          }

          return {
            ...group,
            ...assignment,

            session_group_id:
              assignment.session_group_id ??
              assignment.sessionGroupId ??
              group.session_group_id ??
              group.sessionGroupId ??
              group.id ??
              null,

            sessionGroupId:
              assignment.session_group_id ??
              assignment.sessionGroupId ??
              group.session_group_id ??
              group.sessionGroupId ??
              group.id ??
              null,

            professor_id:
              assignment.professor_id ??
              assignment.professorId ??
              group.professor_id ??
              group.professorId ??
              null,

            professorId:
              assignment.professor_id ??
              assignment.professorId ??
              group.professor_id ??
              group.professorId ??
              null,

            time_from:
              assignment.time_from ??
              assignment.timeFrom ??
              group.time_from ??
              group.timeFrom ??
              null,

            time_to:
              assignment.time_to ??
              assignment.timeTo ??
              group.time_to ??
              group.timeTo ??
              null,

            period_label:
              assignment.period_label ??
              assignment.period ??
              group.period_label ??
              group.period ??
              null,

            date: assignment.date ?? group.date ?? null,

            crn: assignment.crn ?? group.crn ?? null,

            professor_name:
              assignment.professor_name ??
              assignment.professor ??
              group.professor_name ??
              group.professor ??
              null,
          };
        });

        // =================================================
        // Remove duplicate assignment IDs
        // =================================================

        const uniqueAssignments = [];
        const seenAssignmentIds = new Set();

        assignments.forEach((assignment) => {
          const assignmentId = assignment.id;

          if (
            assignmentId !== null &&
            assignmentId !== undefined &&
            assignmentId !== ""
          ) {
            const key = String(assignmentId);

            if (seenAssignmentIds.has(key)) {
              return;
            }

            seenAssignmentIds.add(key);
          }

          uniqueAssignments.push(assignment);
        });

        assignments = uniqueAssignments;

        // =================================================
        // Conflicts
        // =================================================

        const planConflicts = Array.isArray(data.conflicts)
          ? data.conflicts
          : [];

        // =================================================
        // Save plan data
        // =================================================

        if (isMountedRef.current) {
          setPlanData(assignments);
          setConflicts(planConflicts);
        }

        // =================================================
        // Supervisors
        // =================================================

        let planSupervisors = [];

        // Selected Supervisors / Duty Pool

        if (Array.isArray(data.dutyPool)) {
          planSupervisors = data.dutyPool;
        }

        if (!planSupervisors.length && Array.isArray(data.duty_pool)) {
          planSupervisors = data.duty_pool;
        }

        if (!planSupervisors.length && Array.isArray(data.supervisors)) {
          planSupervisors = data.supervisors;
        }

        // Load ALL supervisors once

        try {
          const supervisorsRes = await listSupervisors();

          let allSupervisors = [];

          if (Array.isArray(supervisorsRes?.supervisors)) {
            allSupervisors = supervisorsRes.supervisors;
          } else if (Array.isArray(supervisorsRes?.data)) {
            allSupervisors = supervisorsRes.data;
          } else if (Array.isArray(supervisorsRes?.data?.supervisors)) {
            allSupervisors = supervisorsRes.data.supervisors;
          } else if (Array.isArray(supervisorsRes?.data?.data)) {
            allSupervisors = supervisorsRes.data.data;
          }

          if (isMountedRef.current) {
            setAllSupervisorsList(allSupervisors);
          }

          // Convert Duty Pool IDs -> Supervisor Objects

          if (
            planSupervisors.length &&
            !planSupervisors.every((item) => item && typeof item === "object")
          ) {
            planSupervisors = planSupervisors
              .map((item) => {
                const id =
                  typeof item === "object"
                    ? (item.id ?? item.supervisor_id ?? item.supervisorId)
                    : item;

                return allSupervisors.find(
                  (sup) => String(sup.id) === String(id),
                );
              })
              .filter(Boolean);
          }

          // Remove duplicates

          const uniqueSupervisors = [];
          const seenIds = new Set();

          planSupervisors.forEach((supervisor) => {
            const id =
              supervisor?.id ??
              supervisor?.supervisor_id ??
              supervisor?.supervisorId;

            if (id === null || id === undefined) {
              return;
            }

            const key = String(id);

            if (seenIds.has(key)) {
              return;
            }

            seenIds.add(key);
            uniqueSupervisors.push(supervisor);
          });

          // Fallback: supervisors actually used in assignments

          if (!uniqueSupervisors.length) {
            const usedIds = new Set();

            assignments.forEach((assignment) => {
              const id = getSupervisorId(assignment);

              if (id !== null && id !== undefined) {
                usedIds.add(String(id));
              }
            });

            planSupervisors = allSupervisors.filter((sup) =>
              usedIds.has(
                String(sup.id ?? sup.supervisor_id ?? sup.supervisorId),
              ),
            );
          } else {
            planSupervisors = uniqueSupervisors;
          }

          if (isMountedRef.current) {
            setSupervisors(
              Array.isArray(planSupervisors) ? planSupervisors : [],
            );
          }
        } catch (supervisorError) {
          console.warn("⚠️ Could not load supervisors list:", supervisorError);

          // Fallback from assignments

          const map = new Map();

          assignments.forEach((assignment) => {
            const id = getSupervisorId(assignment);

            const name =
              assignment.supervisor_name ??
              assignment.supervisorName ??
              assignment.supervisor;

            if (id !== null && id !== undefined && name) {
              map.set(String(id), {
                id,
                name,
              });
            }
          });

          if (isMountedRef.current) {
            setSupervisors(Array.from(map.values()));
          }
        }
      } catch (err) {
        console.error("❌ Error fetching plan:", err?.response?.data || err);

        if (isMountedRef.current) {
          setError(
            err?.response?.data?.error ||
              err?.response?.data?.message ||
              err?.message ||
              "Error loading plan",
          );

          if (!silent) {
            setPlanData([]);
            setConflicts([]);
            setSupervisors([]);
          }
        }
      } finally {
        if (isMountedRef.current && !silent) {
          setLoading(false);
        }
      }
    },
    [planId],
  );

  useEffect(() => {
    fetchPlan();
  }, [fetchPlan]);

  // =====================================================
  // Professor Options
  // =====================================================

  const professorOptions = useMemo(() => {
    return [
      ...new Set(
        planData
          .map(getProfessorName)
          .filter((value) => value && value !== "-"),
      ),
    ].sort((a, b) => String(a).localeCompare(String(b), "ar"));
  }, [planData]);

  // =====================================================
  // Period Options
  // =====================================================

  const periodOptions = useMemo(() => {
    return [
      ...new Set(
        planData.map(getPeriod).filter((value) => value && value !== "-"),
      ),
    ].sort((a, b) => String(a).localeCompare(String(b), "ar"));
  }, [planData]);

  // =====================================================
  // Supervisor Options
  // =====================================================

  const supervisorOptions = useMemo(() => {
    const names = new Set();

    supervisors.forEach((supervisor) => {
      const name =
        supervisor.name ??
        supervisor.supervisor_name ??
        supervisor.supervisorName;

      if (name) {
        names.add(String(name));
      }
    });

    return [...names].sort((a, b) => a.localeCompare(b, "ar"));
  }, [supervisors]);

  // =====================================================
  // Filtered Data
  // =====================================================

  const filteredPlanData = useMemo(() => {
    const text = search.trim().toLowerCase();

    const filtered = planData.filter((assignment) => {
      const sessionGroup = String(getSessionGroupId(assignment) ?? "");

      const crn = String(assignment.crn ?? "");

      const professor = String(getProfessorName(assignment));

      const supervisor = String(getSupervisorName(assignment));

      const date = String(formatDate(assignment.date));

      const period = String(getPeriod(assignment));

      const timeFrom = String(getTimeFrom(assignment));

      const timeTo = String(getTimeTo(assignment));

      const matchesSearch =
        !text ||
        sessionGroup.toLowerCase().includes(text) ||
        crn.toLowerCase().includes(text) ||
        professor.toLowerCase().includes(text) ||
        supervisor.toLowerCase().includes(text) ||
        date.toLowerCase().includes(text) ||
        period.toLowerCase().includes(text) ||
        timeFrom.toLowerCase().includes(text) ||
        timeTo.toLowerCase().includes(text);

      if (!matchesSearch) {
        return false;
      }

      if (filterSupervisor && supervisor !== filterSupervisor) {
        return false;
      }

      if (filterProfessor && professor !== filterProfessor) {
        return false;
      }

      if (filterDate && getDateValue(assignment.date) !== filterDate) {
        return false;
      }

      if (filterPeriod && period !== filterPeriod) {
        return false;
      }

      return true;
    });

    // Sort

    return [...filtered].sort((a, b) => {
      const dateA = getDateValue(a.date);

      const dateB = getDateValue(b.date);

      if (dateA !== dateB) {
        return dateA.localeCompare(dateB);
      }

      const fromA = timeToMinutes(getTimeFrom(a), getPeriod(a));
      const fromB = timeToMinutes(getTimeFrom(b), getPeriod(b));

      if (fromA !== fromB) {
        return fromA - fromB;
      }

      const toA = timeToMinutes(getTimeTo(a), getPeriod(a));
      const toB = timeToMinutes(getTimeTo(b), getPeriod(b));
      if (toA !== toB) {
        return toA - toB;
      }

      const periodA = String(getPeriod(a));

      const periodB = String(getPeriod(b));

      const periodCompare = periodA.localeCompare(periodB, "ar");

      if (periodCompare !== 0) {
        return periodCompare;
      }

      const groupA = Number(getSessionGroupId(a));

      const groupB = Number(getSessionGroupId(b));

      if (Number.isFinite(groupA) && Number.isFinite(groupB)) {
        return groupA - groupB;
      }

      return String(getSessionGroupId(a)).localeCompare(
        String(getSessionGroupId(b)),
      );
    });
  }, [
    planData,
    search,
    filterSupervisor,
    filterProfessor,
    filterDate,
    filterPeriod,
  ]);

  // الصفوف المحددة والظاهرة حاليًا (ما تغيّره هو ما تراه)
  const selectedAssignments = useMemo(
    () =>
      filteredPlanData.filter((assignment) =>
        selectedRowIds.has(String(getSessionGroupId(assignment))),
      ),
    [filteredPlanData, selectedRowIds],
  );

  // الصف الذي يتم تعديله حاليًا (يظهر في نافذة التعديل)
  const editingAssignment = useMemo(
    () =>
      editingId === null
        ? null
        : (planData.find(
            (a) => String(getSessionGroupId(a)) === String(editingId),
          ) ?? null),
    [planData, editingId],
  );

  const allVisibleSelected =
    filteredPlanData.length > 0 &&
    selectedAssignments.length === filteredPlanData.length;

  // =====================================================
  // Supervisor Statistics
  // =====================================================

  const supervisorStats = useMemo(() => {
    const stats = {};

    planData.forEach((assignment) => {
      const supervisorId = getSupervisorId(assignment);

      const supervisorName = getSupervisorName(assignment);

      if (
        supervisorId === null ||
        supervisorId === undefined ||
        !supervisorName ||
        supervisorName === "-"
      ) {
        return;
      }

      const key = String(supervisorId);

      if (!stats[key]) {
        stats[key] = {
          id: supervisorId,
          name: supervisorName,
          periods: new Set(),
        };
      }

      const date = getDateValue(assignment.date);

      const period = getPeriod(assignment);

      if (date && period && period !== "-") {
        stats[key].periods.add(`${date}|${period}`);
      }
    });

    return Object.values(stats)
      .sort((a, b) => {
        if (b.periods.size !== a.periods.size) {
          return b.periods.size - a.periods.size;
        }

        return a.name.localeCompare(b.name, "ar");
      })
      .map((item) => ({
        id: item.id,
        name: item.name,
        count: item.periods.size,
      }));
  }, [planData]);

  // =====================================================
  // Fairness
  // =====================================================

  const fairness = useMemo(() => {
    if (!supervisorStats.length) {
      return {
        min: 0,
        max: 0,
        difference: 0,
      };
    }

    const counts = supervisorStats.map((item) => item.count);

    const min = Math.min(...counts);

    const max = Math.max(...counts);

    return {
      min,
      max,
      difference: max - min,
    };
  }, [supervisorStats]);

  // =====================================================
  // Total Days
  // =====================================================

  const totalDays = useMemo(() => {
    return new Set(
      planData.map((item) => getDateValue(item.date)).filter(Boolean),
    ).size;
  }, [planData]);

  // =====================================================
  // Total Professors
  // =====================================================

  const totalProfessors = useMemo(() => {
    return new Set(
      planData.map(getProfessorName).filter((name) => name && name !== "-"),
    ).size;
  }, [planData]);

  const roomOptions = useMemo(
    () =>
      [...allRooms]
        .sort((a, b) => {
          const la = LAST_PRIORITY_ROOMS.includes(String(a.room_number).trim())
            ? 1
            : 0;
          const lb = LAST_PRIORITY_ROOMS.includes(String(b.room_number).trim())
            ? 1
            : 0;
          if (la !== lb) return la - lb;

          return String(a.room_number).localeCompare(
            String(b.room_number),
            "en",
            {
              numeric: true,
            },
          );
        })
        .map((r) => ({
          value: String(r.room_number),
          label: r.tag ? `${r.room_number} (${r.tag})` : String(r.room_number),
        })),
    [allRooms],
  );

  // =====================================================
  // Rooms Occupancy Table
  // =====================================================

  const roomsOccupancy = useMemo(() => {
    // الفترات (تاريخ + فترة) مرتبة
    const periodMap = new Map();

    planData.forEach((a) => {
      const date = getDateValue(a.date);
      const period = getPeriod(a);
      if (!date || !period || period === "-") return;

      const key = `${date}|${period}`;
      if (!periodMap.has(key)) {
        periodMap.set(key, {
          key,
          date,
          period,
          from: timeToMinutes(getTimeFrom(a), period),
        });
      }
    });

    const periods = [...periodMap.values()].sort(
      (a, b) => a.date.localeCompare(b.date) || a.from - b.from,
    );

    // القاعة|التاريخ|الفترة -> أسماء الأساتذة
    const occupied = new Map();
    const usedRooms = new Set(); // القاعات المستخدمة في أي فترة

    planData.forEach((a) => {
      const room = String(getRoomNumber(a)).trim();
      const date = getDateValue(a.date);
      const period = getPeriod(a);
      if (!room || room === "-" || !date) return;

      usedRooms.add(room);

      const key = `${room}|${date}|${period}`;
      if (!occupied.has(key)) occupied.set(key, new Set());
      occupied.get(key).add(getProfessorName(a));
    });

    // القاعات حسب نوع الخطة + أي قاعة مستخدمة فعليًا (حتى لو خارج الفئة)
    const roomsMap = new Map();

    allRooms.forEach((r) => {
      const number = String(r.room_number).trim();

      if (isRoomAllowedForCategory(r, planCategory) || usedRooms.has(number)) {
        roomsMap.set(number, { number, tag: r.tag || "" });
      }
    });

    // قاعة مستخدمة وغير موجودة أصلًا في قائمة القاعات (مثلاً غير نشطة)
    usedRooms.forEach((number) => {
      if (!roomsMap.has(number)) roomsMap.set(number, { number, tag: "" });
    });

    // إخفاء 100 و101 و102 إذا كانت فارغة تمامًا
    const rooms = [...roomsMap.values()]
      .filter(
        (r) =>
          !HIDE_IF_EMPTY_ROOMS.includes(r.number) || usedRooms.has(r.number),
      )
      .sort((a, b) =>
        a.number.localeCompare(b.number, "en", { numeric: true }),
      );

    return { periods, rooms, occupied };
  }, [planData, allRooms, planCategory]);

  const hasMultipleDates = useMemo(
    () => new Set(roomsOccupancy.periods.map((p) => p.date)).size > 1,
    [roomsOccupancy],
  );

  const roomsDateLabel = useMemo(() => {
    const dates = [...new Set(roomsOccupancy.periods.map((p) => p.date))];

    if (!dates.length) return "";

    return dates.length === 1
      ? formatDate(dates[0])
      : `${formatDate(dates[0])} - ${formatDate(dates[dates.length - 1])}`;
  }, [roomsOccupancy]);

  const printRoomsTable = () => {
    document.body.classList.add("printing-rooms");

    const cleanup = () => {
      document.body.classList.remove("printing-rooms");
      window.removeEventListener("afterprint", cleanup);
    };

    window.addEventListener("afterprint", cleanup);
    window.print();
  };

  // =====================================================
  // Column Toggle
  // =====================================================

  const toggleColumn = (column) => {
    setVisibleColumns((prev) => ({
      ...prev,
      [column]: !prev[column],
    }));
  };

  // =====================================================
  // Clear Filters
  // =====================================================

  const clearFilters = () => {
    setSearch("");
    setFilterSupervisor("");
    setFilterProfessor("");
    setFilterDate("");
    setFilterPeriod("");
    setSelectedStatsSupervisor("");
  };

  // =====================================================
  // Click Supervisor Statistics
  // =====================================================

  const handleSupervisorStatsClick = (supervisorName) => {
    setSelectedStatsSupervisor(supervisorName);

    setFilterSupervisor(supervisorName);

    setTimeout(() => {
      document.getElementById("assignments-section")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 100);
  };

  // =====================================================
  // Clear Supervisor Selection
  // =====================================================

  const clearSupervisorSelection = () => {
    setSelectedStatsSupervisor("");

    setFilterSupervisor("");
  };

  // =====================================================
  // Get Affinity Supervisor
  // =====================================================

  const getProfessorAffinitySupervisorId = (assignment) => {
    const professorId = assignment.professor_id ?? assignment.professorId;

    if (
      professorId === null ||
      professorId === undefined ||
      professorId === ""
    ) {
      return null;
    }

    const affinity = affinities.find((item) => {
      const affinityProfessorId = item.professor_id ?? item.professorId;

      return String(affinityProfessorId) === String(professorId);
    });

    if (!affinity) {
      return null;
    }

    return affinity.supervisor_id ?? affinity.supervisorId ?? null;
  };

  // =====================================================
  // Start Editing
  // =====================================================

  const startEditing = (assignment) => {
    if (readOnly) return;
    const sessionGroupId = getSessionGroupId(assignment);

    const currentSupervisorId = getSupervisorId(assignment);

    if (
      sessionGroupId === null ||
      sessionGroupId === undefined ||
      sessionGroupId === ""
    ) {
      console.error("🔴 sessionGroupId is missing");

      alert("Session Group ID is missing");

      return;
    }

    if (
      currentSupervisorId === null ||
      currentSupervisorId === undefined ||
      currentSupervisorId === ""
    ) {
      console.error("🔴 supervisorId is missing");

      alert("Supervisor ID is missing");

      return;
    }

    const editId = String(sessionGroupId);

    const editSupervisorId = String(currentSupervisorId);

    const currentRoom = getRoomNumber(assignment);
    setEditingRoom(currentRoom === "-" ? "" : String(currentRoom));

    setEditingFields(getEditableValues(assignment));

    setEditingId(editId);

    setEditingSupervisor(editSupervisorId);

    setEditingShowAllSupervisors(false);
  };

  // =====================================================
  // Cancel Editing
  // =====================================================

  const cancelEditing = () => {
    setEditingId(null);
    setEditingSupervisor("");
    setEditingShowAllSupervisors(false);
    setEditingRoom("");
    setEditingFields({});
  };

  // إغلاق نافذة التعديل بـ Esc + منع سكرول الخلفية أثناء فتحها
  useEffect(() => {
    if (editingId === null) return;

    const onKey = (e) => {
      if (e.key === "Escape" && savingId === null) cancelEditing();
    };

    window.addEventListener("keydown", onKey);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [editingId, savingId]);

  // =====================================================
  // Save Assignment
  // =====================================================

  const saveAssignment = async (assignment) => {
    if (readOnly) return;
    const sessionGroupId = getSessionGroupId(assignment);
    const currentSupervisorId = getSupervisorId(assignment);

    if (
      sessionGroupId === null ||
      sessionGroupId === undefined ||
      sessionGroupId === ""
    ) {
      alert("❌ Session Group ID is missing.");
      return;
    }

    if (
      currentSupervisorId === null ||
      currentSupervisorId === undefined ||
      currentSupervisorId === "" ||
      !Number.isInteger(Number(currentSupervisorId))
    ) {
      alert("❌ Current Supervisor ID is missing.");
      return;
    }

    const rawSupervisorId = editingSupervisor;

    if (
      rawSupervisorId === undefined ||
      rawSupervisorId === null ||
      rawSupervisorId === "" ||
      rawSupervisorId === "undefined" ||
      rawSupervisorId === "null"
    ) {
      alert("⚠️ Please select a valid supervisor.");
      return;
    }

    const targetSupervisorId = Number(rawSupervisorId);

    if (!Number.isInteger(targetSupervisorId)) {
      alert("⚠️ Please select a valid supervisor.");
      return;
    }

    // ===== Affinity: تنبيه بدل المنع =====
    const affinitySupervisorId = getProfessorAffinitySupervisorId(assignment);

    const supervisorChanged =
      String(currentSupervisorId) !== String(targetSupervisorId);

    const hasAffinityOverride =
      supervisorChanged &&
      affinitySupervisorId !== null &&
      affinitySupervisorId !== undefined &&
      String(targetSupervisorId) !== String(affinitySupervisorId);

    if (hasAffinityOverride) {
      const confirmed = window.confirm(
        `⚠️ الأستاذ "${getProfessorName(assignment)}" مرتبط بمشرف محدد.\nهل تريد فعلًا تغيير المشرف؟`,
      );

      if (!confirmed) {
        setEditingSupervisor(String(currentSupervisorId));
        return;
      }
    }

    // ===== القاعة =====
    const currentRoomRaw = getRoomNumber(assignment);
    const currentRoom = currentRoomRaw === "-" ? "" : String(currentRoomRaw);
    const newRoom = String(editingRoom ?? "").trim();
    const roomChanged = newRoom !== currentRoom;

    if (roomChanged && !newRoom) {
      alert("⚠️ رقم القاعة لا يمكن أن يكون فارغًا.");
      return;
    }

    const professorId = assignment.professor_id ?? assignment.professorId;

    if (roomChanged && (professorId === null || professorId === undefined)) {
      alert("❌ Professor ID is missing.");
      return;
    }

    // ===== باقي الأعمدة =====
    const original = getEditableValues(assignment);
    const changedFields = {};

    Object.keys(original).forEach((key) => {
      const value = String(editingFields[key] ?? "").trim();
      if (value !== original[key]) changedFields[key] = value;
    });

    const fieldsChanged = Object.keys(changedFields).length > 0;

    const requiredLabels = { crn: "CRN", date: "التاريخ", period: "الفترة" };
    for (const [key, label] of Object.entries(requiredLabels)) {
      if (key in changedFields && !changedFields[key]) {
        alert(`⚠️ حقل ${label} لا يمكن أن يكون فارغًا.`);
        return;
      }
    }

    if (!supervisorChanged && !roomChanged && !fieldsChanged) {
      cancelEditing();
      return;
    }

    // ===== إرسال الطلبات =====
    try {
      setSavingId(sessionGroupId);

      if (supervisorChanged) {
        await moveAssignment(planId, {
          sessionGroupId: Number(sessionGroupId),
          fromSupervisorId: Number(currentSupervisorId),
          toSupervisorId: targetSupervisorId,
          force: hasAffinityOverride,
        });
      }

      if (roomChanged) {
        await updateProfessorRoom(
          planId,
          Number(professorId),
          newRoom,
          getProfessorName(assignment),
        );
      }

      if (fieldsChanged) {
        const keyMap = {
          crn: "crn",
          courseName: "course_name",
          professorName: "professor_name",
          phone: "phone",
          date: "date",
          period: "period_label",
          timeFrom: "time_from",
          timeTo: "time_to",
        };

        const payload = {};
        Object.entries(changedFields).forEach(([key, value]) => {
          payload[keyMap[key]] = value;
        });

        await updateSessionGroup(planId, Number(sessionGroupId), payload);
      }

      const selectedSupervisor =
        allSupervisorsList.find(
          (s) =>
            String(s?.id ?? s?.supervisor_id ?? s?.supervisorId) ===
            String(targetSupervisorId),
        ) ||
        supervisors.find(
          (s) =>
            String(s?.id ?? s?.supervisor_id ?? s?.supervisorId) ===
            String(targetSupervisorId),
        );

      const newSupervisorName =
        selectedSupervisor?.name ??
        selectedSupervisor?.supervisor_name ??
        selectedSupervisor?.supervisorName ??
        "";

      setPlanData((prev) =>
        prev.map((item) => {
          let updated = item;

          if (
            supervisorChanged &&
            String(getSessionGroupId(item)) === String(sessionGroupId)
          ) {
            updated = {
              ...updated,
              supervisor_id: targetSupervisorId,
              supervisorId: targetSupervisorId,
              supervisor_name: newSupervisorName,
              supervisor: newSupervisorName,
            };
          }

          const itemProfessorId = item.professor_id ?? item.professorId;

          if (roomChanged && String(itemProfessorId) === String(professorId)) {
            updated = {
              ...updated,
              room_number: newRoom,
              roomNumber: newRoom,
            };
          }

          // أعمدة تخص الجلسة نفسها
          if (
            fieldsChanged &&
            String(getSessionGroupId(item)) === String(sessionGroupId)
          ) {
            updated = {
              ...updated,
              ...("crn" in changedFields && { crn: changedFields.crn }),
              ...("courseName" in changedFields && {
                course_name: changedFields.courseName,
              }),
              ...("date" in changedFields && { date: changedFields.date }),
              ...("period" in changedFields && {
                period_label: changedFields.period,
                period: changedFields.period,
              }),
              ...("timeFrom" in changedFields && {
                time_from: changedFields.timeFrom,
              }),
              ...("timeTo" in changedFields && {
                time_to: changedFields.timeTo,
              }),
            };
          }

          // أعمدة تخص الأستاذ (تتغير عند كل صفوفه)
          if (
            fieldsChanged &&
            professorId !== null &&
            professorId !== undefined &&
            String(itemProfessorId) === String(professorId)
          ) {
            updated = {
              ...updated,
              ...("professorName" in changedFields && {
                professor_name: changedFields.professorName,
                professor: changedFields.professorName,
              }),
              ...("phone" in changedFields && {
                professor_phone: changedFields.phone,
                phone: changedFields.phone,
              }),
            };
          }

          return updated;
        }),
      );

      cancelEditing();
      fetchPlan({ silent: true });
    } catch (err) {
      console.error("❌ Error saving assignment:", err);
      alert(
        err?.response?.data?.error ||
          err?.response?.data?.message ||
          err?.message ||
          "Failed to update assignment.",
      );
    } finally {
      setSavingId(null);
    }
  };

  // =====================================================
  // Bulk Selection / Bulk Edit
  // =====================================================

  const toggleRowSelection = (rowId) => {
    if (readOnly) return;
    const key = String(rowId);

    setSelectedRowIds((prev) => {
      const next = new Set(prev);

      if (next.has(key)) next.delete(key);
      else next.add(key);

      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    if (readOnly) return;
    setSelectedRowIds((prev) => {
      const next = new Set(prev);

      filteredPlanData.forEach((assignment) => {
        const key = String(getSessionGroupId(assignment));

        if (allVisibleSelected) next.delete(key);
        else next.add(key);
      });

      return next;
    });
  };

  const clearSelection = () => {
    setSelectedRowIds(new Set());
    setBulkSupervisor("");
    setBulkShowAllSupervisors(false);
    setBulkAction("supervisor");
    setTargetPlanId("");
  };

  const applyBulkSupervisor = async () => {
    if (readOnly) return;
    if (!selectedAssignments.length) {
      alert("⚠️ اختر صفًا واحدًا على الأقل.");
      return;
    }

    const targetSupervisorId = Number(bulkSupervisor);

    if (!bulkSupervisor || !Number.isInteger(targetSupervisorId)) {
      alert("⚠️ اختر المشرف الجديد.");
      return;
    }

    const toMove = [];
    const skippedSame = [];
    const affinityOverrides = [];

    selectedAssignments.forEach((assignment) => {
      const current = getSupervisorId(assignment);
      const affinity = getProfessorAffinitySupervisorId(assignment);

      if (String(current) === String(targetSupervisorId)) {
        skippedSame.push(assignment);
        return;
      }

      if (
        affinity !== null &&
        affinity !== undefined &&
        String(affinity) !== String(targetSupervisorId)
      ) {
        affinityOverrides.push(assignment);
      }

      toMove.push(assignment);
    });

    if (!toMove.length) {
      alert("⚠️ لا توجد صفوف قابلة للنقل: كلها عند هذا المشرف أصلًا.");
      return;
    }

    const targetSupervisor =
      allSupervisorsList.find(
        (s) =>
          String(s?.id ?? s?.supervisor_id ?? s?.supervisorId) ===
          String(targetSupervisorId),
      ) ||
      supervisors.find(
        (s) =>
          String(s?.id ?? s?.supervisor_id ?? s?.supervisorId) ===
          String(targetSupervisorId),
      );

    const targetName =
      targetSupervisor?.name ??
      targetSupervisor?.supervisor_name ??
      targetSupervisor?.supervisorName ??
      "";

    let confirmMessage = `سيتم نقل ${toMove.length} صف إلى المشرف "${targetName}".`;

    if (affinityOverrides.length) {
      const names = [
        ...new Set(affinityOverrides.map((a) => getProfessorName(a))),
      ];

      confirmMessage += `\n\n⚠️ ${affinityOverrides.length} صف لأساتذة مرتبطين بمشرف محدد:\n${names.join("، ")}`;
    }

    confirmMessage += "\n\nمتابعة؟";

    if (!window.confirm(confirmMessage)) return;

    setBulkSaving(true);

    const overrideSet = new Set(affinityOverrides);
    const movedIds = new Set();
    const failed = [];

    for (const assignment of toMove) {
      const sessionGroupId = getSessionGroupId(assignment);

      try {
        await moveAssignment(planId, {
          sessionGroupId: Number(sessionGroupId),
          fromSupervisorId: Number(getSupervisorId(assignment)),
          toSupervisorId: targetSupervisorId,
          force: overrideSet.has(assignment),
        });

        movedIds.add(String(sessionGroupId));
      } catch (err) {
        failed.push({
          assignment,
          reason:
            err?.response?.data?.error ||
            err?.response?.data?.message ||
            err?.message ||
            "Failed",
        });
      }
    }

    if (isMountedRef.current) {
      if (movedIds.size) {
        setPlanData((prev) =>
          prev.map((item) =>
            movedIds.has(String(getSessionGroupId(item)))
              ? {
                  ...item,
                  supervisor_id: targetSupervisorId,
                  supervisorId: targetSupervisorId,
                  supervisor_name: targetName,
                  supervisor: targetName,
                }
              : item,
          ),
        );
      }

      setSelectedRowIds(
        new Set(failed.map((f) => String(getSessionGroupId(f.assignment)))),
      );

      if (!failed.length) {
        setBulkSupervisor("");
        setBulkShowAllSupervisors(false);
      }

      setBulkSaving(false);
    }

    fetchPlan({ silent: true });

    const lines = [`✅ تم نقل ${movedIds.size} صف إلى "${targetName}".`];

    if (skippedSame.length) {
      lines.push(`↪️ ${skippedSame.length} صف تم تجاهله (عند نفس المشرف).`);
    }

    if (failed.length) {
      lines.push(`❌ فشل نقل ${failed.length} صف:`);

      failed.slice(0, 5).forEach((f) => {
        lines.push(`• ${getProfessorName(f.assignment)}: ${f.reason}`);
      });

      if (failed.length > 5) lines.push(`... و${failed.length - 5} آخرين`);
    }

    alert(lines.join("\n"));
  };

  const applyBulkDelete = async () => {
    if (readOnly) return;
    if (!selectedAssignments.length) {
      alert("⚠️ اختر صفًا واحدًا على الأقل.");
      return;
    }

    const confirmed = window.confirm(
      `هل أنت متأكد من حذف ${selectedAssignments.length} صف نهائيًا؟ لا يمكن التراجع عن هذا الإجراء.`,
    );

    if (!confirmed) return;

    const sessionGroupIds = selectedAssignments
      .map((a) => Number(getSessionGroupId(a)))
      .filter(Number.isInteger);

    if (!sessionGroupIds.length) {
      alert("⚠️ لا توجد صفوف صالحة للحذف.");
      return;
    }

    try {
      setBulkDeleting(true);

      const res = await deleteAssignments(planId, sessionGroupIds);

      const deletedIds = new Set(
        (res?.data?.sessionGroupIds ?? sessionGroupIds).map(String),
      );

      if (isMountedRef.current) {
        setPlanData((prev) =>
          prev.filter(
            (item) => !deletedIds.has(String(getSessionGroupId(item))),
          ),
        );

        setSelectedRowIds((prev) => {
          const next = new Set(prev);
          deletedIds.forEach((id) => next.delete(id));
          return next;
        });
      }

      alert(`✅ تم حذف ${res?.data?.deleted ?? deletedIds.size} صف بنجاح.`);

      fetchPlan({ silent: true });
    } catch (err) {
      console.error("❌ Error deleting assignments:", err);
      alert(
        err?.response?.data?.error ||
          err?.response?.data?.message ||
          err?.message ||
          "فشل حذف الصفوف.",
      );
    } finally {
      if (isMountedRef.current) setBulkDeleting(false);
    }
  };

  const applyBulkMove = async () => {
    if (readOnly) return;
    if (!selectedAssignments.length) {
      alert("⚠️ اختر صفًا واحدًا على الأقل.");
      return;
    }

    if (!targetPlanId) {
      alert("⚠️ اختر الخطة الهدف أولًا.");
      return;
    }

    const targetPlan = availablePlans.find(
      (p) => String(p.id) === String(targetPlanId),
    );

    const targetName = targetPlan?.name ?? `خطة #${targetPlanId}`;

    const confirmed = window.confirm(
      `سيتم نقل ${selectedAssignments.length} صف إلى "${targetName}".\nستختفي هذه الصفوف من الخطة الحالية.\n\nمتابعة؟`,
    );

    if (!confirmed) return;

    const sessionGroupIds = selectedAssignments
      .map((a) => Number(getSessionGroupId(a)))
      .filter(Number.isInteger);

    if (!sessionGroupIds.length) {
      alert("⚠️ لا توجد صفوف صالحة للنقل.");
      return;
    }

    try {
      setBulkMoving(true);

      const res = await moveAssignmentsToPlan(
        planId,
        targetPlanId,
        sessionGroupIds,
      );

      const movedIds = new Set(sessionGroupIds.map(String));

      if (isMountedRef.current) {
        setPlanData((prev) =>
          prev.filter((item) => !movedIds.has(String(getSessionGroupId(item)))),
        );

        setSelectedRowIds(new Set());
        setTargetPlanId("");
      }

      alert(
        `✅ تم نقل ${res?.data?.moved ?? movedIds.size} صف إلى "${targetName}".`,
      );

      fetchPlan({ silent: true });
    } catch (err) {
      console.error("❌ Error moving assignments:", err);
      alert(
        err?.response?.data?.error ||
          err?.response?.data?.message ||
          err?.message ||
          "فشل نقل الصفوف.",
      );
    } finally {
      if (isMountedRef.current) setBulkMoving(false);
    }
  };

  // =====================================================
  // Accept / Reject Plan
  // =====================================================

  const changePlanStatus = async (status) => {
    if (readOnly) return;
    if (!planId) return;

    const labels = {
      accepted: "قبول",
      rejected: "رفض",
    };

    const confirmed = window.confirm(
      `هل أنت متأكد من ${labels[status] || status} هذه الخطة؟`,
    );

    if (!confirmed) {
      return;
    }

    try {
      setStatusSaving(true);

      await updatePlanStatus(planId, status);

      if (isMountedRef.current) {
        setPlanStatus(status);
      }
    } catch (err) {
      console.error("❌ Error updating plan status:", err);

      alert(
        err?.response?.data?.error ||
          err?.response?.data?.message ||
          err?.message ||
          "فشل تحديث حالة الخطة.",
      );
    } finally {
      if (isMountedRef.current) {
        setStatusSaving(false);
      }
    }
  };

  // =====================================================
  // Print
  // =====================================================

  const printPlan = () => {
    document.body.classList.add("printing-plan");

    const cleanup = () => {
      document.body.classList.remove("printing-plan");
      window.removeEventListener("afterprint", cleanup);
    };

    window.addEventListener("afterprint", cleanup);
    window.print();
  };

  // =====================================================
  // Download Excel - Full Plan
  // =====================================================

  const downloadExcel = async () => {
    try {
      if (!planData.length) {
        alert("⚠️ لا توجد بيانات لتنزيلها.");
        return;
      }

      const MAIN = "الخطة الكاملة";
      const LISTS = "المشرفون";
      const MAIN_EXTRA_ROWS = 200;
      const SUP_EXTRA_ROWS = 4;
      const LIVE = EXCEL_LIVE_SUPERVISOR_SHEETS;

      const dataToExport = sortForExcel(planData);
      const rowsData = dataToExport.map(toExcelRow);
      const periodColorMap = buildPeriodColorMap(planData);

      const keys = EXCEL_COLUMNS.map((c) => c.key);
      const letters = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];

      const mainWidths = computeColumnWidths(EXCEL_COLUMNS, rowsData);
      const mainLast = dataToExport.length + 1 + MAIN_EXTRA_ROWS;
      const mainRange = (col) => `'${MAIN}'!$${col}$2:$${col}$${mainLast}`;

      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Lecture Supervisor System";
      workbook.created = new Date();
      workbook.calcProperties = { fullCalcOnLoad: true };

      // الشيت الرئيسي

      const mainSheet = workbook.addWorksheet(MAIN, {
        views: [{ rightToLeft: true }],
      });

      mainSheet.columns = withWidths(mainWidths);
      rowsData.forEach((row) => mainSheet.addRow(row));

      if (LIVE) {
        const counters = new Map();

        for (let r = 2; r <= mainLast; r++) {
          const rowData = rowsData[r - 2];
          const sup = rowData ? String(rowData.supervisor) : "";

          let idx = "";

          if (sup) {
            idx = (counters.get(sup) || 0) + 1;
            counters.set(sup, idx);
          }

          mainSheet.getCell(`K${r}`).value = {
            formula: `IF(J${r}="","",COUNTIF(J$2:J${r},J${r}))`,
            result: idx,
          };

          mainSheet.getCell(`L${r}`).value = {
            formula: `IF(J${r}="","",J${r}&"|"&K${r})`,
            result: sup ? `${sup}|${idx}` : "",
          };
        }

        mainSheet.getColumn(11).hidden = true;
        mainSheet.getColumn(12).hidden = true;
      }

      styleHeaderRow(mainSheet);
      styleBodyRows(mainSheet, {
        borderLastRow: dataToExport.length + 1,
        styleLastRow: mainLast,
        heights: rowsData.map((row) => computeRowHeight(row, mainWidths)),
      });
      addPeriodConditionalFormatting(mainSheet, periodColorMap, mainLast);
      addDynamicBorders(mainSheet, mainLast);
      setupPrint(mainSheet, dataToExport.length + 1);

      // تجميع البيانات حسب المشرف (بعد الترتيب)

      const bySupervisor = new Map();

      dataToExport.forEach((assignment, index) => {
        const name = getSupervisorName(assignment);

        if (!name || name === "-") return;

        if (!bySupervisor.has(name)) bySupervisor.set(name, []);

        bySupervisor.get(name).push({ data: rowsData[index], index });
      });

      const usedSheetNames = new Set([MAIN, LISTS]);

      const sanitizeSheetName = (name) => {
        let clean = String(name)
          .replace(/[:\\/?*[\]]/g, "")
          .trim();

        if (!clean) clean = "مشرف";
        if (clean.length > 31) clean = clean.slice(0, 31);

        let finalName = clean;
        let counter = 2;

        while (usedSheetNames.has(finalName)) {
          const suffix = `_${counter}`;
          finalName = clean.slice(0, 31 - suffix.length) + suffix;
          counter++;
        }

        usedSheetNames.add(finalName);
        return finalName;
      };

      // شيت لكل مشرف

      for (const [supervisorName, items] of bySupervisor.entries()) {
        const sheet = workbook.addWorksheet(sanitizeSheetName(supervisorName), {
          views: [{ rightToLeft: true }],
        });

        const itemRows = items.map((item) => item.data);
        const widths = LIVE
          ? mainWidths
          : computeColumnWidths(EXCEL_COLUMNS, itemRows);

        sheet.columns = withWidths(widths);

        const total = items.length + 1 + SUP_EXTRA_ROWS;

        if (LIVE) {
          sheet.getCell("M1").value = supervisorName;

          for (let r = 2; r <= total; r++) {
            const item = items[r - 2];

            sheet.getCell(`L${r}`).value = {
              formula: `IFERROR(MATCH($M$1&"|"&(ROW()-1),${mainRange("L")},0),"")`,
              result: item ? item.index + 1 : "",
            };

            letters.forEach((letter, i) => {
              sheet.getCell(`${letter}${r}`).value = {
                formula: `IF($L${r}="","",INDEX(${mainRange(letter)},$L${r})&"")`,
                result: item ? String(item.data[keys[i]] ?? "") : "",
              };
            });
          }

          sheet.getColumn(12).hidden = true;
          sheet.getColumn(13).hidden = true;
        } else {
          // قيم عادية: قابلة للتعديل والإضافة بحرية
          itemRows.forEach((row) => sheet.addRow(row));
        }

        styleHeaderRow(sheet);
        styleBodyRows(sheet, {
          borderLastRow: items.length + 1,
          styleLastRow: total,
          heights: LIVE
            ? []
            : itemRows.map((row) => computeRowHeight(row, widths)),
        });
        addPeriodConditionalFormatting(sheet, periodColorMap, total);
        if (LIVE) addDynamicBorders(sheet, total);

        setupPrint(sheet, items.length + 1);

        // عمود CRN: Bold + حجم 23 + عرض حسب المحتوى (شيتات المشرفين فقط)
        sheet.getColumn(1).width = computeCrnWidth(itemRows);

        for (let r = 2; r <= total; r++) {
          const row = sheet.getRow(r);
          row.height = Math.max(row.height || 0, CRN_ROW_HEIGHT);
          row.getCell(1).font = CRN_FONT;
        }
      }

      // ===== شيت الأساتذة: أول وآخر فترة لكل أستاذ =====
      const doctorsSheet = workbook.addWorksheet(
        sanitizeSheetName("instructures"),
        {
          views: [{ rightToLeft: true }],
        },
      );

      // تجميع حسب الأستاذ + التاريخ
      const doctorGroups = new Map();

      dataToExport.forEach((a) => {
        const key = `${getProfessorKey(a)}|${getDateValue(a.date)}`;
        if (!doctorGroups.has(key)) doctorGroups.set(key, []);
        doctorGroups.get(key).push(a);
      });

      const doctorsRows = [...doctorGroups.values()].map((list) => {
        const fromOf = (x) => timeToMinutes(getTimeFrom(x), getPeriod(x));

        // الترتيب حسب وقت البداية: الأولى أبكر، والأخيرة أبعد
        const sorted = [...list].sort((x, y) => fromOf(x) - fromOf(y));
        const first = sorted[0];
        const last = sorted[sorted.length - 1];
        const hasSingle = sorted.length === 1;

        return {
          sortDate: getDateValue(first.date),
          sortFrom: fromOf(first),
          professor: getProfessorName(first),
          phone: String(getPhone(first)),
          room: getRoomNumber(first),

          supervisor:
            [
              ...new Set(
                sorted
                  .map(getSupervisorName)
                  .filter((name) => name && name !== "-"),
              ),
            ].join(" / ") || "-",
          date: formatDate(first.date),
          firstPeriod: getPeriod(first),
          firstFrom: formatTime12Hour(getTimeFrom(first), getPeriod(first)),
          firstTo: formatTime12Hour(getTimeTo(first), getPeriod(first)),
          lastPeriod: hasSingle ? "-" : getPeriod(last),
          lastFrom: hasSingle
            ? "-"
            : formatTime12Hour(getTimeFrom(last), getPeriod(last)),
          lastTo: hasSingle
            ? "-"
            : formatTime12Hour(getTimeTo(last), getPeriod(last)),
        };
      });

      doctorsRows.sort(
        (a, b) =>
          a.sortDate.localeCompare(b.sortDate) || a.sortFrom - b.sortFrom,
      );

      const DOCTOR_COLUMNS = [
        { header: "Professor", key: "professor" },
        { header: "Phone", key: "phone" },
        { header: "Studio", key: "room" },
        { header: "Date", key: "date" },
        { header: "First Period", key: "firstPeriod" },
        { header: "From", key: "firstFrom" },
        { header: "Last Period", key: "lastPeriod" },
        { header: "To", key: "lastTo" },
        { header: "Supervisor", key: "supervisor" },
      ];

      doctorsSheet.columns = DOCTOR_COLUMNS.map((col) => {
        const maxLen = doctorsRows.reduce(
          (max, row) => Math.max(max, String(row[col.key] ?? "").length),
          col.header.length,
        );

        return {
          ...col,
          width: Math.min(60, Math.max(14, Math.ceil(maxLen * 1.6) + 4)),
        };
      });

      doctorsRows.forEach((row) => doctorsSheet.addRow(row));

      const doctorsLastRow = doctorsRows.length + 1;

      for (let r = 1; r <= doctorsLastRow; r++) {
        const row = doctorsSheet.getRow(r);
        row.height = r === 1 ? EXCEL_HEADER_HEIGHT : EXCEL_ROW_HEIGHT;

        for (let c = 1; c <= DOCTOR_COLUMNS.length; c++) {
          const cell = row.getCell(c);

          cell.font =
            r === 1
              ? { ...EXCEL_FONT, color: { argb: "FFFFFFFF" } }
              : EXCEL_FONT;
          cell.alignment = {
            vertical: "middle",
            horizontal: "center",
            wrapText: true,
          };
          cell.border = EXCEL_BORDER;

          if (r === 1) {
            cell.fill = {
              type: "pattern",
              pattern: "solid",
              fgColor: { argb: "FF2563EB" },
            };
          }
        }
      }

      // عمود الهاتف: اتجاه من اليسار لليمين + نص + توسيط
      const phoneColIndex =
        DOCTOR_COLUMNS.findIndex((c) => c.key === "phone") + 1;

      doctorsSheet.getColumn(phoneColIndex).eachCell((cell, rowNumber) => {
        cell.alignment = {
          vertical: "middle",
          horizontal: "center",
          wrapText: true,
          readingOrder: "ltr",
        };

        if (rowNumber > 1) cell.numFmt = "@"; // تنسيق نص
      });

      doctorsSheet.pageSetup = {
        paperSize: 9,
        orientation: "landscape",
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
        printTitlesRow: "1:1",
        horizontalCentered: true,
      };

      // شيت مخفي بأسماء المشرفين + قائمة منسدلة

      const listNames = [...bySupervisor.keys()];

      const listSheet = workbook.addWorksheet(LISTS, { state: "hidden" });

      listNames.forEach((name, i) => {
        listSheet.getCell(`A${i + 1}`).value = name;
      });

      for (let r = 2; r <= mainLast; r++) {
        mainSheet.getCell(`J${r}`).dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: [`'${LISTS}'!$A$1:$A$${Math.max(listNames.length, 1)}`],
        };
      }

      // تنزيل الملف

      const buffer = await workbook.xlsx.writeBuffer();

      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      const dateRange = getPlanDateRange(dataToExport);

      link.href = url;
      link.download = `خطة_${dateRange || planId}.xlsx`;

      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("❌ Excel download error:", err);
      alert("❌ حدث خطأ أثناء إنشاء ملف Excel.");
    }
  };

  const downloadExcelFiltered = async () => {
    try {
      if (!filteredPlanData.length) {
        alert("⚠️ لا توجد بيانات لتنزيلها حسب الفلتر الحالي.");
        return;
      }

      const dataToExport = sortForExcel(filteredPlanData);
      const rowsData = dataToExport.map(toExcelRow);

      // الألوان من الخطة كاملة كي تبقى ثابتة حتى مع الفلتر
      const periodColorMap = buildPeriodColorMap(planData);

      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Lecture Supervisor System";
      workbook.created = new Date();

      const sheetTitle = filterSupervisor
        ? `مشرف - ${filterSupervisor}`
        : "الخطة (مفلترة)";

      const cleanTitle = sheetTitle.replace(/[:\\/?*[\]]/g, "").slice(0, 31);

      const sheet = workbook.addWorksheet(cleanTitle || "الخطة", {
        views: [{ rightToLeft: true }],
      });

      const widths = computeColumnWidths(EXCEL_COLUMNS, rowsData);
      const lastRow = rowsData.length + 1;

      sheet.columns = withWidths(widths);
      rowsData.forEach((row) => sheet.addRow(row));

      styleHeaderRow(sheet);
      styleBodyRows(sheet, {
        borderLastRow: lastRow,
        styleLastRow: lastRow,
        heights: rowsData.map((row) => computeRowHeight(row, widths)),
      });
      addPeriodConditionalFormatting(sheet, periodColorMap, lastRow);
      setupPrint(sheet, lastRow);

      const buffer = await workbook.xlsx.writeBuffer();

      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      const dateRange = getPlanDateRange(dataToExport);

      link.href = url;
      link.download = filterSupervisor
        ? `مشرف_${filterSupervisor}_${dateRange || planId}.xlsx`
        : `خطة_${dateRange || planId}_مفلترة.xlsx`;

      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("❌ Excel filtered download error:", err);
      alert("❌ حدث خطأ أثناء إنشاء ملف Excel المفلتر.");
    }
  };

  // =====================================================
  // No Plan
  // =====================================================

  if (!planId) {
    return (
      <div className="plan-empty">
        <div className="empty-icon">📋</div>

        <h2>No Plan Selected</h2>

        <p>Please generate a plan first.</p>
      </div>
    );
  }

  // =====================================================
  // Loading
  // =====================================================

  if (loading) {
    return (
      <div className="plan-loading">
        <div className="loading-spinner" />

        <h3>Loading Plan...</h3>

        <p>Please wait while the plan is being loaded.</p>
      </div>
    );
  }

  // =====================================================
  // Error
  // =====================================================

  if (error) {
    return (
      <div className="plan-error">
        <div className="error-icon">⚠️</div>

        <h2>Unable to Load Plan</h2>

        <p>{error}</p>
      </div>
    );
  }

  // =====================================================
  // Edit Modal helpers (مشتقات عادية، ليست hooks)
  // =====================================================

  const editSaving =
    editingId !== null &&
    savingId !== null &&
    String(savingId) === String(editingId);

  const editAffinityId = editingAssignment
    ? getProfessorAffinitySupervisorId(editingAssignment)
    : null;

  const editSupervisorList = editingShowAllSupervisors
    ? allSupervisorsList
    : supervisors;

  const editInput = (key, props = {}) => (
    <input
      className="edit-input"
      value={editingFields[key] ?? ""}
      onChange={(e) => setEditField(key, e.target.value)}
      disabled={editSaving}
      {...props}
    />
  );

  // =====================================================
  // Render
  // =====================================================

  return (
    <div className="plan-page">
      {/* =================================================
        Header
    ================================================= */}
      <header className="plan-header">
        <div className="plan-header-content">
          <div>
            <div className="plan-eyebrow">LECTURE SUPERVISOR SYSTEM</div>

            <h1>📅 Plan Result</h1>

            <p>Generated supervision schedule</p>
            {readOnly && <p>{isArchive ? "خطة مؤرشفة — للقراءة فقط" : "التعديل غير متاح حتى يتم التحقق من حالة الفصل"}</p>}
          </div>

          {/* Header Actions */}
          <div className="plan-header-actions">
            {/* زر الرجوع للصفحة الرئيسية */}
            <button
              type="button"
              className="back-home-btn"
              onClick={() => navigate(semesterId ? `/plans?semesterId=${semesterId}` : isArchive ? "/semesters" : "/")}
            >
              🏠 الصفحة الرئيسية
            </button>

            {/* حالة الخطة */}
            <span
              className={
                planStatus === "accepted"
                  ? "status-badge status-accepted"
                  : planStatus === "rejected"
                    ? "status-badge status-rejected"
                    : "status-badge status-draft"
              }
            >
              {planStatus === "accepted"
                ? "✅ مقبولة"
                : planStatus === "rejected"
                  ? "❌ مرفوضة"
                  : "📝 مسودة"}
            </span>
          </div>
        </div>
      </header>

      <main className="plan-content">
        {/* Selected Supervisor Banner */}
        {selectedStatsSupervisor && (
          <div className="selected-supervisor-banner">
            <div className="selected-supervisor-info">
              <span className="selected-icon">👤</span>

              <div>
                <span>Showing assignments for</span>

                <strong>{selectedStatsSupervisor}</strong>
              </div>
            </div>

            <button type="button" onClick={clearSupervisorSelection}>
              ✕ Show All Supervisors
            </button>
          </div>
        )}

        {/* Summary Cards */}
        <section className="summary-grid">
          <div className="summary-card blue">
            <div className="summary-icon">📋</div>

            <div>
              <span>Total Assignments</span>
              <strong>{planData.length}</strong>
            </div>
          </div>

          <div className="summary-card purple">
            <div className="summary-icon">👨‍🏫</div>

            <div>
              <span>Professors</span>
              <strong>{totalProfessors}</strong>
            </div>
          </div>
          <div className="summary-card green">
            <div className="summary-icon">👥</div>

            <div>
              <span>Supervisors</span>
              <strong>{supervisorStats.length}</strong>{" "}
            </div>
          </div>
          <div className="summary-card orange">
            <div className="summary-icon">📅</div>

            <div>
              <span>Plan Days</span>
              <strong>{totalDays}</strong>
            </div>
          </div>

          <div className="summary-card teal">
            <div className="summary-icon">⚖️</div>

            <div>
              <span>Fairness Difference</span>
              <strong>{fairness.difference}</strong>
            </div>
          </div>
        </section>

        {/* Filters */}
        {planData.length > 0 && (
          <section className="panel filters-panel">
            <div className="panel-heading">
              <div>
                <h2>🔎 Search & Filters</h2>
                <p>Find and filter plan assignments</p>
              </div>

              <button
                type="button"
                className="clear-btn"
                onClick={clearFilters}
              >
                ✕ Clear
              </button>
            </div>

            <div className="search-wrapper">
              <span className="search-icon">🔍</span>

              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by Session Group, CRN, Course Name, Professor, Supervisor..."
              />

              {search && (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => setSearch("")}
                >
                  ×
                </button>
              )}
            </div>

            <div className="filters-grid">
              {/* Supervisor */}
              <div className="filter-field">
                <label>👥 Supervisor</label>

                <select
                  value={filterSupervisor}
                  onChange={(e) => {
                    setFilterSupervisor(e.target.value);
                    setSelectedStatsSupervisor(e.target.value);
                  }}
                >
                  <option value="">All Selected Supervisors</option>

                  {supervisorOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Professor */}
              <div className="filter-field">
                <label>👨‍🏫 Professor</label>

                <select
                  value={filterProfessor}
                  onChange={(e) => setFilterProfessor(e.target.value)}
                >
                  <option value="">All Professors</option>

                  {professorOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Date */}
              <div className="filter-field">
                <label>📅 Date</label>

                <input
                  type="date"
                  value={filterDate}
                  onChange={(e) => setFilterDate(e.target.value)}
                />
              </div>

              {/* Period */}
              <div className="filter-field">
                <label>🕐 Period</label>

                <select
                  value={filterPeriod}
                  onChange={(e) => setFilterPeriod(e.target.value)}
                >
                  <option value="">All Periods</option>

                  {periodOptions.map((period) => (
                    <option key={period} value={period}>
                      {period}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="filter-result">
              Showing <strong>{filteredPlanData.length}</strong> of{" "}
              <strong>{planData.length}</strong> assignments
            </div>
          </section>
        )}

        {/* Supervisor Statistics */}
        {supervisorStats.length > 0 && (
          <section className="panel statistics-panel">
            <div className="panel-heading">
              <div>
                <h2>👥 Supervisor Statistics</h2>

                <p>Click a supervisor to view only their assignments</p>
              </div>

              <div className="fairness-badge">
                Difference:
                <strong>{fairness.difference}</strong>
              </div>
            </div>

            <div className="stats-table-wrapper">
              <table className="stats-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Supervisor</th>
                    <th>Periods</th>
                    <th>View</th>
                  </tr>
                </thead>

                <tbody>
                  {supervisorStats.map((item, index) => {
                    const isSelected = selectedStatsSupervisor === item.name;

                    return (
                      <tr
                        key={item.id ?? item.name}
                        className={isSelected ? "selected-stat-row" : ""}
                      >
                        <td>
                          <span className="rank-number">{index + 1}</span>
                        </td>

                        <td>
                          <button
                            type="button"
                            className="supervisor-name-button"
                            onClick={() =>
                              handleSupervisorStatsClick(item.name)
                            }
                          >
                            <span className="avatar">
                              {String(item.name).charAt(0)}
                            </span>

                            <span>{item.name}</span>
                          </button>
                        </td>

                        <td>
                          <span className="period-count">{item.count}</span>
                        </td>

                        <td>
                          <button
                            type="button"
                            className={
                              isSelected ? "view-btn active" : "view-btn"
                            }
                            onClick={() =>
                              handleSupervisorStatsClick(item.name)
                            }
                          >
                            {isSelected ? "✓ Viewing" : "View Plan"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Columns */}
        {planData.length > 0 && (
          <section className="panel columns-panel">
            <div className="panel-heading compact">
              <div>
                <h2>👁️ Table Columns</h2>
              </div>
            </div>

            <div className="column-options">
              {[
                ["crn", "CRN"],
                ["courseName", "Course name"],
                ["professor", "Professor"],
                ["phone", "Phone"],
                ["room", "Studio"],
                ["date", "Date"],
                ["period", "Period"],
                ["timeFrom", "From"],
                ["timeTo", "To"],
                ["supervisor", "Supervisor"],
              ].map(([key, label]) => (
                <label
                  key={key}
                  className={
                    visibleColumns[key]
                      ? "column-option active"
                      : "column-option"
                  }
                >
                  <input
                    type="checkbox"
                    checked={visibleColumns[key]}
                    onChange={() => toggleColumn(key)}
                  />

                  <span>{label}</span>
                </label>
              ))}
            </div>
          </section>
        )}

        {/* =================================================
          Assignments
      ================================================= */}
        <section
          id="assignments-section"
          className="panel assignments-panel print-plan-table"
        >
          <div className="panel-heading">
            <div>
              <h2>📋 Assignments</h2>

              <p>
                {selectedStatsSupervisor
                  ? `Assignments for ${selectedStatsSupervisor}`
                  : "Complete supervision plan"}
              </p>
            </div>

            <div className="assignment-count">{filteredPlanData.length}</div>
          </div>

          {!readOnly && selectedAssignments.length > 0 && (
            <div className="bulk-bar bulk-bar-expanded">
              <div className="bulk-bar-top">
                <span className="bulk-bar-count">
                  ✓ {selectedAssignments.length} صف محدد
                </span>

                <div className="bulk-action-tabs">
                  <button
                    type="button"
                    className={`bulk-action-tab ${bulkAction === "supervisor" ? "active" : ""}`}
                    onClick={() => setBulkAction("supervisor")}
                    disabled={bulkSaving || bulkDeleting || bulkMoving}
                  >
                    ✏️ تعديل المشرف
                  </button>

                  <button
                    type="button"
                    className={`bulk-action-tab danger ${bulkAction === "delete" ? "active" : ""}`}
                    onClick={() => setBulkAction("delete")}
                    disabled={bulkSaving || bulkDeleting || bulkMoving}
                  >
                    🗑️ حذف
                  </button>

                  <button
                    type="button"
                    className={`bulk-action-tab ${bulkAction === "move" ? "active" : ""}`}
                    onClick={() => setBulkAction("move")}
                    disabled={bulkSaving || bulkDeleting || bulkMoving}
                  >
                    📤 نقل إلى خطة أخرى
                  </button>
                </div>

                <button
                  type="button"
                  className="bulk-clear-btn"
                  onClick={clearSelection}
                  disabled={bulkSaving || bulkDeleting || bulkMoving}
                >
                  ✕ إلغاء التحديد
                </button>
              </div>

              {/* ===== وضع: تعديل المشرف ===== */}
              {bulkAction === "supervisor" && (
                <div className="bulk-bar-controls">
                  <select
                    value={bulkSupervisor}
                    onChange={(e) => setBulkSupervisor(e.target.value)}
                    disabled={bulkSaving}
                  >
                    <option value="">اختر المشرف الجديد</option>

                    {(bulkShowAllSupervisors
                      ? allSupervisorsList
                      : supervisors
                    ).map((supervisor) => {
                      const id =
                        supervisor?.id ??
                        supervisor?.supervisor_id ??
                        supervisor?.supervisorId;

                      const name =
                        supervisor?.name ??
                        supervisor?.supervisor_name ??
                        supervisor?.supervisorName ??
                        supervisor?.full_name ??
                        "";

                      if (id === null || id === undefined || id === "")
                        return null;

                      return (
                        <option key={String(id)} value={String(id)}>
                          {name}
                        </option>
                      );
                    })}
                  </select>

                  <button
                    type="button"
                    className="bulk-toggle-btn"
                    onClick={() => setBulkShowAllSupervisors((prev) => !prev)}
                    disabled={bulkSaving}
                  >
                    {bulkShowAllSupervisors
                      ? "↩️ المشرفون المختارون فقط"
                      : "👥 عرض جميع المشرفين"}
                  </button>

                  <button
                    type="button"
                    className="bulk-apply-btn"
                    onClick={applyBulkSupervisor}
                    disabled={bulkSaving || !bulkSupervisor}
                  >
                    {bulkSaving ? "⏳ جاري النقل..." : "✓ تطبيق على المحدد"}
                  </button>
                </div>
              )}

              {/* ===== وضع: حذف ===== */}
              {bulkAction === "delete" && (
                <div className="bulk-bar-controls">
                  <span className="bulk-delete-warning">
                    ⚠️ سيتم حذف الصفوف المحددة نهائيًا من هذه الخطة.
                  </span>

                  <button
                    type="button"
                    className="bulk-apply-btn danger"
                    onClick={applyBulkDelete}
                    disabled={bulkDeleting}
                  >
                    {bulkDeleting ? "⏳ جاري الحذف..." : "🗑️ تأكيد الحذف"}
                  </button>
                </div>
              )}

              {/* ===== وضع: نقل إلى خطة أخرى ===== */}
              {bulkAction === "move" && (
                <div className="bulk-bar-controls">
                  <select
                    value={targetPlanId}
                    onChange={(e) => setTargetPlanId(e.target.value)}
                    disabled={bulkMoving}
                  >
                    <option value="">اختر الخطة الهدف</option>

                    {availablePlans.map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {plan.name ?? `خطة #${plan.id}`}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    className="bulk-apply-btn"
                    onClick={applyBulkMove}
                    disabled={bulkMoving || !targetPlanId}
                  >
                    {bulkMoving ? "⏳ جاري النقل..." : "📤 تأكيد النقل"}
                  </button>
                </div>
              )}
            </div>
          )}

          {planData.length > 0 ? (
            <div className="table-container">
              <table className="assignments-table screen-plan-table">
                <thead>
                  <tr>
                    <th className="select-column">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        ref={(el) => {
                          if (el) {
                            el.indeterminate =
                              selectedAssignments.length > 0 &&
                              !allVisibleSelected;
                          }
                        }}
                        onChange={toggleSelectAllVisible}
                        disabled={readOnly || !filteredPlanData.length || bulkSaving}
                        title="تحديد كل الصفوف الظاهرة"
                      />
                    </th>
                    {visibleColumns.crn && <th>CRN</th>}

                    {visibleColumns.courseName && <th>Course name</th>}

                    {visibleColumns.professor && <th>Professor</th>}

                    {visibleColumns.phone && <th>Phone</th>}

                    {visibleColumns.room && <th>Studio</th>}

                    {visibleColumns.date && <th>Date</th>}

                    {visibleColumns.period && <th>Period</th>}

                    {visibleColumns.timeFrom && <th>From</th>}

                    {visibleColumns.timeTo && <th>To</th>}

                    {visibleColumns.supervisor && <th>Supervisor</th>}

                    <th className="action-column">Action</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredPlanData.length > 0 ? (
                    filteredPlanData.map((assignment, index) => {
                      const rowId = getSessionGroupId(assignment);

                      const isEditing =
                        editingId !== null &&
                        rowId !== null &&
                        rowId !== undefined &&
                        String(editingId) === String(rowId);

                      const isRowSelected =
                        rowId !== null &&
                        rowId !== undefined &&
                        selectedRowIds.has(String(rowId));

                      return (
                        <tr
                          key={`${rowId}-${index}`}
                          className={
                            isEditing
                              ? "row-editing"
                              : isRowSelected
                                ? "row-selected"
                                : ""
                          }
                        >
                          <td className="select-column">
                            <input
                              type="checkbox"
                              checked={isRowSelected}
                              onChange={() => toggleRowSelection(rowId)}
                              disabled={
                                readOnly || bulkSaving ||
                                rowId === null ||
                                rowId === undefined
                              }
                            />
                          </td>

                          {visibleColumns.crn && (
                            <td>
                              <span className="crn-text">
                                {assignment.crn ?? "-"}
                              </span>
                            </td>
                          )}

                          {visibleColumns.courseName && (
                            <td>
                              <span className="course-name-text">
                                {getCourseName(assignment)}
                              </span>
                            </td>
                          )}

                          {visibleColumns.professor && (
                            <td>
                              <div className="professor-cell">
                                <span className="professor-dot" />
                                <span>{getProfessorName(assignment)}</span>
                              </div>
                            </td>
                          )}

                          {visibleColumns.phone && (
                            <td>
                              <span className="phone-text" dir="ltr">
                                {getPhone(assignment)}
                              </span>
                            </td>
                          )}

                          {visibleColumns.room && (
                            <td>
                              <span className="period-badge">
                                {getRoomNumber(assignment)}
                              </span>
                            </td>
                          )}

                          {visibleColumns.date && (
                            <td>
                              <span className="date-badge">
                                {formatDate(assignment.date)}
                              </span>
                            </td>
                          )}

                          {visibleColumns.period && (
                            <td>
                              <span className="period-badge">
                                {getPeriod(assignment)}
                              </span>
                            </td>
                          )}

                          {visibleColumns.timeFrom && (
                            <td>
                              <span className="time-badge">
                                {formatTime(getTimeFrom(assignment))}
                              </span>
                            </td>
                          )}

                          {visibleColumns.timeTo && (
                            <td>
                              <span className="time-badge">
                                {formatTime(getTimeTo(assignment))}
                              </span>
                            </td>
                          )}

                          {visibleColumns.supervisor && (
                            <td>
                              <div className="supervisor-cell">
                                <span className="supervisor-avatar">
                                  {String(getSupervisorName(assignment)).charAt(
                                    0,
                                  )}
                                </span>

                                <span>{getSupervisorName(assignment)}</span>
                              </div>
                            </td>
                          )}

                          <td className="action-column">
                            {isEditing ? (
                              <span className="editing-badge">
                                ✏️ قيد التعديل
                              </span>
                            ) : (
                              <button
                                type="button"
                                className="edit-btn"
                                disabled={readOnly}
                                onClick={() => startEditing(assignment)}
                              >
                                ✏️ Edit
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td
                        colSpan={
                          Object.values(visibleColumns).filter(Boolean).length +
                          2
                        }
                        className="no-results"
                      >
                        <div>
                          <span>🔍</span>

                          <strong>No results found</strong>

                          <p>Try changing the filters or search term.</p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>

              {/* PRINT TABLE */}
              <div className="print-only-table">
                <table className="assignments-table print-table">
                  <colgroup>
                    <col className="print-col-crn" />

                    <col className="print-col-course" />

                    <col className="print-col-professor" />
                    <col className="print-col-phone" />
                    <col className="print-col-studio" />

                    <col className="print-col-date" />

                    <col className="print-col-period" />

                    <col className="print-col-time" />

                    <col className="print-col-time" />

                    <col className="print-col-supervisor" />
                  </colgroup>

                  <thead>
                    <tr>
                      <th>CRN</th>

                      <th>Course Name</th>

                      <th>Professor</th>

                      <th>Phone</th>

                      <th>Studio</th>

                      <th>Date</th>

                      <th>Period</th>

                      <th>From</th>

                      <th>To</th>

                      <th>Supervisor</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredPlanData.length > 0 ? (
                      filteredPlanData.map((assignment, index) => {
                        const rowId = getSessionGroupId(assignment);

                        return (
                          <tr key={`print-${rowId}-${index}`}>
                            <td>{assignment.crn ?? "-"}</td>

                            <td className="print-course-name" dir="auto">
                              {getCourseName(assignment)}
                            </td>

                            <td className="print-professor" dir="auto">
                              {getProfessorName(assignment)}
                            </td>

                            <td dir="ltr">{getPhone(assignment)}</td>

                            <td>{getRoomNumber(assignment)}</td>

                            <td>{formatDate(assignment.date)}</td>

                            <td>{getPeriod(assignment)}</td>

                            <td>{formatTime(getTimeFrom(assignment))}</td>

                            <td>{formatTime(getTimeTo(assignment))}</td>

                            <td className="print-supervisor" dir="auto">
                              {getSupervisorName(assignment)}
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan="10" className="print-no-results">
                          No assignments found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="no-plan-data">⚠️ No assignments found.</div>
          )}

          {/* PLAN ACTIONS */}
          <div className="plan-bottom-actions">
            {/* Accept */}
            <button
              type="button"
              className="btn btn-success"
              disabled={readOnly || statusSaving || planStatus === "accepted"}
              onClick={() => changePlanStatus("accepted")}
            >
              <span>✅</span>

              <span>
                {statusSaving && planStatus !== "accepted"
                  ? "جاري الحفظ..."
                  : "قبول الخطة"}
              </span>
            </button>

            {/* Reject */}
            <button
              type="button"
              className="btn btn-danger"
              disabled={readOnly || statusSaving || planStatus === "rejected"}
              onClick={() => changePlanStatus("rejected")}
            >
              <span>❌</span>

              <span>رفض الخطة</span>
            </button>

            {/* Print */}
            <button
              type="button"
              className="btn btn-secondary"
              onClick={printPlan}
            >
              <span>🖨️</span>

              <span>طباعة الخطة</span>
            </button>

            {/* Excel */}
            <button
              type="button"
              className="btn btn-primary"
              onClick={downloadExcel}
            >
              <span>📥</span>
              <span>تحميل الخطة الكاملة</span>
            </button>

            {/* Excel - حسب الفلتر الحالي */}
            <button
              type="button"
              className="btn btn-outline"
              onClick={downloadExcelFiltered}
              disabled={!filteredPlanData.length}
            >
              <span>تحميل حسب الفلتر الحالي</span>
            </button>
          </div>
        </section>

        {/* =================================================
          Rooms Occupancy (يظهر بعد قبول الخطة فقط)
        ================================================= */}
        {planStatus === "accepted" && (
          <section className="panel rooms-occupancy-panel">
            <div className="rooms-print-header">
              <h1>{planName || `خطة #${planId}`}</h1>
              <p>
                {roomsDateLabel && <span>التاريخ: {roomsDateLabel}</span>}
                {planCategory && <span>الفئة: {planCategory}</span>}
              </p>
              <h2>إشغال القاعات</h2>
            </div>

            <div className="panel-heading">
              <div>
                <h2>🏢 إشغال القاعات</h2>
                <p>
                  {planCategory
                    ? `قاعات فئة "${planCategory}" حسب الفترات`
                    : "كل القاعات حسب الفترات"}
                </p>
              </div>

              <button
                type="button"
                className="btn btn-secondary"
                onClick={printRoomsTable}
              >
                <span>🖨️</span>
                <span>طباعة الجدول</span>
              </button>
            </div>

            <div className="rooms-legend">
              <span className="legend-item">
                <i className="legend-dot full" /> مشغولة
              </span>
              <span className="legend-item">
                <i className="legend-dot empty" /> فارغة
              </span>
            </div>

            {roomsOccupancy.rooms.length && roomsOccupancy.periods.length ? (
              <div className="rooms-table-scroll">
                <table className="assignments-table rooms-occupancy-table">
                  <thead>
                    <tr>
                      <th>القاعة</th>

                      {roomsOccupancy.periods.map((p) => (
                        <th key={p.key}>
                          {hasMultipleDates && (
                            <div className="rooms-th-date">
                              {formatDate(p.date)}
                            </div>
                          )}
                          <div>{p.period}</div>
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {roomsOccupancy.rooms.map((room) => (
                      <tr key={room.number}>
                        <td>
                          <strong>{room.number}</strong>
                          {room.tag && (
                            <small className="room-tag">{room.tag}</small>
                          )}
                        </td>

                        {roomsOccupancy.periods.map((p) => {
                          const profs = roomsOccupancy.occupied.get(
                            `${room.number}|${p.date}|${p.period}`,
                          );
                          const isFull = Boolean(profs && profs.size);

                          return (
                            <td key={p.key}>
                              <span
                                className={`room-status ${isFull ? "full" : "empty"}`}
                                title={isFull ? [...profs].join("، ") : "فارغة"}
                              >
                                {room.number}
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="no-plan-data">لا توجد بيانات قاعات لعرضها.</div>
            )}
          </section>
        )}

        {/* Conflicts */}
        <section className="panel conflicts-panel">
          <div className="panel-heading">
            <div>
              <h2>⚠️ Unassigned / Conflicts</h2>

              <p>Items that could not be assigned automatically</p>
            </div>

            <span
              className={
                conflicts.length > 0
                  ? "conflict-count danger"
                  : "conflict-count success"
              }
            >
              {conflicts.length}
            </span>
          </div>

          {conflicts.length > 0 ? (
            <div className="table-container">
              <table className="conflicts-table">
                <thead>
                  <tr>
                    <th>Session Group</th>

                    <th>CRN</th>

                    <th>Date</th>

                    <th>Period</th>

                    <th>From</th>

                    <th>To</th>

                    <th>Reason</th>
                  </tr>
                </thead>

                <tbody>
                  {conflicts.map((conflict, index) => (
                    <tr key={index}>
                      <td>
                        {conflict.session_group_id ?? conflict.group_id ?? "-"}
                      </td>

                      <td>{conflict.crn ?? "-"}</td>

                      <td>{formatDate(conflict.date)}</td>

                      <td>{conflict.period_label ?? conflict.period ?? "-"}</td>

                      <td>
                        {formatTime(
                          conflict.time_from ??
                            conflict.timeFrom ??
                            conflict.from,
                        )}
                      </td>

                      <td>
                        {formatTime(
                          conflict.time_to ?? conflict.timeTo ?? conflict.to,
                        )}
                      </td>

                      <td>
                        <span className="reason-text">
                          {conflict.reason ??
                            conflict.message ??
                            "Unable to assign"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="no-conflicts">
              <div className="success-check">✓</div>

              <div>
                <strong>No conflicts found</strong>

                <p>All assignments were successfully distributed.</p>
              </div>
            </div>
          )}
        </section>
      </main>

      {/* =================================================
        Edit Modal
    ================================================= */}
      {!readOnly && editingAssignment && (
        <div
          className="edit-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !editSaving) cancelEditing();
          }}
        >
          <div className="edit-modal" role="dialog" aria-modal="true">
            <header className="edit-modal-header">
              <div>
                <h3>✏️ تعديل الجلسة</h3>
                <p>
                  {getProfessorName(editingAssignment)} · CRN{" "}
                  {editingAssignment.crn ?? "-"}
                </p>
              </div>

              <button
                type="button"
                className="edit-modal-close"
                onClick={cancelEditing}
                disabled={editSaving}
                aria-label="إغلاق"
              >
                ✕
              </button>
            </header>

            <div className="edit-modal-body">
              {/* ===== بيانات المقرر ===== */}
              <section className="edit-section">
                <h4>📘 بيانات المقرر</h4>

                <div className="edit-grid">
                  <label className="edit-field">
                    <span>CRN</span>
                    {editInput("crn", { dir: "ltr" })}
                  </label>

                  <label className="edit-field span-2">
                    <span>اسم المقرر</span>
                    {editInput("courseName")}
                  </label>

                  <label className="edit-field span-2">
                    <span>الأستاذ</span>
                    {editInput("professorName")}
                  </label>

                  <label className="edit-field">
                    <span>الهاتف</span>
                    {editInput("phone", { dir: "ltr" })}
                  </label>
                </div>
              </section>

              {/* ===== الموعد ===== */}
              <section className="edit-section">
                <h4>🕐 الموعد</h4>

                <div className="edit-grid">
                  <label className="edit-field">
                    <span>التاريخ</span>
                    {editInput("date", { type: "date" })}
                  </label>

                  {/* الفترة: قائمة منسدلة */}
                  <label className="edit-field">
                    <span>الفترة</span>

                    <select
                      className="edit-input"
                      value={editingFields.period ?? ""}
                      onChange={(e) => setEditField("period", e.target.value)}
                      disabled={editSaving}
                    >
                      <option value="">اختر الفترة</option>

                      {editingFields.period &&
                        !periodOptions.includes(editingFields.period) && (
                          <option value={editingFields.period}>
                            {editingFields.period}
                          </option>
                        )}

                      {periodOptions.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="edit-field">
                    <span>من</span>
                    {editInput("timeFrom", {
                      dir: "ltr",
                      placeholder: "08:30 AM",
                    })}
                  </label>

                  <label className="edit-field">
                    <span>إلى</span>
                    {editInput("timeTo", {
                      dir: "ltr",
                      placeholder: "10:00 AM",
                    })}
                  </label>
                </div>
              </section>

              {/* ===== التوزيع ===== */}
              <section className="edit-section">
                <h4>👥 التوزيع</h4>

                <div className="edit-grid">
                  <div className="edit-field">
                    <span>القاعة</span>

                    <select
                      className="edit-input"
                      value={editingRoom}
                      onChange={(e) => setEditingRoom(e.target.value)}
                      disabled={editSaving}
                    >
                      <option value="">اختر القاعة</option>

                      {editingRoom &&
                        !roomOptions.some((r) => r.value === editingRoom) && (
                          <option value={editingRoom}>{editingRoom}</option>
                        )}

                      {roomOptions.map((room) => (
                        <option key={room.value} value={room.value}>
                          {room.label}
                        </option>
                      ))}
                    </select>

                    {LAST_PRIORITY_ROOMS.includes(String(editingRoom)) && (
                      <small className="edit-note warn">
                        ⚠️ قاعة آخر أولوية، تُستخدم فقط عند عدم توفر بديل
                      </small>
                    )}
                  </div>

                  <div className="edit-field span-2">
                    <span className="edit-label-row">
                      المشرف
                      <button
                        type="button"
                        className="edit-scope-btn"
                        onClick={() =>
                          setEditingShowAllSupervisors((prev) => !prev)
                        }
                        disabled={editSaving}
                      >
                        {editingShowAllSupervisors
                          ? "↩️ المختارون فقط"
                          : "👥 عرض الجميع"}
                      </button>
                    </span>

                    <select
                      className="edit-input"
                      value={editingSupervisor ?? ""}
                      onChange={(e) => setEditingSupervisor(e.target.value)}
                      disabled={editSaving}
                    >
                      <option value="">اختر المشرف</option>

                      {editSupervisorList.map((supervisor) => {
                        const id =
                          supervisor?.id ??
                          supervisor?.supervisor_id ??
                          supervisor?.supervisorId;

                        const name =
                          supervisor?.name ??
                          supervisor?.supervisor_name ??
                          supervisor?.supervisorName ??
                          supervisor?.full_name ??
                          "";

                        if (id === null || id === undefined || id === "")
                          return null;

                        return (
                          <option key={String(id)} value={String(id)}>
                            {name}
                            {String(id) === String(editAffinityId) ? " 🔗" : ""}
                          </option>
                        );
                      })}
                    </select>

                    {editAffinityId !== null && (
                      <small className="edit-note warn">
                        ⚠️ هذا الأستاذ مرتبط بمشرف محدد، سيظهر تنبيه عند الحفظ
                      </small>
                    )}
                  </div>
                </div>
              </section>
            </div>

            <footer className="edit-modal-footer">
              <button
                type="button"
                className="edit-cancel-btn"
                onClick={cancelEditing}
                disabled={editSaving}
              >
                إلغاء
              </button>

              <button
                type="button"
                className="edit-save-btn"
                onClick={() => saveAssignment(editingAssignment)}
                disabled={editSaving}
              >
                {editSaving ? "⏳ جاري الحفظ..." : "✓ حفظ التعديلات"}
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
