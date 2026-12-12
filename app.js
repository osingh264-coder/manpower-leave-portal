// =========================================================
// MANPOWER LEAVE & ATTENDANCE SYSTEM - CORE ENGINE (app.js)
// =========================================================

const SERVER_CONFIG = {
  // Apna Firebase Realtime Database URL yahan dalein (aakhir me /state.json lagayein):
  API_URL: "https://YOUR-PROJECT-ID-default-rtdb.asia-southeast1.firebasedatabase.app/state.json",
  ENABLED: true
};

const DB_KEYS = {
  ADMIN: "mls_admin_v6",
  WORKERS: "mls_workers_v6",
  ATTENDANCE: "mls_attendance_v6",     // { "YYYY-MM-DD": { [workerId]: { status, shift, locationRemark, markedBy, time } } }
  MONTHLY_SUBS: "mls_monthly_subs_v6", // [{ month, submittedAt, manpowerCount, totalPresentDays }]
  LEAVES: "mls_leaves_v6",             // [{ id, workerId, workerName, type, fromDate, toDate, days, reason, status, createdAt }]
  PLANS: "mls_plans_v6",               // [{ id, workerId, workerName, fromDate, toDate, days, workPlanNote, status, createdAt }]
  SESSION: "mls_session_v6"            // { role, userId, name }
};

const NATIONAL_HOLIDAYS_MD = ["01-26", "05-01", "08-15", "10-02"];

const DEFAULT_ADMIN = {
  userId: "admin",
  password: "password123",
  name: "Site Admin (एडमिन)"
};

// Local device की आज की तारीख (YYYY-MM-DD)
function getTodayDateStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function seedInitialData() {
  if (!localStorage.getItem(DB_KEYS.ADMIN)) {
    localStorage.setItem(DB_KEYS.ADMIN, JSON.stringify(DEFAULT_ADMIN));
  }

  if (!localStorage.getItem(DB_KEYS.WORKERS)) {
    const sampleWorkers = [
      {
        id: "W001",
        password: "123",
        name: "Rajesh Kumar (राजेश कुमार)",
        trade: "Technician (टेक्नीशियन)",
        basePresentDays: 145,
        adjPL: 0,
        adjCL: 0,
        adjFL: 0,
        usedPL: 2,
        usedCL: 1,
        usedFL: 0
      },
      {
        id: "W002",
        password: "123",
        name: "Sunil Mahato (सुनील महतो)",
        trade: "Helper (हेल्पर)",
        basePresentDays: 78,
        adjPL: 0,
        adjCL: 1,
        adjFL: 0,
        usedPL: 0,
        usedCL: 0,
        usedFL: 0
      },
      {
        id: "W003",
        password: "123",
        name: "Anil Oraon (अनिल उरांव)",
        trade: "Operator (ऑपरेटर)",
        basePresentDays: 42,
        adjPL: 0,
        adjCL: 0,
        adjFL: 0,
        usedPL: 0,
        usedCL: 0,
        usedFL: 0
      }
    ];
    localStorage.setItem(DB_KEYS.WORKERS, JSON.stringify(sampleWorkers));
  }

  if (!localStorage.getItem(DB_KEYS.ATTENDANCE)) {
    const today = getTodayDateStr();
    const initialAtt = {
      [today]: {
        W001: { status: "P", shift: "Shift A (शिफ्ट A)", locationRemark: "Gate-2 Boom Barrier (गेट-2)", markedBy: "admin", time: "08:00" },
        W002: { status: "P", shift: "Shift A (शिफ्ट A)", locationRemark: "Signal Post Line (सिग्नल लाइन)", markedBy: "admin", time: "08:02" },
        W003: { status: "A", shift: "-", locationRemark: "-", markedBy: "admin", time: "08:05" }
      }
    };
    localStorage.setItem(DB_KEYS.ATTENDANCE, JSON.stringify(initialAtt));
  }

  if (!localStorage.getItem(DB_KEYS.MONTHLY_SUBS)) {
    localStorage.setItem(DB_KEYS.MONTHLY_SUBS, JSON.stringify([]));
  }

  if (!localStorage.getItem(DB_KEYS.LEAVES)) {
    localStorage.setItem(DB_KEYS.LEAVES, JSON.stringify([]));
  }

  if (!localStorage.getItem(DB_KEYS.PLANS)) {
    localStorage.setItem(DB_KEYS.PLANS, JSON.stringify([]));
  }
}

// Storage Getters / Setters
const getAdmin = () => JSON.parse(localStorage.getItem(DB_KEYS.ADMIN) || JSON.stringify(DEFAULT_ADMIN));
const saveAdmin = (obj) => {
  localStorage.setItem(DB_KEYS.ADMIN, JSON.stringify(obj));
  return pushStateToServer();
};

const getWorkers = () => JSON.parse(localStorage.getItem(DB_KEYS.WORKERS) || "[]");
const saveWorkers = (arr) => {
  localStorage.setItem(DB_KEYS.WORKERS, JSON.stringify(arr));
  return pushStateToServer();
};

