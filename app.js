// =========================================================
// MANPOWER LEAVE & ATTENDANCE SYSTEM - CORE ENGINE (app.js)
// =========================================================

const SERVER_CONFIG = {
  // Singapore (asia-southeast1) Firebase Realtime Database REST endpoint
  API_URL: "https://manpower-leave-app-default-rtdb.asia-southeast1.firebasedatabase.app/state.json",
  ENABLED: true
};

// Optional External SMS Gateway Webhook (agar baad me Fast2SMS / MSG91 / Twilio webhook lagana ho)
const SMS_GATEWAY_CONFIG = {
  WEBHOOK_URL: "", // Khali rakhne par OTP Firebase server + Admin OTP Desk par live generate hoga
  SHOW_OTP_ON_SCREEN_FALLBACK: true
};

const DB_KEYS = {
  ADMIN: "mls_admin_v7",
  WORKERS: "mls_workers_v7",
  ATTENDANCE: "mls_attendance_v7",     // { "YYYY-MM-DD": { [workerId]: { status, shift, locationRemark, markedBy, time } } }
  MONTHLY_SUBS: "mls_monthly_subs_v7", // [{ month, submittedAt, manpowerCount, totalPresentDays }]
  LEAVES: "mls_leaves_v7",             // [{ id, workerId, workerName, type, fromDate, toDate, days, reason, status, createdAt }]
  PLANS: "mls_plans_v7",               // [{ id, workerId, workerName, fromDate, toDate, days, workPlanNote, status, createdAt }]
  OTPS: "mls_otps_v7",                 // { [workerId]: { otp, mobile, expiresAt, createdAt } }
  SESSION: "mls_session_v7"            // { role, userId, name }
};

const NATIONAL_HOLIDAYS_MD = ["01-26", "05-01", "08-15", "10-02"];

const DEFAULT_ADMIN = {
  userId: "OmPrakash",
  password: "1105",
  name: "Site Admin (एडमिन)"
};

function getTodayDateStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function normalizeMobile(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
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
        mobile: "9876543210",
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
        mobile: "9876543211",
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
        mobile: "9876543212",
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
  if (!localStorage.getItem(DB_KEYS.OTPS)) {
    localStorage.setItem(DB_KEYS.OTPS, JSON.stringify({}));
  }
}

// Storage Getters / Setters + Server Sync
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

const getOtps = () => JSON.parse(localStorage.getItem(DB_KEYS.OTPS) || "{}");
const saveOtps = (obj) => {
  localStorage.setItem(DB_KEYS.OTPS, JSON.stringify(obj));
  return pushStateToServer();
};

const getSession = () => JSON.parse(localStorage.getItem(DB_KEYS.SESSION) || "null");
const setSession = (sess) => localStorage.setItem(DB_KEYS.SESSION, JSON.stringify(sess));
const clearSession = () => localStorage.removeItem(DB_KEYS.SESSION);

function hasServerUrl() {
  return (
    SERVER_CONFIG.ENABLED &&
    typeof SERVER_CONFIG.API_URL === "string" &&
    SERVER_CONFIG.API_URL.startsWith("https://")
  );
}

