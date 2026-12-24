import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000",
});
// ==============================
// Plans
// ==============================

export const createPlan = (payload) =>
  api.post("/plan", payload).then((res) => res.data);

export const generatePlan = (
  planId,
  variant = 1,
  minimumPeriodsEnabled = false,
  minimumPeriods = 4,
  twoProfessorsPerSupervisorEnabled = false,
) =>
  api
    .post(`/plan/${planId}/generate`, {
      variant,
      minimumPeriodsEnabled,
      minimumPeriods,
      twoProfessorsPerSupervisorEnabled,
    })
    .then((res) => res.data);

  export const updateProfessorRoom = (
  planId,
  professorId,
  roomNumber,
  professorName,
) =>
  api
    .put(`/plan/${planId}/professor/${professorId}/room`, {
      roomNumber,
      professorName,
    })
    .then((res) => res.data);
export const getPlan = async (planId) => {
  console.log("🔎 getPlan planId:", planId);

  console.log(
    "🔎 getPlan URL:",
    `/plan/${planId}`
  );

  try {
    const res = await api.get(
      `/plan/${planId}`
    );

    console.log(
      "✅ getPlan response:",
      res.data
    );

    return res.data;
  } catch (error) {
    console.error(
      "❌ getPlan API error:",
      error.response?.data || error
    );

    throw error;
  }
};


export const getDeletedPlans = (semesterId = null) =>
  api
    .get("/plan/deleted", {
      params: { semesterId },
    })
    .then((res) => res.data);

export const restorePlan = (planId) => {
  if (!planId || typeof planId !== "string") {
    return Promise.reject(new Error("معرف الخطة غير صحيح."));
  }
  return api.post(`/plan/${planId}/restore`).then((res) => res.data);
};

export const getPlans = (semesterId = null) =>
  api
    .get("/plan", {
      params: { semesterId },
    })
    .then((res) => res.data);

export const getStats = (planId) =>
  api.get(`/plan/${planId}/stats`).then((res) => res.data);


// ==============================
// Plan Status (Accept / Reject)
// ==============================
//
// يفترض وجود Endpoint بالباك اند:
// POST /plan/:id/status  Body: { status: "accepted" | "rejected" | "draft" }
// يرجع { success: true, status }
// ==============================

export const updatePlanStatus = (planId, status) =>
  api
    .post(`/plan/${planId}/status`, { status })
    .then((res) => res.data);

export const acceptPlan = (planId) => updatePlanStatus(planId, "accepted");

export const rejectPlan = (planId) => updatePlanStatus(planId, "rejected");

// ==============================
// Excel Export (Download)
// ==============================
export const getPlanExportUrl = (planId) =>
  `${api.defaults.baseURL}/exports/plan_${planId}.xlsx`;

// ==============================
// Duty Pool
// ==============================

export const setDutyPool = (planId, supervisorIds) =>
  api
    .post(`/plan/${planId}/duty-pool`, { supervisorIds })
    .then((res) => res.data);

// ==============================
// Period Quotas
// ==============================

export const setPeriodQuotas = (planId, supervisors) =>
  api
    .post(`/plan/${planId}/period-quotas`, {
      supervisors,
    })
    .then((res) => res.data);

// ==============================
// Affinities
// ==============================

export const setAffinities = (planId, items) =>
  api
    .post(`/plan/${planId}/affinities`, items)
    .then((res) => res.data);

    export async function setRoomAssignments(planId, rooms) {
  const response = await api.post(`/plan/${planId}/rooms`, { rooms });
  return response.data;
}
// ==============================
// Excel
// ==============================

export const uploadExcel = (formData) =>
  api.post("/excel/upload/excel", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });

export const uploadExcelFromUrl = (body) =>
  api.post("/excel/upload/excel-url", body);

// ==============================
// Supervisors
// ==============================

export const listSupervisors = (activeOnly = true) =>
  api
    .get("/supervisors", { params: activeOnly ? { active: "true" } : {} })
    .then((res) => res.data);

export const getSupervisors = () =>
  api.get("/supervisors").then((res) => res.data);

export const createSupervisor = (payload) =>
  api.post("/supervisors", payload).then((res) => res.data);

export const updateSupervisor = (id, payload) =>
  api.patch(`/supervisors/${id}`, payload).then((res) => res.data);