const getAttendance = () => JSON.parse(localStorage.getItem(DB_KEYS.ATTENDANCE) || "{}");
const saveAttendance = (obj) => {
  localStorage.setItem(DB_KEYS.ATTENDANCE, JSON.stringify(obj));
  return pushStateToServer();
};

const getMonthlySubs = () => JSON.parse(localStorage.getItem(DB_KEYS.MONTHLY_SUBS) || "[]");
const saveMonthlySubs = (arr) => {
  localStorage.setItem(DB_KEYS.MONTHLY_SUBS, JSON.stringify(arr));
  return pushStateToServer();
};

const getLeaves = () => JSON.parse(localStorage.getItem(DB_KEYS.LEAVES) || "[]");
const saveLeaves = (arr) => {
  localStorage.setItem(DB_KEYS.LEAVES, JSON.stringify(arr));
  return pushStateToServer();
};

const getPlans = () => JSON.parse(localStorage.getItem(DB_KEYS.PLANS) || "[]");
const savePlans = (arr) => {
  localStorage.setItem(DB_KEYS.PLANS, JSON.stringify(arr));
  return pushStateToServer();
};

const getSession = () => JSON.parse(localStorage.getItem(DB_KEYS.SESSION) || "null");
const setSession = (sess) => localStorage.setItem(DB_KEYS.SESSION, JSON.stringify(sess));
const clearSession = () => localStorage.removeItem(DB_KEYS.SESSION);

// Server Sync Helpers (Firebase Realtime Database REST API)
function hasServerUrl() {
  return (
    SERVER_CONFIG.ENABLED &&
    typeof SERVER_CONFIG.API_URL === "string" &&
    SERVER_CONFIG.API_URL.startsWith("https://") &&
    !SERVER_CONFIG.API_URL.includes("YOUR-PROJECT-ID")
  );
}

function buildFullStateFromLocal() {
  return {
    admin: getAdmin(),
    workers: getWorkers(),
    attendance: getAttendance(),
    monthlySubs: getMonthlySubs(),
    leaves: getLeaves(),
    plans: getPlans()
  };
}

function applyServerStateToLocal(state) {
  if (!state || typeof state !== "object") return;
  if (state.admin) localStorage.setItem(DB_KEYS.ADMIN, JSON.stringify(state.admin));
  if (Array.isArray(state.workers)) localStorage.setItem(DB_KEYS.WORKERS, JSON.stringify(state.workers));
  if (state.attendance && typeof state.attendance === "object") {
    localStorage.setItem(DB_KEYS.ATTENDANCE, JSON.stringify(state.attendance));
  }
  if (Array.isArray(state.monthlySubs)) {
    localStorage.setItem(DB_KEYS.MONTHLY_SUBS, JSON.stringify(state.monthlySubs));
  }
  if (Array.isArray(state.leaves)) localStorage.setItem(DB_KEYS.LEAVES, JSON.stringify(state.leaves));
  if (Array.isArray(state.plans)) localStorage.setItem(DB_KEYS.PLANS, JSON.stringify(state.plans));
}

async function pullLatestFromServer() {
  seedInitialData();
  if (!hasServerUrl()) return false;
  try {
    const res = await fetch(SERVER_CONFIG.API_URL, { method: "GET" });
    const data = await res.json();
    if (data && typeof data === "object") {
      applyServerStateToLocal(data);
      return true;
    }
    // Agar database abhi bilkul khali (null) hai to initial data server par seed kar dein
    if (data === null) {
      await pushStateToServer();
      return true;
    }
  } catch (err) {
    console.warn("Server fetch warning:", err);
  }
  return false;
}

async function pushStateToServer() {
  if (!hasServerUrl()) return false;
  try {
    const res = await fetch(SERVER_CONFIG.API_URL, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildFullStateFromLocal())
    });
    const saved = await res.json();
    if (saved && typeof saved === "object") {
      applyServerStateToLocal(saved);
      return true;
    }
  } catch (err) {
    console.warn("Server push warning:", err);
  }
  return false;
}

function normalizeAttEntry(entry) {
  if (!entry) return { status: "A", shift: "-", locationRemark: "-", markedBy: "system", time: "" };
  if (typeof entry === "string") return { status: entry, shift: "General Shift (सामान्य)", locationRemark: "-", markedBy: "admin", time: "" };
  return {
    status: entry.status || "A",
    shift: entry.shift || "-",
    locationRemark: entry.locationRemark || "-",
    markedBy: entry.markedBy || "admin",
    time: entry.time || ""
  };
}