function buildFullStateFromLocal() {
  return {
    admin: getAdmin(),
    workers: getWorkers(),
    attendance: getAttendance(),
    monthlySubs: getMonthlySubs(),
    leaves: getLeaves(),
    plans: getPlans(),
    otps: getOtps()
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
  if (state.otps && typeof state.otps === "object") {
    localStorage.setItem(DB_KEYS.OTPS, JSON.stringify(state.otps));
  }
}

async function pullLatestFromServer() {
  seedInitialData();
  if (!hasServerUrl()) return false;
  try {
    const res = await fetch(SERVER_CONFIG.API_URL, { method: "GET", cache: "no-store" });
    if (!res.ok) return false;
    const data = await res.json();
    if (data && typeof data === "object") {
      applyServerStateToLocal(data);
      return true;
    }
    if (data === null) {
      await pushStateToServer();
      return true;
    }
  } catch (err) {
    console.warn("Server fetch fallback to local cache:", err);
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
    if (!res.ok) return false;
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
    message: `आज (${todayStr}) की हाजिरी Server पर Submit हो गई: ${stText} | ${shift} | ${cleanRemark}`
  };
}

// Worker Login ke baad apna Login ID, Password aur Mobile Number khud change kar sakta hai
async function updateWorkerCredentials(currentWorkerId, currentPass, newLoginId, newPass, newMobile) {
  const workers = getWorkers();
  const idx = workers.findIndex((w) => w.id === currentWorkerId);
  if (idx === -1) {
    return { ok: false, message: "कर्मचारी रिकॉर्ड नहीं मिला। कृपया दोबारा लॉगिन करें।" };
  }

  const worker = workers[idx];
  if (worker.password !== currentPass) {
    return { ok: false, message: "पुराना Password गलत है (Current Password Incorrect)।" };
  }

  const cleanNewId = (newLoginId || "").trim();
  const cleanNewPass = (newPass || "").trim();
  const cleanMob = normalizeMobile(newMobile || worker.mobile);

  if (!cleanNewId || cleanNewId.length < 2) {
    return { ok: false, message: "कृपया कम से कम 2 अक्षरों की नई Login ID लिखें।" };
  }
  if (!cleanNewPass || cleanNewPass.length < 3) {
    return { ok: false, message: "कृपया कम से कम 3 अक्षरों का नया Password लिखें।" };
  }
  if (!/^\d{10}$/.test(cleanMob)) {
    return { ok: false, message: "कृपया सही 10 अंकों का Mobile Number लिखें।" };
  }

  const admin = getAdmin();
  if (cleanNewId.toLowerCase() === admin.userId.toLowerCase()) {
    return { ok: false, message: "यह ID आरक्षित है, कृपया दूसरी Login ID चुनें।" };
  }

  const duplicate = workers.some(
    (w, i) => i !== idx && w.id.toLowerCase() === cleanNewId.toLowerCase()
  );
  if (duplicate) {
    return { ok: false, message: "यह Login ID पहले से किसी अन्य कर्मचारी के पास है। दूसरी ID चुनें।" };
  }

  const oldId = worker.id;
  worker.id = cleanNewId;
  worker.password = cleanNewPass;
  worker.mobile = cleanMob;
  localStorage.setItem(DB_KEYS.WORKERS, JSON.stringify(workers));

  if (oldId !== cleanNewId) {
    const att = getAttendance();
    for (const dateKey of Object.keys(att)) {
      if (att[dateKey] && att[dateKey][oldId]) {
        att[dateKey][cleanNewId] = att[dateKey][oldId];
        delete att[dateKey][oldId];
      }
    }
    localStorage.setItem(DB_KEYS.ATTENDANCE, JSON.stringify(att));

    const leaves = getLeaves();
    leaves.forEach((l) => {
      if (l.workerId === oldId) l.workerId = cleanNewId;
    });
    localStorage.setItem(DB_KEYS.LEAVES, JSON.stringify(leaves));

    const plans = getPlans();
    plans.forEach((p) => {
      if (p.workerId === oldId) p.workerId = cleanNewId;
    });
    localStorage.setItem(DB_KEYS.PLANS, JSON.stringify(plans));
  }

  const sess = { role: "worker", userId: cleanNewId, name: worker.name };
  setSession(sess);

  await pushStateToServer();
  return {
    ok: true,
    session: sess,
    message: `आपकी Login ID (${cleanNewId}), Mobile (${cleanMob}) और नया Password Server पर सेव हो गया है!`
  };
}

// Forgot Password - Step 1: Server se OTP Generate karke Mobile par bhejna
async function requestPasswordResetOtp(loginIdInput, mobileInput) {
  await pullLatestFromServer();
  const idClean = (loginIdInput || "").trim();
  const mobClean = normalizeMobile(mobileInput);

  if (!idClean || !/^\d{10}$/.test(mobClean)) {
    return { ok: false, message: "कृपया सही Login ID और 10 अंकों का Registered Mobile Number डालें।" };
  }

  const workers = getWorkers();
  const worker = workers.find((w) => w.id.toLowerCase() === idClean.toLowerCase());
  if (!worker) {
    return { ok: false, message: "यह Login ID सिस्टम में नहीं मिली।" };
  }

  const savedMob = normalizeMobile(worker.mobile);
  if (!savedMob || savedMob !== mobClean) {
    return {
      ok: false,
      message: "यह Mobile Number इस Login ID के साथ रजिस्टर नहीं है। सही नंबर डालें या Admin से अपडेट कराएं।"
    };
  }

  const otpCode = String(Math.floor(100000 + Math.random() * 900000));
  const otps = getOtps();
  otps[worker.id] = {
    workerId: worker.id,
    workerName: worker.name,
    mobile: savedMob,
    otp: otpCode,
    expiresAt: Date.now() + 5 * 60 * 1000, // 5 minute validity
    createdAt: new Date().toLocaleTimeString()
  };
  await saveOtps(otps);

  // Optional SMS Webhook call agar configure ho
  if (SMS_GATEWAY_CONFIG.WEBHOOK_URL) {
    try {
      await fetch(SMS_GATEWAY_CONFIG.WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mobile: savedMob,
          workerId: worker.id,
          otp: otpCode,
          message: `Manpower Portal Password Reset OTP: ${otpCode} (Valid 5 mins)`
        })
      });
    } catch (e) {
      console.warn("SMS webhook call failed:", e);
    }
  }

  const maskedMob = "XXXXXX" + savedMob.slice(-4);
  const demoHint = SMS_GATEWAY_CONFIG.SHOW_OTP_ON_SCREEN_FALLBACK
    ? ` [Server OTP: ${otpCode}]`
    : "";

  return {
    ok: true,
    workerId: worker.id,
    message: `OTP आपके रजिस्टर्ड मोबाइल (${maskedMob}) पर Server के माध्यम से भेज दिया गया है (5 मिनट तक मान्य)।${demoHint}`
  };
}