export const deleteSupervisor = (id) =>
  api.delete(`/supervisors/${id}`).then((res) => res.data);

export const updateSessionGroup = async (planId, sessionGroupId, fields) => {
  const res = await api.patch(
    `/plan/${planId}/session-group/${sessionGroupId}`,
    fields,
  );
  return res.data;
};

// ==============================
// Assignments
// ==============================

export const moveAssignment = (planId, body) =>
  api.patch(`/plan/${planId}/assignments`, body).then((res) => res.data);

export const lockAssignment = (planId, sgId, supId) =>
  api
    .post(`/plan/${planId}/lock`, {
      sessionGroupId: sgId,
      supervisorId: supId,
    })
    .then((res) => res.data);

export const unlockAssignment = (planId, sgId) =>
  api
    .delete(`/plan/${planId}/lock/${sgId}`)
    .then((res) => res.data);


export const deletePlan = (planId) => {
  if (!planId || typeof planId !== "string") {
    return Promise.reject(new Error("معرف الخطة غير صحيح."));
  }

  return api
    .delete(`/plan/${planId}`)
    .then((res) => res.data);
};

export const getAcceptedSupervisorStats = (
  semesterId = null
) =>
  api
    .get("/plan/accepted-supervisor-stats", {
      params: { semesterId },
    })
    .then((res) => res.data);

export const getAssignmentsReport = (
  semesterId = null
) =>
  api
    .get("/plan/assignments-report", {
      params: { semesterId },
    })
    .then((res) => res.data);

export const getInitialSupervisorStats = (
  semesterId = null
) =>
  api
    .get("/supervisor-initial-stats", {
      params: { semesterId },
    })
    .then((res) => res.data);

export const setInitialSupervisorStat = (
  supervisorId,
  initialCount,
  semesterId
) =>
  api
    .put(`/supervisor-initial-stats/${supervisorId}`, {
      initialCount,
      semesterId,
    })
    .then((res) => res.data);

// ==============================
// Rooms
// ==============================


export const listRooms = (onlyActive = false) =>
  api
    .get("/rooms", { params: onlyActive ? { active: "true" } : {} })
    .then((res) => res.data?.data ?? res.data);

export const createRoom = (payload) =>
  api.post("/rooms", payload).then((res) => res.data?.data ?? res.data);

export const updateRoom = (roomId, payload) =>
  api
    .put(`/rooms/${roomId}`, payload)
    .then((res) => res.data?.data ?? res.data);

export const deleteRoom = (roomId) =>
  api.delete(`/rooms/${roomId}`).then((res) => res.data?.data ?? res.data);


export const deleteAssignments = (planId, sessionGroupIds) =>
  api
    .post(`/plan/${planId}/assignments/delete`, { sessionGroupIds })
    .then((res) => res.data);

export const moveAssignmentsToPlan = (planId, targetPlanId, sessionGroupIds) =>
  api
    .post(`/plan/${planId}/assignments/move-to-plan`, {
      targetPlanId,
      sessionGroupIds,
    })
    .then((res) => res.data);

   


// ==============================
// Semesters
// ==============================

export const getSemesters = () =>
  api
    .get("/semesters")
    .then((res) => res.data);

export const getActiveSemester = () =>
  api
    .get("/semesters/active")
    .then((res) => res.data);

export const rolloverSemester = (payload) =>
  api
    .post("/semesters/rollover", payload)
    .then((res) => res.data);
    

  // إلغاء أرشفة الفصل بالكامل

export const reopenSemester = (
  semesterId,
  currentSemesterId
) =>
  api
    .post(`/semesters/${semesterId}/reopen`, {
      currentSemesterId,
    })
    .then((res) => res.data);


// جلب الخطط المتاحة للاسترجاع

export const getRecoverablePlans = (
  semesterId
) =>
  api
    .get(
      `/semesters/${semesterId}/recoverable-plans`
    )
    .then((res) => res.data);


// استرجاع الخطط المحددة

export const restoreSelectedPlans = (
  semesterId,
  currentSemesterId,
  planIds
) =>
  api
    .post(
      `/semesters/${semesterId}/restore-plans`,
      {
        currentSemesterId,
        planIds,
      }
    )
    .then((res) => res.data);
export default api;