// Worker केवल आज (Same Day / Present Day) की ही Attendance भर सकता है
// Backdate या Future date का entry ब्लॉक है
function submitWorkerTodayAttendance(workerId, submittedDateStr, statusVal, shift, locationRemark) {
  const todayStr = getTodayDateStr();

  if (submittedDateStr && submittedDateStr !== todayStr) {
    return {
      ok: false,
      message: `Backdate / अन्य तारीख की हाजिरी मान्य नहीं है! केवल आज (${todayStr}) की हाजिरी भरें।`
    };
  }

  if (!statusVal || !shift) {
    return { ok: false, message: "कृपया Attendance (उपस्थिति) और Duty Shift चुनें।" };
  }

  const cleanRemark = (locationRemark || "").trim();
  if (!cleanRemark) {
    return { ok: false, message: "कृपया Remarks / Job Location (रिमार्क्स / कार्य स्थल) लिखें।" };
  }

  const att = getAttendance();
  if (!att[todayStr]) att[todayStr] = {};

  const nowTime = new Date().toTimeString().slice(0, 5);
  att[todayStr][workerId] = {
    status: statusVal,
    shift: statusVal === "P" ? shift : "-",
    locationRemark: cleanRemark,
    markedBy: "worker",
    time: nowTime
  };
  saveAttendance(att);

  const stText = statusVal === "P" ? "Present (उपस्थित)" : "Absent (अनुपस्थित)";
  return {
    ok: true,
    message: `आज (${todayStr}) की हाजिरी Submit हो गई: ${stText} | ${shift} | ${cleanRemark}`
  };
}

// Auth Helpers
function loginUser(userId, password) {
  seedInitialData();
  const idClean = userId.trim();
  const admin = getAdmin();

  if (idClean.toLowerCase() === admin.userId.toLowerCase() && password === admin.password) {
    const sess = { role: "admin", userId: admin.userId, name: admin.name };
    setSession(sess);
    return { ok: true, session: sess };
  }

  const workers = getWorkers();
  const worker = workers.find(
    (w) => w.id.toLowerCase() === idClean.toLowerCase() && w.password === password
  );

  if (worker) {
    const sess = { role: "worker", userId: worker.id, name: worker.name };
    setSession(sess);
    return { ok: true, session: sess };
  }

  return { ok: false, message: "Invalid Login ID या Password (लॉगिन आईडी या पासवर्ड गलत है)।" };
}

function logoutUser() {
  clearSession();
  window.location.href = "index.html";
}

function getLoggedPresentCount(workerId) {
  const att = getAttendance();
  let count = 0;
  for (const dateKey of Object.keys(att)) {
    const rec = normalizeAttEntry(att[dateKey][workerId]);
    if (rec.status === "P") count += 1;
  }
  return count;
}

// Rule Calculation:
// PL / EL: हर 20 दिन पर 1 (Max 15/year)
// CL: हर 35 दिन पर 1 (Max 7/year)
// FL: हर 60 दिन पर 1 (Max 4/year)
function calculateWorkerLeave(worker) {
  const loggedP = getLoggedPresentCount(worker.id);
  const totalPresent = Math.max(0, (Number(worker.basePresentDays) || 0) + loggedP);

  const earnedPL = Math.min(15, Math.floor(totalPresent / 20));
  const earnedCL = Math.min(7, Math.floor(totalPresent / 35));
  const earnedFL = Math.min(4, Math.floor(totalPresent / 60));

  const adjPL = Number(worker.adjPL) || 0;
  const adjCL = Number(worker.adjCL) || 0;
  const adjFL = Number(worker.adjFL) || 0;

  const usedPL = Math.max(0, Number(worker.usedPL) || 0);
  const usedCL = Math.max(0, Number(worker.usedCL) || 0);
  const usedFL = Math.max(0, Number(worker.usedFL) || 0);

  const totalPL = Math.max(0, earnedPL + adjPL);
  const totalCL = Math.max(0, earnedCL + adjCL);
  const totalFL = Math.max(0, earnedFL + adjFL);

  return {
    basePresentDays: Number(worker.basePresentDays) || 0,
    loggedPresentDays: loggedP,
    totalPresent,
    earned: { PL: earnedPL, CL: earnedCL, FL: earnedFL },
    adj: { PL: adjPL, CL: adjCL, FL: adjFL },
    total: { PL: totalPL, CL: totalCL, FL: totalFL },
    used: { PL: usedPL, CL: usedCL, FL: usedFL },
    balance: {
      PL: Math.max(0, totalPL - usedPL),
      CL: Math.max(0, totalCL - usedCL),
      FL: Math.max(0, totalFL - usedFL)
    },
    nextIn: {
      PL: earnedPL >= 15 ? 0 : 20 - (totalPresent % 20),
      CL: earnedCL >= 7 ? 0 : 35 - (totalPresent % 35),
      FL: earnedFL >= 4 ? 0 : 60 - (totalPresent % 60)
    }
  };
}

function calcDaysBetween(fromStr, toStr) {
  if (!fromStr || !toStr) return 0;
  const d1 = new Date(fromStr + "T00:00:00");
  const d2 = new Date(toStr + "T00:00:00");
  if (isNaN(d1) || isNaN(d2) || d2 < d1) return 0;
  return Math.floor((d2 - d1) / (1000 * 60 * 60 * 24)) + 1;
}

function isNationalHolidayDate(dateStr) {
  if (!dateStr || dateStr.length < 10) return false;
  return NATIONAL_HOLIDAYS_MD.includes(dateStr.slice(5));
}

seedInitialData();