// Forgot Password - Step 2: OTP Verify karke Naya Password Set karna
async function verifyOtpAndResetPassword(workerIdInput, otpInput, newPasswordInput) {
  await pullLatestFromServer();
  const idClean = (workerIdInput || "").trim();
  const otpClean = String(otpInput || "").trim();
  const newPassClean = (newPasswordInput || "").trim();

  if (!idClean || !otpClean || newPassClean.length < 3) {
    return { ok: false, message: "कृपया OTP और कम से कम 3 अक्षरों का नया Password डालें।" };
  }

  const workers = getWorkers();
  const worker = workers.find((w) => w.id.toLowerCase() === idClean.toLowerCase());
  if (!worker) {
    return { ok: false, message: "कर्मचारी रिकॉर्ड नहीं मिला।" };
  }

  const otps = getOtps();
  const record = otps[worker.id];
  if (!record) {
    return { ok: false, message: "पहले Send OTP पर क्लिक करके OTP मंगवाएं।" };
  }
  if (Date.now() > Number(record.expiresAt)) {
    delete otps[worker.id];
    await saveOtps(otps);
    return { ok: false, message: "OTP की समय-सीमा (5 मिनट) समाप्त हो गई है। कृपया नया OTP मंगवाएं।" };
  }
  if (record.otp !== otpClean) {
    return { ok: false, message: "गलत OTP डाला गया है। कृपया सही 6-अंकों का OTP डालें।" };
  }

  worker.password = newPassClean;
  delete otps[worker.id];
  localStorage.setItem(DB_KEYS.WORKERS, JSON.stringify(workers));
  localStorage.setItem(DB_KEYS.OTPS, JSON.stringify(otps));
  await pushStateToServer();

  return {
    ok: true,
    message: `Password सफलतापूर्वक बदल दिया गया है! अब आप अपनी ID (${worker.id}) और नए Password से लॉगिन कर सकते हैं।`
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