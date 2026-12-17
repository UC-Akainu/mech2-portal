import React, { useState, useEffect, useMemo } from 'react';
import { initializeApp } from 'firebase/app';
import {
getAuth,
GoogleAuthProvider,
signInWithPopup,
signOut,
onAuthStateChanged
} from 'firebase/auth';
import {
getFirestore,
doc,
getDoc,
setDoc,
onSnapshot
} from 'firebase/firestore';
import {
Shield, ShieldAlert, User, Sun, Moon, Bell, Calendar, Clock,
RefreshCw, CheckSquare, Square, ExternalLink, Plus, Trash2,
Edit3, Save, X, Send, ClipboardList, Award, Users, UserCheck,
AlertTriangle, CheckCircle2, Info, Sparkles, LogOut, Lock
} from 'lucide-react';

// ============================================================================
// Firebase 本番設定（twomhp-c827c）
// ============================================================================
const firebaseConfig = {
apiKey: "AIzaSyCKtGB6PUcRVa2QSvind68k5HOC9d2vLuA",
authDomain: "twomhp-c827c.firebaseapp.com",
projectId: "twomhp-c827c",
storageBucket: "twomhp-c827c.firebasestorage.app",
messagingSenderId: "794168387618",
appId: "1:794168387618:web:804b8cc86154bd36a7027b"
};

const MAIN_ADMIN_EMAIL = "y.tanaka220104@gmail.com";
const MAX_WHITELIST_USERS = 50;

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();

// ============================================================================
// ユーティリティ関数
// ============================================================================
const getFutureDateStr = (daysFromNow) => {
const d = new Date();
d.setDate(d.getDate() + daysFromNow);
const y = d.getFullYear();
const m = String(d.getMonth() + 1).padStart(2, '0');
const day = String(d.getDate()).padStart(2, '0');
return ${y}-${m}-${day};
};

const getTodayStr = () => getFutureDateStr(0);

const getDaysRemaining = (targetDateStr) => {
if (!targetDateStr) return 0;
const today = new Date();
today.setHours(0, 0, 0, 0);
const target = new Date(targetDateStr);
target.setHours(0, 0, 0, 0);
const diff = target.getTime() - today.getTime();
return Math.ceil(diff / (1000 * 60 * 60 * 24));
};

const formatRemainingTime = (expiresAt) => {
if (!expiresAt) return '無期限';
const diff = expiresAt - Date.now();
if (diff <= 0) return '期限切れ';
const sec = Math.floor(diff / 1000);
if (sec < 60) return 残り ${sec}秒;
const min = Math.floor(sec / 60);
if (min < 60) return 残り ${min}分;
const hours = Math.floor(min / 60);
if (hours < 24) return 残り ${hours}時間;
const days = Math.floor(hours / 24);
return 残り ${days}日;
};

// ============================================================================
// 初期データ（クリーンな初期状態）
// ============================================================================
const INITIAL_DATA = {
monthlyGoal: '今月のクラス目標を設定してください',
exams: [],
timetable: {
mon: ['', '', '', '', '', '', ''],
tue: ['', '', '', '', '', '', ''],
wed: ['', '', '', '', '', '', ''],
thu: ['', '', '', '', '', '', ''],
fri: ['', '', '', '', '', '', '']
},
dayItems: {
mon: '',
tue: '',
wed: '',
thu: '',
fri: ''
},
scheduleChanges: [],
announcements: [],
assignments: [],
events: {
4: [], 5: [], 6: [], 7: [], 8: [], 9: [],
10: [], 11: [], 12: [], 1: [], 2: [], 3: []
},
cleaning: {
nextSwitchDate: getFutureDateStr(7),
intervalDays: 7,
groups: []
},
dayDuty: {
currentNumber: 1,
tasks: [
{ id: 'dt1', label: '朝HR前の黒板消し・チョーク補充' },
{ id: 'dt2', label: '授業ごとの黒板清掃・プロジェクター電源確認' },
{ id: 'dt3', label: '学級日誌の記入・放課後に職員室へ提出' },
{ id: 'dt4', label: '帰りのHR後の窓施錠・エアコン/照明OFF確認' }
]
},
absences: [],
users: [
{ id: 'u1', num: '01', name: 'メイン管理者', email: MAIN_ADMIN_EMAIL, role: 'main_admin', expiresAt: null }
]
};

const DAY_LABELS = {
mon: '月曜',
tue: '火曜',
wed: '水曜',
thu: '木曜',
fri: '金曜'
};

const MONTHS_ORDER = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3];

export default function App() {
const [authUser, setAuthUser] = useState(null);
const [authLoading, setAuthLoading] = useState(true);
const [isAllowedUser, setIsAllowedUser] = useState(false);
const [authError, setAuthError] = useState('');

const [darkMode, setDarkMode] = useState(false);
const [portalData, setPortalData] = useState(INITIAL_DATA);
const [currentUserId, setCurrentUserId] = useState('u1');
const [nowTick, setNowTick] = useState(Date.now());
const [activeTab, setActiveTab] = useState('home');
const [toast, setToast] = useState(null);

const [checkedAssignments, setCheckedAssignments] = useState(() => {
try {
return JSON.parse(localStorage.getItem('mech2_checked_assignments') || '{}');
} catch {
return {};
}
});

const [checkedDutyTasks, setCheckedDutyTasks] = useState(() => {
try {
return JSON.parse(localStorage.getItem('mech2_checked_duty') || '{}');
} catch {
return {};
}
});

const [editingGoal, setEditingGoal] = useState(false);
const [goalDraft, setGoalDraft] = useState('');

const [showAnnForm, setShowAnnForm] = useState(false);
const [annTag, setAnnTag] = useState('連絡');
const [annTitle, setAnnTitle] = useState('');
const [annBody, setAnnBody] = useState('');
const [isClassiPasteMode, setIsClassiPasteMode] = useState(false);

const [showAssignForm, setShowAssignForm] = useState(false);
const [assignSubject, setAssignSubject] = useState('機械工作');
const [assignTitle, setAssignTitle] = useState('');
const [assignDeadline, setAssignDeadline] = useState(getFutureDateStr(5));
const [assignUrl, setAssignUrl] = useState('');
const [assignUrlLabel, setAssignUrlLabel] = useState('資料・課題リンクを開く');

const [showExamForm, setShowExamForm] = useState(false);
const [examName, setExamName] = useState('');
const [examDate, setExamDate] = useState(getFutureDateStr(30));
const [examNote, setExamNote] = useState('');

const [editingTimetable, setEditingTimetable] = useState(false);
const [draftTimetable, setDraftTimetable] = useState(INITIAL_DATA.timetable);
const [draftDayItems, setDraftDayItems] = useState(INITIAL_DATA.dayItems);
const [newChangeText, setNewChangeText] = useState('');

const [selectedMonth, setSelectedMonth] = useState(() => new Date().getMonth() + 1);
const [newEventDate, setNewEventDate] = useState('');
const [newEventCategory, setNewEventCategory] = useState('学校行事');
const [newEventTitle, setNewEventTitle] = useState('');
const [newEventDesc, setNewEventDesc] = useState('');

const [newCleanGroupName, setNewCleanGroupName] = useState('');
const [newCleanArea, setNewCleanArea] = useState('');
const [newDutyTaskLabel, setNewDutyTaskLabel] = useState('');

const [absDate, setAbsDate] = useState(getTodayStr());
const [absNum, setAbsNum] = useState('');
const [absName, setAbsName] = useState('');
const [absType, setAbsType] = useState('欠席');
const [absReason, setAbsReason] = useState('');

const [newUserNum, setNewUserNum] = useState('');
const [newUserName, setNewUserName] = useState('');
const [newUserEmail, setNewUserEmail] = useState('');
const [newUserGrantDuration, setNewUserGrantDuration] = useState('none');

const showToast = (message, type = 'success') => {
setToast({ message, type, id: Date.now() });
};

useEffect(() => {
if (!toast) return;
const timer = setTimeout(() => setToast(null), 3500);
return () => clearTimeout(timer);
}, [toast]);

// Firebase 認証監視＆ホワイトリスト判定（最大50人）
useEffect(() => {
const unsubAuth = onAuthStateChanged(auth, async (user) => {
setAuthError('');
if (!user || !user.email) {
setAuthUser(null);
setIsAllowedUser(false);
setAuthLoading(false);
return;
}
setAuthUser(user);
const emailLower = user.email.toLowerCase();

  if (emailLower === MAIN_ADMIN_EMAIL.toLowerCase()) {
    setIsAllowedUser(true);
    setAuthLoading(false);
    return;
  }

  try {
    const wlDoc = await getDoc(doc(db, 'whitelist', emailLower));
    setIsAllowedUser(wlDoc.exists());
  } catch (e) {
    console.error(e);
    setIsAllowedUser(false);
  } finally {
    setAuthLoading(false);
  }
});

return () => unsubAuth();


}, []);

// Firestore リアルタイム同期（許可されたユーザーのみ）
useEffect(() => {
if (!authUser || !isAllowedUser) return;

const portalDocRef = doc(db, 'portal', 'main');
const unsubDoc = onSnapshot(portalDocRef, async (snap) => {
  if (snap.exists()) {
    const remoteData = snap.data();
    setPortalData({ ...INITIAL_DATA, ...remoteData });
  } else {
    await setDoc(portalDocRef, INITIAL_DATA);
  }
}, (err) => {
  console.error('Firestore read error:', err);
});

return () => unsubDoc();


}, [authUser, isAllowedUser]);

const syncToFirestore = async (nextData) => {
setPortalData(nextData);
if (!authUser || !isAllowedUser) return;
try {
await setDoc(doc(db, 'portal', 'main'), nextData);
} catch (e) {
console.error('Firestore write error:', e);
showToast('クラウド保存中にエラーが発生しました', 'info');
}
};

const handleGoogleLogin = async () => {
setAuthError('');
try {
await signInWithPopup(auth, googleProvider);
} catch (e) {
setAuthError('Googleログインに失敗しました。承認済みドメインやポップアップ設定をご確認ください。');
}
};

const handleLogout = async () => {
await signOut(auth);
};

useEffect(() => {
try {
localStorage.setItem('mech2_checked_assignments', JSON.stringify(checkedAssignments));
} catch {}
}, [checkedAssignments]);

useEffect(() => {
try {
localStorage.setItem('mech2_checked_duty', JSON.stringify(checkedDutyTasks));
} catch {}
}, [checkedDutyTasks]);

useEffect(() => {
const interval = setInterval(() => {
const now = Date.now();
setNowTick(now);

  setPortalData(prev => {
    const hasExpired = prev.users.some(
      u => u.role === 'special_admin' && u.expiresAt && u.expiresAt <= now
    );
    if (!hasExpired) return prev;
    return {
      ...prev,
      users: prev.users.map(u =>
        u.role === 'special_admin' && u.expiresAt && u.expiresAt <= now
          ? { ...u, role: 'student', expiresAt: null }
          : u
      )
    };
  });
}, 1000);
return () => clearInterval(interval);


}, []);

const currentUser = useMemo(() => {
if (currentUserId === 'guest_student') {
return { id: 'guest_student', num: '--', name: '一般生徒（閲覧プレビュー）', role: 'student', expiresAt: null };
}
return portalData.users.find(u => u.id === currentUserId) || portalData.users[0];
}, [portalData.users, currentUserId]);

const isActualMainAdmin = authUser?.email?.toLowerCase() === MAIN_ADMIN_EMAIL.toLowerCase();
const isMainAdmin = currentUser?.role === 'main_admin' && isActualMainAdmin;
const isSpecialAdminValid =
currentUser?.role === 'special_admin' &&
(!currentUser.expiresAt || currentUser.expiresAt > nowTick);
const canEdit = isMainAdmin || isSpecialAdminValid;

const tomorrowInfo = useMemo(() => {
const d = new Date();
d.setDate(d.getDate() + 1);
const dayIdx = d.getDay();
const keyMap = { 1: 'mon', 2: 'tue', 3: 'wed', 4: 'thu', 5: 'fri' };
const dayKey = keyMap[dayIdx] || 'mon';
const isWeekendRedirect = !keyMap[dayIdx];

return {
  dayKey,
  dayLabel: DAY_LABELS[dayKey],
  isWeekendRedirect,
  periods: portalData.timetable[dayKey] || ['', '', '', '', '', '', ''],
  items: portalData.dayItems[dayKey] || ''
};


}, [portalData.timetable, portalData.dayItems]);

const performCleaningShuffle = (isAuto = false) => {
if (portalData.cleaning.groups.length < 2) {
if (!isAuto) {
showToast('ランダム入れ替えを行うには2つ以上の班・掃除場所を登録してください', 'info');
}
return;
}

const currentAreas = portalData.cleaning.groups.map(g => g.area);
let shuffled = [...currentAreas];

for (let attempt = 0; attempt < 30; attempt++) {
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const hasSame = shuffled.some((area, idx) => area === currentAreas[idx]);
  if (!hasSame) break;
}

const updatedGroups = portalData.cleaning.groups.map((g, idx) => ({
  ...g,
  area: shuffled[idx]
}));

const nextDate = getFutureDateStr(portalData.cleaning.intervalDays || 7);

syncToFirestore({
  ...portalData,
  cleaning: {
    ...portalData.cleaning,
    nextSwitchDate: nextDate,
    groups: updatedGroups
  }
});

showToast(
  isAuto
    ? '掃除場所の入れ替え日になったため、自動でランダム切り替えを実行しました！'
    : '掃除場所を前回と被らないようにランダムシャッフルしました！',
  isAuto ? 'info' : 'success'
);


};

const handleSaveGoal = () => {
if (!goalDraft.trim()) return;
syncToFirestore({ ...portalData, monthlyGoal: goalDraft.trim() });
setEditingGoal(false);
showToast('今月の目標を更新しました！');
};

const handleAddAnnouncement = (e) => {
e.preventDefault();
if (!annBody.trim()) return;
const autoTitle =
annTitle.trim() ||
(isClassiPasteMode ? '【Classi連絡】' + annBody.trim().slice(0, 20) + '...' : 'クラス連絡');

const newItem = {
  id: 'ann_' + Date.now(),
  tag: isClassiPasteMode ? 'Classi転載' : annTag,
  title: autoTitle,
  body: annBody.trim(),
  author: currentUser.name,
  date: getTodayStr()
};

syncToFirestore({
  ...portalData,
  announcements: [newItem, ...portalData.announcements]
});
setAnnTitle('');
setAnnBody('');
setShowAnnForm(false);
setIsClassiPasteMode(false);
showToast('お知らせを投稿しました！');


};

const handleDeleteAnnouncement = (id) => {
syncToFirestore({
...portalData,
announcements: portalData.announcements.filter(a => a.id !== id)
});
showToast('お知らせを削除しました', 'info');
};

const handleAddAssignment = (e) => {
e.preventDefault();
if (!assignTitle.trim()) return;
const newItem = {
id: 'as_' + Date.now(),
subject: assignSubject.trim() || '連絡',
title: assignTitle.trim(),
deadline: assignDeadline,
url: assignUrl.trim() || '#',
urlLabel: assignUrlLabel.trim() || '資料を開く'
};
syncToFirestore({
...portalData,
assignments: [newItem, ...portalData.assignments]
});
setAssignTitle('');
setAssignUrl('');
setShowAssignForm(false);
showToast('課題・テスト対策資料を追加しました！');
};

const handleDeleteAssignment = (id) => {
syncToFirestore({
...portalData,
assignments: portalData.assignments.filter(a => a.id !== id)
});
showToast('課題・資料を削除しました', 'info');
};

const handleAddExam = (e) => {
e.preventDefault();
if (!examName.trim() || !examDate) return;
const newItem = {
id: 'ex_' + Date.now(),
name: examName.trim(),
date: examDate,
note: examNote.trim() || '受験票・筆記用具確認'
};
syncToFirestore({
...portalData,
exams: [...portalData.exams, newItem].sort((a, b) => a.date.localeCompare(b.date))
});
setExamName('');
setExamNote('');
setShowExamForm(false);
showToast('資格・検定カウントダウンを追加しました！');
};

const handleDeleteExam = (id) => {
syncToFirestore({
...portalData,
exams: portalData.exams.filter(ex => ex.id !== id)
});
showToast('検定予定を削除しました', 'info');
};

const handleSaveTimetable = () => {
syncToFirestore({
...portalData,
timetable: draftTimetable,
dayItems: draftDayItems
});
setEditingTimetable(false);
showToast('週間時間割（1〜7限）と持ち物を保存しました！');
};

const handleAddScheduleChange = (e) => {
e.preventDefault();
if (!newChangeText.trim()) return;
const newItem = {
id: 'sc_' + Date.now(),
content: newChangeText.trim(),
updatedAt: ${getTodayStr()} (${currentUser.name})
};
syncToFirestore({
...portalData,
scheduleChanges: [newItem, ...portalData.scheduleChanges]
});
setNewChangeText('');
showToast('臨時時間割変更メモを追加しました！');
};

const handleAddEvent = (e) => {
e.preventDefault();
if (!newEventDate.trim() || !newEventTitle.trim()) return;
const newEv = {
id: 'ev_' + Date.now(),
date: newEventDate.trim(),
category: newEventCategory,
title: newEventTitle.trim(),
desc: newEventDesc.trim()
};
syncToFirestore({
...portalData,
events: {
...portalData.events,
[selectedMonth]: [...(portalData.events[selectedMonth] || []), newEv]
}
});
setNewEventDate('');
setNewEventTitle('');
setNewEventDesc('');
showToast(${selectedMonth}月の行事予定を追加しました！);
};

const handleDeleteEvent = (evId) => {
syncToFirestore({
...portalData,
events: {
...portalData.events,
[selectedMonth]: (portalData.events[selectedMonth] || []).filter(ev => ev.id !== evId)
}
});
showToast('行事予定を削除しました', 'info');
};

const handleAddCleaningGroup = (e) => {
e.preventDefault();
if (!newCleanGroupName.trim() || !newCleanArea.trim()) return;
const newGroup = {
id: 'cg_' + Date.now(),
name: newCleanGroupName.trim(),
area: newCleanArea.trim()
};
syncToFirestore({
...portalData,
cleaning: {
...portalData.cleaning,
groups: [...portalData.cleaning.groups, newGroup]
}
});
setNewCleanGroupName('');
setNewCleanArea('');
showToast('掃除班・担当場所を追加しました！');
};

const handleDeleteCleaningGroup = (groupId) => {
syncToFirestore({
...portalData,
cleaning: {
...portalData.cleaning,
groups: portalData.cleaning.groups.filter(g => g.id !== groupId)
}
});
showToast('掃除班を削除しました', 'info');
};

const handleAddDutyTask = (e) => {
e.preventDefault();
if (!newDutyTaskLabel.trim()) return;
const newTask = {
id: 'dt_' + Date.now(),
label: newDutyTaskLabel.trim()
};
syncToFirestore({
...portalData,
dayDuty: {
...portalData.dayDuty,
tasks: [...portalData.dayDuty.tasks, newTask]
}
});
setNewDutyTaskLabel('');
showToast('日直タスク項目を追加しました！');
};

const handleDeleteDutyTask = (taskId) => {
syncToFirestore({
...portalData,
dayDuty: {
...portalData.dayDuty,
tasks: portalData.dayDuty.tasks.filter(t => t.id !== taskId)
}
});
showToast('日直タスク項目を削除しました', 'info');
};

const handleSubmitAbsence = (e) => {
e.preventDefault();
if (!absNum.trim() || !absName.trim()) return;
const now = new Date();
const timeStr = ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')};
const newAbs = {
id: 'ab_' + Date.now(),
date: absDate,
num: absNum.trim(),
name: absName.trim(),
type: absType,
reason: absReason.trim() || '（理由記載なし）',
submittedAt: ${getTodayStr()} ${timeStr},
resolved: false
};
syncToFirestore({
...portalData,
absences: [newAbs, ...portalData.absences]
});
setAbsNum('');
setAbsName('');
setAbsReason('');
showToast('欠席・早退連絡を管理者へ送信しました！');
};

const toggleAbsenceResolved = (id) => {
syncToFirestore({
...portalData,
absences: portalData.absences.map(a => (a.id === id ? { ...a, resolved: !a.resolved } : a))
});
};

const grantSpecialAdmin = (userId, durationMs) => {
syncToFirestore({
...portalData,
users: portalData.users.map(u => {
if (u.id !== userId) return u;
if (durationMs <= 0) {
return { ...u, role: 'student', expiresAt: null };
}
return {
...u,
role: 'special_admin',
expiresAt: Date.now() + durationMs
};
})
});
showToast(
durationMs <= 0
? '特別管理者権限を解除し、一般ユーザーに戻しました'
: '期限付きの特別管理者権限を付与しました！',
durationMs <= 0 ? 'info' : 'success'
);
};

const handleAddUser = async (e) => {
e.preventDefault();
if (!newUserNum.trim() || !newUserName.trim() || !newUserEmail.trim()) return;
if (portalData.users.length >= MAX_WHITELIST_USERS) {
showToast(登録上限（最大${MAX_WHITELIST_USERS}人）に達しています, 'info');
return;
}

const emailLower = newUserEmail.trim().toLowerCase();
let role = 'student';
let expiresAt = null;
if (newUserGrantDuration === '1h') {
  role = 'special_admin';
  expiresAt = Date.now() + 1000 * 60 * 60;
} else if (newUserGrantDuration === '3d') {
  role = 'special_admin';
  expiresAt = Date.now() + 1000 * 60 * 60 * 24 * 3;
} else if (newUserGrantDuration === '7d') {
  role = 'special_admin';
  expiresAt = Date.now() + 1000 * 60 * 60 * 24 * 7;
}

const newU = {
  id: 'u_' + Date.now(),
  num: newUserNum.trim(),
  name: newUserName.trim(),
  email: emailLower,
  role,
  expiresAt
};

try {
  await setDoc(doc(db, 'whitelist', emailLower), {
    email: emailLower,
    num: newU.num,
    name: newU.name,
    addedAt: Date.now()
  });
} catch (err) {
  console.error('Whitelist write error:', err);
}

syncToFirestore({ ...portalData, users: [...portalData.users, newU] });
setNewUserNum('');
setNewUserName('');
setNewUserEmail('');
setNewUserGrantDuration('none');
showToast('ホワイトリストにメンバーを追加しました！');


};

const handleDeleteUser = (userId) => {
if (userId === 'u1') return;
syncToFirestore({
...portalData,
users: portalData.users.filter(u => u.id !== userId)
});
if (currentUserId === userId) {
setCurrentUserId('u1');
}
showToast('メンバーを削除しました', 'info');
};

const resetAllData = () => {
syncToFirestore(INITIAL_DATA);
setDraftTimetable(INITIAL_DATA.timetable);
setDraftDayItems(INITIAL_DATA.dayItems);
setCurrentUserId('u1');
showToast('すべてのデータを初期状態（空）にリセットしました', 'info');
};

const theme = darkMode
? {
bg: 'bg-[#071120] text-slate-100',
card: 'bg-[#0d1b31] border border-cyan-500/30 shadow-lg shadow-cyan-950/30',
subCard: 'bg-[#122440] border border-cyan-500/20',
header: 'bg-[#091528]/95 border-b border-cyan-500/30',
mutedText: 'text-slate-400',
accentText: 'text-cyan-400',
primaryBtn: 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold',
secondaryBtn: 'bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30',
input: 'bg-[#081222] border border-cyan-500/40 text-slate-100 focus:border-cyan-400 focus:outline-none',
blueprintBg: {
backgroundImage:
'linear-gradient(to right, rgba(6, 182, 212, 0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(6, 182, 212, 0.06) 1px, transparent 1px)',
backgroundSize: '24px 24px'
}
}
: {
bg: 'bg-slate-100 text-slate-800',
card: 'bg-white border border-slate-200/90 shadow-sm',
subCard: 'bg-slate-50 border border-slate-200/80',
header: 'bg-white/95 border-b border-slate-200',
mutedText: 'text-slate-500',
accentText: 'text-blue-700',
primaryBtn: 'bg-blue-900 hover:bg-blue-800 text-white font-bold',
secondaryBtn: 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300',
input: 'bg-white border border-slate-300 text-slate-900 focus:border-blue-600 focus:outline-none',
blueprintBg: {}
};

const unresolvedAbsenceCount = portalData.absences.filter(a => !a.resolved).length;

if (authLoading) {
return (



認証状態を確認中...


);
}

if (!authUser) {
return (



2M

2年機械科 クラスポータル

登録済みのGoogleアカウント（最大50名まで）でログインしてください。

{authError && (

{authError}

)}

Googleアカウントでログイン



);
}

if (!isAllowedUser) {
return (



アクセス権限がありません

ログイン中のアカウント（{authUser.email}）はホワイトリストに登録されていません。クラス管理者にお問い合わせください。


別のアカウントでログインし直す



);
}

return (
<div className={min-h-screen transition-colors duration-300 ${theme.bg}} style={theme.blueprintBg}>
{toast && (

<div
className={flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-2xl border text-sm font-bold ${ toast.type === 'info' ? 'bg-slate-900 text-cyan-300 border-cyan-500/50' : 'bg-emerald-950 text-emerald-200 border-emerald-500/50' }}
>
{toast.type === 'info' ?  : }
{toast.message}


)}

  <div className={`${darkMode ? 'bg-[#040b16] border-b border-cyan-900' : 'bg-slate-900 text-white'} px-3 py-2 text-xs`}>
    <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <span className="px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 font-bold tracking-wider">
          ROLE VIEW
        </span>
        <div className="flex flex-wrap gap-1.5">
          {portalData.users.map(u => {
            const isSelected = u.id === currentUserId;
            const isSpec = u.role === 'special_admin' && (!u.expiresAt || u.expiresAt > nowTick);
            return (
              <button
                key={u.id}
                onClick={() => setCurrentUserId(u.id)}
                className={`px-2.5 py-1 rounded-md font-medium transition flex items-center gap-1 ${
                  isSelected
                    ? 'bg-cyan-500 text-slate-950 font-bold ring-2 ring-cyan-300'
                    : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                {u.role === 'main_admin' && <Shield className="w-3.5 h-3.5 text-amber-400" />}
                {isSpec && <ShieldAlert className="w-3.5 h-3.5 text-emerald-400" />}
                {u.role === 'student' && <User className="w-3.5 h-3.5 text-slate-400" />}
                <span>{u.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-3">
        {isSpecialAdminValid && (
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-950 border border-emerald-500 text-emerald-300 font-mono">
            特別権限 {formatRemainingTime(currentUser.expiresAt)}
          </span>
        )}
        <span className="text-slate-400 hidden md:inline">{authUser.email}</span>
        <button
          onClick={handleLogout}
          className="text-slate-300 hover:text-white flex items-center gap-1 text-xs"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>ログアウト</span>
        </button>
      </div>
    </div>
  </div>

  <header className={`sticky top-0 z-30 backdrop-blur-md ${theme.header}`}>
    <div className="max-w-7xl mx-auto px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-lg tracking-tighter ${
            darkMode
              ? 'bg-cyan-500/20 border border-cyan-400 text-cyan-300'
              : 'bg-blue-900 text-white'
          }`}
        >
          2M
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight">
              2年機械科 クラスポータル
            </h1>
            <span
              className={`hidden md:inline-block text-[11px] font-mono px-2 py-0.5 rounded ${
                darkMode
                  ? 'bg-cyan-950 text-cyan-400 border border-cyan-700'
                  : 'bg-blue-50 text-blue-800 border border-blue-200'
              }`}
            >
              MECHANICAL ENG.
            </span>
          </div>
          <p className={`text-xs ${theme.mutedText}`}>
            ログイン中：<strong className={theme.accentText}>{currentUser.name}</strong>（
            {isMainAdmin ? 'メイン管理者' : isSpecialAdminValid ? '期限付き特別管理者' : '一般ユーザー'}）
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {isMainAdmin && (
          <button
            onClick={resetAllData}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-rose-950/60 hover:bg-rose-900 text-rose-200 border border-rose-500/40"
          >
            データ初期化
          </button>
        )}
        <button
          onClick={() => setDarkMode(!darkMode)}
          className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${theme.secondaryBtn}`}
        >
          {darkMode ? (
            <>
              <Sun className="w-4 h-4 text-amber-400" />
              <span>ライト表示</span>
            </>
          ) : (
            <>
              <Moon className="w-4 h-4 text-blue-900" />
              <span>設計図ダーク</span>
            </>
          )}
        </button>
      </div>
    </div>

    <div className="max-w-7xl mx-auto px-4 pb-2.5 overflow-x-auto">
      <nav className="flex gap-1.5 min-w-max">
        {[
          { id: 'home', label: 'ホーム・連絡・課題', icon: Bell },
          { id: 'timetable', label: '時間割(1〜7限)・持ち物', icon: Clock },
          { id: 'events', label: '月別行事予定', icon: Calendar },
          { id: 'cleaning', label: '掃除ローテ・日直', icon: RefreshCw },
          {
            id: 'absence',
            label: '欠席・早退連絡',
            icon: Send,
            badge: canEdit && unresolvedAbsenceCount > 0 ? unresolvedAbsenceCount : null
          },
          ...(isMainAdmin ? [{ id: 'admin', label: '権限・管理者設定', icon: Shield }] : [])
        ].map(tab => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition ${
                active
                  ? darkMode
                    ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                    : 'bg-blue-900 text-white shadow-sm'
                  : darkMode
                    ? 'text-slate-300 hover:bg-slate-800/80'
                    : 'text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
              {tab.badge && (
                <span className="ml-1 px-1.5 py-0.2 rounded-full text-[11px] bg-rose-500 text-white font-extrabold">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  </header>

  <main className="max-w-7xl mx-auto px-4 py-6 space-y-6">
    <section
      className={`rounded-2xl p-4 sm:p-5 relative overflow-hidden ${
        darkMode
          ? 'bg-gradient-to-r from-[#0f2544] via-[#132f57] to-[#0c1e38] border border-cyan-400/40'
          : 'bg-gradient-to-r from-blue-950 via-blue-900 to-slate-800 text-white shadow-md'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 flex-1">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-400 text-slate-950">
              今月の目標（{new Date().getMonth() + 1}月）
            </span>
            <span className="text-xs text-blue-200">2年機械科 クラススローガン</span>
          </div>

          {editingGoal ? (
            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <input
                type="text"
                value={goalDraft}
                onChange={e => setGoalDraft(e.target.value)}
                className="flex-1 px-3 py-2 rounded-xl bg-white/95 text-slate-900 font-bold text-sm sm:text-base focus:outline-none"
                placeholder="今月の目標を入力..."
              />
              <div className="flex gap-1.5">
                <button
                  onClick={handleSaveGoal}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1"
                >
                  <Save className="w-4 h-4" /> 保存
                </button>
                <button
                  onClick={() => setEditingGoal(false)}
                  className="px-3 py-2 rounded-xl bg-white/20 hover:bg-white/30 text-white font-bold text-xs"
                >
                  取消
                </button>
              </div>
            </div>
          ) : (
            <p className="text-base sm:text-xl font-extrabold text-white tracking-wide pt-1">
              {portalData.monthlyGoal}
            </p>
          )}
        </div>

        {canEdit && !editingGoal && (
          <button
            onClick={() => {
              setGoalDraft(portalData.monthlyGoal);
              setEditingGoal(true);
            }}
            className="self-start sm:self-center px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 transition"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>目標を編集</span>
          </button>
        )}
      </div>
    </section>

    {activeTab === 'home' && (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className={`lg:col-span-7 rounded-2xl p-5 ${theme.card}`}>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Clock className={`w-5 h-5 ${theme.accentText}`} />
                <h2 className="text-base sm:text-lg font-extrabold">
                  {tomorrowInfo.isWeekendRedirect ? '来週月曜' : '明日'}（{tomorrowInfo.dayLabel}）の授業・持ち物
                </h2>
              </div>
              <button
                onClick={() => setActiveTab('timetable')}
                className={`text-xs font-bold underline ${theme.accentText}`}
              >
                週間表・変更メモを見る →
              </button>
            </div>

            {portalData.scheduleChanges.length > 0 && (
              <div className="mb-3.5 p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm">
                  <span className="font-extrabold text-amber-600 dark:text-amber-400">授業変更・連絡：</span>
                  <span>{portalData.scheduleChanges[0].content}</span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2 mb-4">
              {tomorrowInfo.periods.map((subj, idx) => {
                const isPractical = subj.includes('実習') || subj.includes('製図');
                return (
                  <div
                    key={idx}
                    className={`p-2.5 rounded-xl text-center border ${
                      isPractical
                        ? darkMode
                          ? 'bg-cyan-950/60 border-cyan-500/60 text-cyan-200'
                          : 'bg-blue-50 border-blue-300 text-blue-950'
                        : theme.subCard
                    }`}
                  >
                    <div className={`text-[11px] font-mono font-bold ${theme.mutedText}`}>
                      {idx + 1}限
                    </div>
                    <div className="text-xs sm:text-sm font-extrabold mt-1 line-clamp-2">
                      {subj || '未設定'}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className={`p-3.5 rounded-xl flex items-start gap-3 ${theme.subCard}`}>
              <span
                className={`px-2.5 py-1 rounded-md text-xs font-extrabold shrink-0 ${
                  darkMode ? 'bg-cyan-500/20 text-cyan-300' : 'bg-blue-900 text-white'
                }`}
              >
                持ち物・準備
              </span>
              <p className="text-sm font-bold leading-relaxed">
                {tomorrowInfo.items || '未登録（「時間割(1〜7限)・持ち物」タブから編集できます）'}
              </p>
            </div>
          </div>

          <div className={`lg:col-span-5 rounded-2xl p-5 ${theme.card}`}>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Award className={`w-5 h-5 ${theme.accentText}`} />
                <h2 className="text-base sm:text-lg font-extrabold">資格・検定カウントダウン</h2>
              </div>
              {canEdit && (
                <button
                  onClick={() => setShowExamForm(!showExamForm)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-1 ${theme.primaryBtn}`}
                >
                  <Plus className="w-3.5 h-3.5" /> 追加
                </button>
              )}
            </div>

            {showExamForm && canEdit && (
              <form onSubmit={handleAddExam} className={`p-3 rounded-xl mb-3 space-y-2 ${theme.subCard}`}>
                <input
                  type="text"
                  placeholder="検定名（例：危険物取扱者 乙4）"
                  value={examName}
                  onChange={e => setExamName(e.target.value)}
                  className={`w-full px-3 py-1.5 rounded-lg text-xs ${theme.input}`}
                  required
                />
                <div className="flex gap-2">
                  <input
                    type="date"
                    value={examDate}
                    onChange={e => setExamDate(e.target.value)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs ${theme.input}`}
                    required
                  />
                  <input
                    type="text"
                    placeholder="メモ（受験票・電卓など）"
                    value={examNote}
                    onChange={e => setExamNote(e.target.value)}
                    className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs ${theme.input}`}
                  />
                </div>
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowExamForm(false)}
                    className="px-2.5 py-1 text-xs rounded-lg opacity-70"
                  >
                    閉じる
                  </button>
                  <button type="submit" className={`px-3 py-1 text-xs rounded-lg ${theme.primaryBtn}`}>
                    登録する
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
              {portalData.exams.length === 0 ? (
                <div className={`p-6 rounded-xl text-center text-xs ${theme.subCard} ${theme.mutedText}`}>
                  資格・検定試験はまだ登録されていません。
                </div>
              ) : (
                portalData.exams.map(ex => {
                  const days = getDaysRemaining(ex.date);
                  return (
                    <div key={ex.id} className={`p-3 rounded-xl flex items-center justify-between gap-3 ${theme.subCard}`}>
                      <div className="min-w-0">
                        <div className="font-extrabold text-sm truncate">{ex.name}</div>
                        <div className={`text-xs mt-0.5 ${theme.mutedText}`}>
                          試験日: {ex.date} ／ {ex.note}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div
                          className={`px-3 py-1.5 rounded-xl text-center ${
                            days <= 14
                              ? 'bg-rose-500/15 border border-rose-500/40 text-rose-500'
                              : darkMode
                                ? 'bg-cyan-500/15 border border-cyan-500/40 text-cyan-300'
                                : 'bg-blue-900/10 border border-blue-900/20 text-blue-900'
                          }`}
                        >
                          <span className="text-[10px] block font-bold">あと</span>
                          <span className="text-base font-black font-mono">{days >= 0 ? days : 0}</span>
                          <span className="text-[10px] font-bold">日</span>
                        </div>
                        {canEdit && (
                          <button
                            onClick={() => handleDeleteExam(ex.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-500"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className={`lg:col-span-7 rounded-2xl p-5 ${theme.card}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <Bell className={`w-5 h-5 ${theme.accentText}`} />
                <h2 className="text-base sm:text-lg font-extrabold">先生・管理者からのお知らせ</h2>
              </div>

              {canEdit && (
                <div className="flex gap-1.5">
                  <button
                    onClick={() => {
                      setIsClassiPasteMode(true);
                      setShowAnnForm(true);
                    }}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Classi連絡かんたん転載</span>
                  </button>
                  <button
                    onClick={() => {
                      setIsClassiPasteMode(false);
                      setShowAnnForm(!showAnnForm);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs flex items-center gap-1 ${theme.primaryBtn}`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>投稿する</span>
                  </button>
                </div>
              )}
            </div>

            {showAnnForm && canEdit && (
              <form onSubmit={handleAddAnnouncement} className={`p-4 rounded-xl mb-4 space-y-3 ${theme.subCard}`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-emerald-500">
                    {isClassiPasteMode
                      ? 'Classiからコピーした文章をそのまま貼り付けて投稿できます'
                      : '新しいお知らせを作成'}
                  </span>
                  <button type="button" onClick={() => setShowAnnForm(false)}>
                    <X className="w-4 h-4 opacity-60" />
                  </button>
                </div>

                {!isClassiPasteMode && (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <select
                      value={annTag}
                      onChange={e => setAnnTag(e.target.value)}
                      className={`px-3 py-2 rounded-lg text-xs font-bold ${theme.input}`}
                    >
                      <option value="重要">【重要】</option>
                      <option value="連絡">【連絡】</option>
                      <option value="実習">【実習】</option>
                    </select>
                    <input
                      type="text"
                      placeholder="タイトルを入力..."
                      value={annTitle}
                      onChange={e => setAnnTitle(e.target.value)}
                      className={`flex-1 px-3 py-2 rounded-lg text-xs font-bold ${theme.input}`}
                      required
                    />
                  </div>
                )}

                <textarea
                  rows={4}
                  placeholder={
                    isClassiPasteMode
                      ? 'ここにClassiの配信文をペーストしてください...'
                      : '連絡事項の本文を入力してください...'
                  }
                  value={annBody}
                  onChange={e => setAnnBody(e.target.value)}
                  className={`w-full px-3 py-2 rounded-lg text-xs sm:text-sm ${theme.input}`}
                  required
                />

                <div className="flex justify-end">
                  <button type="submit" className={`px-4 py-2 rounded-xl text-xs ${theme.primaryBtn}`}>
                    お知らせを公開する
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-3">
              {portalData.announcements.length === 0 ? (
                <div className={`p-8 rounded-xl text-center text-xs sm:text-sm ${theme.subCard} ${theme.mutedText}`}>
                  現在お知らせはありません。
                </div>
              ) : (
                portalData.announcements.map(ann => {
                  const badgeStyle =
                    ann.tag === '重要'
                      ? 'bg-rose-500 text-white'
                      : ann.tag === 'Classi転載'
                        ? 'bg-emerald-600 text-white'
                        : darkMode
                          ? 'bg-cyan-600 text-slate-950'
                          : 'bg-blue-900 text-white';

                  return (
                    <article key={ann.id} className={`p-4 rounded-xl transition ${theme.subCard}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`px-2.5 py-0.5 rounded-md text-xs font-extrabold ${badgeStyle}`}>
                            {ann.tag}
                          </span>
                          <h3 className="font-extrabold text-sm sm:text-base">{ann.title}</h3>
                        </div>
                        {canEdit && (
                          <button
                            onClick={() => handleDeleteAnnouncement(ann.id)}
                            className="p-1 text-slate-400 hover:text-rose-500 shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      <p className="text-sm mt-2 whitespace-pre-line leading-relaxed opacity-90">
                        {ann.body}
                      </p>
                      <div className={`mt-2.5 text-xs flex items-center justify-between ${theme.mutedText}`}>
                        <span>投稿者: {ann.author}</span>
                        <span>{ann.date}</span>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </div>

          <div className={`lg:col-span-5 rounded-2xl p-5 ${theme.card}`}>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <ClipboardList className={`w-5 h-5 ${theme.accentText}`} />
                <h2 className="text-base sm:text-lg font-extrabold">課題・テスト対策資料</h2>
              </div>
              {canEdit && (
                <button
                  onClick={() => setShowAssignForm(!showAssignForm)}
                  className={`px-3 py-1.5 rounded-xl text-xs flex items-center gap-1 ${theme.primaryBtn}`}
                >
                  <Plus className="w-3.5 h-3.5" /> 資料追加
                </button>
              )}
            </div>
            <p className={`text-xs mb-4 ${theme.mutedText}`}>
              ※左のチェックボックスはあなたの端末専用の「提出完了メモ」です。
            </p>

            {showAssignForm && canEdit && (
              <form onSubmit={handleAddAssignment} className={`p-3.5 rounded-xl mb-4 space-y-2.5 ${theme.subCard}`}>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="科目名（例：機械製図）"
                    value={assignSubject}
                    onChange={e => setAssignSubject(e.target.value)}
                    className={`w-1/3 px-2.5 py-1.5 rounded-lg text-xs ${theme.input}`}
                  />
                  <input
                    type="date"
                    value={assignDeadline}
                    onChange={e => setAssignDeadline(e.target.value)}
                    className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs ${theme.input}`}
                  />
                </div>
                <input
                  type="text"
                  placeholder="課題・資料タイトル"
                  value={assignTitle}
                  onChange={e => setAssignTitle(e.target.value)}
                  className={`w-full px-3 py-1.5 rounded-lg text-xs ${theme.input}`}
                  required
                />
                <input
                  type="url"
                  placeholder="共有URL（https://drive.google.com/...）"
                  value={assignUrl}
                  onChange={e => setAssignUrl(e.target.value)}
                  className={`w-full px-3 py-1.5 rounded-lg text-xs ${theme.input}`}
                />
                <input
                  type="text"
                  placeholder="ボタン表示名（例：対策プリントPDFを開く）"
                  value={assignUrlLabel}
                  onChange={e => setAssignUrlLabel(e.target.value)}
                  className={`w-full px-3 py-1.5 rounded-lg text-xs ${theme.input}`}
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowAssignForm(false)}
                    className="px-2.5 py-1 text-xs opacity-70"
                  >
                    閉じる
                  </button>
                  <button type="submit" className={`px-3.5 py-1.5 rounded-lg text-xs ${theme.primaryBtn}`}>
                    追加する
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-3">
              {portalData.assignments.length === 0 ? (
                <div className={`p-8 rounded-xl text-center text-xs sm:text-sm ${theme.subCard} ${theme.mutedText}`}>
                  現在配信されている課題・資料はありません。
                </div>
              ) : (
                portalData.assignments.map(item => {
                  const isChecked = !!checkedAssignments[item.id];
                  return (
                    <div
                      key={item.id}
                      className={`p-3.5 rounded-xl border transition ${
                        isChecked
                          ? darkMode
                            ? 'bg-emerald-950/30 border-emerald-700/50 opacity-75'
                            : 'bg-emerald-50/70 border-emerald-300 opacity-80'
                          : theme.subCard
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <button
                          onClick={() =>
                            setCheckedAssignments(prev => ({ ...prev, [item.id]: !prev[item.id] }))
                          }
                          className="mt-0.5 shrink-0 text-emerald-500 hover:scale-110 transition"
                        >
                          {isChecked ? (
                            <CheckSquare className="w-5 h-5" />
                          ) : (
                            <Square className="w-5 h-5 text-slate-400" />
                          )}
                        </button>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[11px] font-extrabold px-2 py-0.5 rounded ${
                                darkMode ? 'bg-cyan-500/20 text-cyan-300' : 'bg-blue-900/10 text-blue-900'
                              }`}
                            >
                              {item.subject}
                            </span>
                            <span className="text-xs font-bold text-rose-500">
                              期限: {item.deadline}
                            </span>
                          </div>

                          <p className={`text-sm font-bold mt-1.5 ${isChecked ? 'line-through' : ''}`}>
                            {item.title}
                          </p>

                          <div className="mt-2.5 flex items-center justify-between gap-2">
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                                darkMode
                                  ? 'bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 border border-cyan-500/40'
                                  : 'bg-blue-900 hover:bg-blue-800 text-white'
                              }`}
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>{item.urlLabel}</span>
                            </a>

                            {canEdit && (
                              <button
                                onClick={() => handleDeleteAssignment(item.id)}
                                className="p-1 text-slate-400 hover:text-rose-500"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    )}

    {activeTab === 'timetable' && (
      <div className="space-y-6">
        <div className={`rounded-2xl p-5 ${theme.card}`}>
          <h2 className="text-base sm:text-lg font-extrabold flex items-center gap-2 mb-3">
            <AlertTriangle className="w-5 h-5 text-amber-500" />
            <span>臨時時間割変更・持ち物連絡メモ</span>
          </h2>

          {canEdit && (
            <form onSubmit={handleAddScheduleChange} className="flex flex-col sm:flex-row gap-2 mb-4">
              <input
                type="text"
                placeholder="例：【急告】明日の5限は「数学Ⅱ」→「英語Ⅱ」に変更になります"
                value={newChangeText}
                onChange={e => setNewChangeText(e.target.value)}
                className={`flex-1 px-3.5 py-2 rounded-xl text-xs sm:text-sm ${theme.input}`}
              />
              <button type="submit" className={`px-4 py-2 rounded-xl text-xs shrink-0 ${theme.primaryBtn}`}>
                変更メモを追加
              </button>
            </form>
          )}

          <div className="space-y-2">
            {portalData.scheduleChanges.length === 0 ? (
              <p className={`text-xs ${theme.mutedText}`}>現在、臨時時間割変更はありません。</p>
            ) : (
              portalData.scheduleChanges.map(sc => (
                <div key={sc.id} className={`p-3 rounded-xl flex items-center justify-between gap-3 ${theme.subCard}`}>
                  <div>
                    <p className="text-sm font-bold">{sc.content}</p>
                    <span className={`text-xs ${theme.mutedText}`}>更新: {sc.updatedAt}</span>
                  </div>
                  {canEdit && (
                    <button
                      onClick={() =>
                        syncToFirestore({
                          ...portalData,
                          scheduleChanges: portalData.scheduleChanges.filter(item => item.id !== sc.id)
                        })
                      }
                      className="p-1.5 text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        <div className={`rounded-2xl p-5 ${theme.card}`}>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold">2年機械科 週間時間割（1時限〜7時限）</h2>
              <p className={`text-xs ${theme.mutedText}`}>実習・製図科目はハイライト表示されます</p>
            </div>

            {canEdit && (
              <div>
                {editingTimetable ? (
                  <div className="flex gap-2">
                    <button
                      onClick={handleSaveTimetable}
                      className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1"
                    >
                      <Save className="w-4 h-4" /> 保存する
                    </button>
                    <button
                      onClick={() => {
                        setDraftTimetable(portalData.timetable);
                        setDraftDayItems(portalData.dayItems);
                        setEditingTimetable(false);
                      }}
                      className={`px-3 py-2 rounded-xl text-xs ${theme.secondaryBtn}`}
                    >
                      キャンセル
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => {
                      setDraftTimetable(portalData.timetable);
                      setDraftDayItems(portalData.dayItems);
                      setEditingTimetable(true);
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 ${theme.primaryBtn}`}
                  >
                    <Edit3 className="w-3.5 h-3.5" /> 時間割・持ち物を編集
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-sm">
              <thead>
                <tr className={darkMode ? 'bg-cyan-950/70 text-cyan-300' : 'bg-blue-950 text-white'}>
                  <th className="p-3 text-center w-16 rounded-tl-xl">時限</th>
                  {['mon', 'tue', 'wed', 'thu', 'fri'].map((dayKey, i) => (
                    <th key={dayKey} className={`p-3 text-center ${i === 4 ? 'rounded-tr-xl' : ''}`}>
                      {DAY_LABELS[dayKey]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {[0, 1, 2, 3, 4, 5, 6].map(periodIdx => (
                  <tr key={periodIdx}>
                    <td className="p-2.5 text-center font-mono font-extrabold">
                      {periodIdx + 1}限
                    </td>
                    {['mon', 'tue', 'wed', 'thu', 'fri'].map(dayKey => {
                      const val = editingTimetable
                        ? draftTimetable[dayKey][periodIdx]
                        : portalData.timetable[dayKey][periodIdx];
                      const isMech = val.includes('実習') || val.includes('製図') || val.includes('機械');

                      return (
                        <td key={dayKey} className="p-2 text-center">
                          {editingTimetable ? (
                            <input
                              type="text"
                              value={val}
                              placeholder="科目名"
                              onChange={e => {
                                const updatedDay = [...draftTimetable[dayKey]];
                                updatedDay[periodIdx] = e.target.value;
                                setDraftTimetable({ ...draftTimetable, [dayKey]: updatedDay });
                              }}
                              className={`w-full px-2 py-1.5 rounded text-xs text-center font-bold ${theme.input}`}
                            />
                          ) : (
                            <div
                              className={`py-2 px-2 rounded-lg font-bold text-xs sm:text-sm ${
                                isMech
                                  ? darkMode
                                    ? 'bg-cyan-500/15 text-cyan-200 border border-cyan-500/30'
                                    : 'bg-blue-50 text-blue-950 border border-blue-200'
                                  : val
                                    ? ''
                                    : theme.mutedText
                              }`}
                            >
                              {val || '—'}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
                <tr className={darkMode ? 'bg-cyan-950/30' : 'bg-slate-50'}>
                  <td className="p-3 text-center font-extrabold text-xs">標準持ち物</td>
                  {['mon', 'tue', 'wed', 'thu', 'fri'].map(dayKey => (
                    <td key={dayKey} className="p-2.5 text-xs leading-relaxed">
                      {editingTimetable ? (
                        <textarea
                          rows={2}
                          value={draftDayItems[dayKey]}
                          onChange={e =>
                            setDraftDayItems({ ...draftDayItems, [dayKey]: e.target.value })
                          }
                          className={`w-full p-1.5 rounded text-xs ${theme.input}`}
                        />
                      ) : (
                        <span className={`font-medium ${!portalData.dayItems[dayKey] ? theme.mutedText : ''}`}>
                          {portalData.dayItems[dayKey] || '未設定'}
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    )}

    {activeTab === 'events' && (
      <div className={`rounded-2xl p-5 ${theme.card}`}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
              <Calendar className={`w-5 h-5 ${theme.accentText}`} />
              <span>月別クラス行事予定表（4月〜3月）</span>
            </h2>
            <p className={`text-xs ${theme.mutedText}`}>月を選択して行事・試験・実習日程を確認できます</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 mb-5">
          {MONTHS_ORDER.map(m => {
            const isSel = selectedMonth === m;
            const count = (portalData.events[m] || []).length;
            return (
              <button
                key={m}
                onClick={() => setSelectedMonth(m)}
                className={`px-3 py-1.5 rounded-xl text-xs sm:text-sm font-extrabold transition flex items-center gap-1.5 ${
                  isSel
                    ? darkMode
                      ? 'bg-cyan-500 text-slate-950'
                      : 'bg-blue-900 text-white'
                    : theme.secondaryBtn
                }`}
              >
                <span>{m}月</span>
                {count > 0 && (
                  <span
                    className={`text-[10px] px-1.5 rounded-full ${
                      isSel ? 'bg-black/20' : 'bg-slate-500/20'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {canEdit && (
          <form onSubmit={handleAddEvent} className={`p-4 rounded-xl mb-5 grid grid-cols-1 sm:grid-cols-12 gap-2.5 ${theme.subCard}`}>
            <input
              type="text"
              placeholder="日程（例: 15日(水)）"
              value={newEventDate}
              onChange={e => setNewEventDate(e.target.value)}
              className={`sm:col-span-2 px-3 py-2 rounded-lg text-xs ${theme.input}`}
              required
            />
            <select
              value={newEventCategory}
              onChange={e => setNewEventCategory(e.target.value)}
              className={`sm:col-span-2 px-2.5 py-2 rounded-lg text-xs font-bold ${theme.input}`}
            >
              <option value="学校行事">学校行事</option>
              <option value="定期考査">定期考査</option>
              <option value="資格・検定">資格・検定</option>
              <option value="実習・見学">実習・見学</option>
            </select>
            <input
              type="text"
              placeholder={`${selectedMonth}月の行事タイトル`}
              value={newEventTitle}
              onChange={e => setNewEventTitle(e.target.value)}
              className={`sm:col-span-3 px-3 py-2 rounded-lg text-xs font-bold ${theme.input}`}
              required
            />
            <input
              type="text"
              placeholder="詳細・持ち物メモ"
              value={newEventDesc}
              onChange={e => setNewEventDesc(e.target.value)}
              className={`sm:col-span-3 px-3 py-2 rounded-lg text-xs ${theme.input}`}
            />
            <button type="submit" className={`sm:col-span-2 py-2 rounded-lg text-xs ${theme.primaryBtn}`}>
              {selectedMonth}月に追加
            </button>
          </form>
        )}

        <div className="space-y-3">
          {(portalData.events[selectedMonth] || []).length === 0 ? (
            <div className={`p-8 rounded-xl text-center text-sm ${theme.subCard} ${theme.mutedText}`}>
              {selectedMonth}月の行事予定はまだ登録されていません。
            </div>
          ) : (
            (portalData.events[selectedMonth] || []).map(ev => (
              <div key={ev.id} className={`p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${theme.subCard}`}>
                <div className="flex flex-wrap items-center gap-3">
                  <span
                    className={`px-3 py-1 rounded-lg font-mono font-extrabold text-xs sm:text-sm ${
                      darkMode ? 'bg-cyan-500/20 text-cyan-300' : 'bg-blue-900 text-white'
                    }`}
                  >
                    {selectedMonth}月{ev.date}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-amber-500/20 text-amber-600 dark:text-amber-300">
                    {ev.category}
                  </span>
                  <div>
                    <h3 className="font-extrabold text-sm sm:text-base">{ev.title}</h3>
                    {ev.desc && <p className={`text-xs mt-0.5 ${theme.mutedText}`}>{ev.desc}</p>}
                  </div>
                </div>

                {canEdit && (
                  <button
                    onClick={() => handleDeleteEvent(ev.id)}
                    className="self-end sm:self-center p-1.5 text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    )}

    {activeTab === 'cleaning' && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className={`lg:col-span-7 rounded-2xl p-5 ${theme.card}`}>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
                <RefreshCw className={`w-5 h-5 ${theme.accentText}`} />
                <span>掃除場所 ローテーション表</span>
              </h2>
              <p className={`text-xs mt-0.5 ${theme.mutedText}`}>
                次回自動入れ替え日：<strong className={theme.accentText}>{portalData.cleaning.nextSwitchDate}</strong>
              </p>
            </div>

            {canEdit && (
              <button
                onClick={() => performCleaningShuffle(false)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${theme.primaryBtn}`}
              >
                <RefreshCw className="w-4 h-4" />
                <span>今すぐランダム入れ替え</span>
              </button>
            )}
          </div>

          {canEdit && (
            <div className="space-y-3 mb-4">
              <div className={`p-3 rounded-xl flex flex-wrap items-center gap-3 text-xs ${theme.subCard}`}>
                <span className="font-bold">自動入れ替え設定日：</span>
                <input
                  type="date"
                  value={portalData.cleaning.nextSwitchDate}
                  onChange={e =>
                    syncToFirestore({
                      ...portalData,
                      cleaning: { ...portalData.cleaning, nextSwitchDate: e.target.value }
                    })
                  }
                  className={`px-2.5 py-1 rounded-lg ${theme.input}`}
                />
              </div>

              <form onSubmit={handleAddCleaningGroup} className={`p-3 rounded-xl flex flex-wrap gap-2 ${theme.subCard}`}>
                <input
                  type="text"
                  placeholder="班名・番号（例：1班（1〜6番））"
                  value={newCleanGroupName}
                  onChange={e => setNewCleanGroupName(e.target.value)}
                  className={`flex-1 min-w-[160px] px-3 py-1.5 rounded-lg text-xs ${theme.input}`}
                  required
                />
                <input
                  type="text"
                  placeholder="掃除場所（例：HR教室 前方）"
                  value={newCleanArea}
                  onChange={e => setNewCleanArea(e.target.value)}
                  className={`flex-1 min-w-[160px] px-3 py-1.5 rounded-lg text-xs ${theme.input}`}
                  required
                />
                <button type="submit" className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 ${theme.primaryBtn}`}>
                  <Plus className="w-3.5 h-3.5" /> 班・場所を追加
                </button>
              </form>
            </div>
          )}

          {portalData.cleaning.groups.length === 0 ? (
            <div className={`p-8 rounded-xl text-center text-xs sm:text-sm ${theme.subCard} ${theme.mutedText}`}>
              掃除班と担当場所はまだ登録されていません。
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {portalData.cleaning.groups.map(group => (
                <div key={group.id} className={`p-3.5 rounded-xl border flex items-start justify-between gap-2 ${theme.subCard}`}>
                  <div>
                    <div className={`text-xs font-extrabold ${theme.accentText}`}>{group.name}</div>
                    <div className="text-sm sm:text-base font-extrabold mt-1">{group.area}</div>
                  </div>
                  {canEdit && (
                    <button
                      onClick={() => handleDeleteCleaningGroup(group.id)}
                      className="p-1 text-slate-400 hover:text-rose-500 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className={`lg:col-span-5 rounded-2xl p-5 ${theme.card}`}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
              <UserCheck className={`w-5 h-5 ${theme.accentText}`} />
              <span>今日・今週の日直当番</span>
            </h2>
            {canEdit && (
              <button
                onClick={() => {
                  const nextNum = (portalData.dayDuty.currentNumber % 40) + 1;
                  syncToFirestore({
                    ...portalData,
                    dayDuty: { ...portalData.dayDuty, currentNumber: nextNum }
                  });
                  showToast(`日直を出席番号 ${nextNum}番 に進めました`);
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold ${theme.secondaryBtn}`}
              >
                次の番号へ進める
              </button>
            )}
          </div>

          <div
            className={`p-4 rounded-xl mb-4 text-center ${
              darkMode ? 'bg-cyan-950/60 border border-cyan-500/40' : 'bg-blue-50 border border-blue-200'
            }`}
          >
            <div className={`text-xs font-bold ${theme.mutedText}`}>本日の日直（出席番号順）</div>
            <div className={`text-2xl font-black mt-1 ${theme.accentText}`}>
              出席番号 {portalData.dayDuty.currentNumber} 番
            </div>
            <div className="text-xs mt-1 font-medium">
              （明日の予定：{ (portalData.dayDuty.currentNumber % 40) + 1 } 番）
            </div>
          </div>

          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
              <ClipboardList className="w-4 h-4" /> 日直タスクチェック（端末保存）
            </h3>

            {canEdit && (
              <form onSubmit={handleAddDutyTask} className="flex gap-1.5 mb-2.5">
                <input
                  type="text"
                  placeholder="日直タスクを追加..."
                  value={newDutyTaskLabel}
                  onChange={e => setNewDutyTaskLabel(e.target.value)}
                  className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs ${theme.input}`}
                />
                <button type="submit" className={`px-3 py-1.5 rounded-lg text-xs ${theme.primaryBtn}`}>
                  追加
                </button>
              </form>
            )}

            <div className="space-y-2">
              {portalData.dayDuty.tasks.map(task => {
                const done = !!checkedDutyTasks[task.id];
                return (
                  <div key={task.id} className={`p-2.5 rounded-xl flex items-center justify-between gap-2 ${theme.subCard}`}>
                    <button
                      onClick={() =>
                        setCheckedDutyTasks(prev => ({ ...prev, [task.id]: !prev[task.id] }))
                      }
                      className="flex-1 text-left flex items-center gap-3 text-xs sm:text-sm font-bold"
                    >
                      {done ? (
                        <CheckSquare className="w-5 h-5 text-emerald-500 shrink-0" />
                      ) : (
                        <Square className="w-5 h-5 text-slate-400 shrink-0" />
                      )}
                      <span className={done ? 'line-through opacity-60' : ''}>{task.label}</span>
                    </button>
                    {canEdit && (
                      <button
                        onClick={() => handleDeleteDutyTask(task.id)}
                        className="p-1 text-slate-400 hover:text-rose-500 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    )}

    {activeTab === 'absence' && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className={`lg:col-span-5 rounded-2xl p-5 ${theme.card}`}>
          <h2 className="text-base sm:text-lg font-extrabold flex items-center gap-2 mb-1">
            <Send className={`w-5 h-5 ${theme.accentText}`} />
            <span>欠席・遅刻・早退 連絡フォーム</span>
          </h2>
          <p className={`text-xs mb-4 ${theme.mutedText}`}>
            送信内容はクラスメイトには公開されず、管理者・担任のみ確認できます。
          </p>

          <form onSubmit={handleSubmitAbsence} className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold mb-1">日付</label>
                <input
                  type="date"
                  value={absDate}
                  onChange={e => setAbsDate(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl text-xs sm:text-sm ${theme.input}`}
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">連絡種別</label>
                <select
                  value={absType}
                  onChange={e => setAbsType(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl text-xs sm:text-sm font-bold ${theme.input}`}
                >
                  <option value="欠席">欠席</option>
                  <option value="遅刻">遅刻</option>
                  <option value="早退">早退</option>
                  <option value="公欠">公欠（検定・大会等）</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-bold mb-1">出席番号</label>
                <input
                  type="text"
                  placeholder="例: 12"
                  value={absNum}
                  onChange={e => setAbsNum(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl text-xs sm:text-sm ${theme.input}`}
                  required
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-bold mb-1">氏名</label>
                <input
                  type="text"
                  placeholder="フルネームを入力"
                  value={absName}
                  onChange={e => setAbsName(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl text-xs sm:text-sm ${theme.input}`}
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">理由・詳細（早退時間・体調など）</label>
              <textarea
                rows={3}
                placeholder="例：発熱（37.8℃）のため本日欠席します。／通院のため4限終了後に早退します。"
                value={absReason}
                onChange={e => setAbsReason(e.target.value)}
                className={`w-full px-3 py-2 rounded-xl text-xs sm:text-sm ${theme.input}`}
                required
              />
            </div>

            <button type="submit" className={`w-full py-2.5 rounded-xl text-sm flex items-center justify-center gap-2 ${theme.primaryBtn}`}>
              <Send className="w-4 h-4" />
              <span>連絡を送信する</span>
            </button>
          </form>
        </div>

        <div className={`lg:col-span-7 rounded-2xl p-5 ${theme.card}`}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
              <Shield className={`w-5 h-5 ${theme.accentText}`} />
              <span>受信した欠席・早退連絡一覧（管理者専用）</span>
            </h2>
          </div>

          {!canEdit ? (
            <div
              className={`p-8 rounded-2xl text-center border border-dashed ${
                darkMode ? 'border-cyan-800 bg-slate-900/50' : 'border-slate-300 bg-slate-50'
              }`}
            >
              <ShieldAlert className="w-10 h-10 mx-auto text-slate-400 mb-2" />
              <p className="font-extrabold text-sm">プライバシー保護のため非表示になっています</p>
            </div>
          ) : portalData.absences.length === 0 ? (
            <div className={`p-8 rounded-xl text-center text-xs sm:text-sm ${theme.subCard} ${theme.mutedText}`}>
              現在受信している欠席・早退連絡はありません。
            </div>
          ) : (
            <div className="space-y-3">
              {portalData.absences.map(ab => (
                <div
                  key={ab.id}
                  className={`p-4 rounded-xl border ${
                    ab.resolved
                      ? theme.subCard
                      : darkMode
                        ? 'bg-rose-950/30 border-rose-500/50'
                        : 'bg-rose-50 border-rose-300'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-md text-xs font-extrabold bg-rose-600 text-white">
                        {ab.type}
                      </span>
                      <span className="font-extrabold text-sm sm:text-base">
                        {ab.num}番 {ab.name}
                      </span>
                      <span className={`text-xs font-mono ${theme.mutedText}`}>（対象日: {ab.date}）</span>
                    </div>

                    <button
                      onClick={() => toggleAbsenceResolved(ab.id)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                        ab.resolved
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-700 hover:bg-slate-600 text-white'
                      }`}
                    >
                      {ab.resolved ? '✓ 確認済み' : '未確認（クリックで確認済みにする）'}
                    </button>
                  </div>

                  <p className="text-sm mt-2 leading-relaxed">{ab.reason}</p>
                  <div className={`text-xs mt-2 ${theme.mutedText}`}>送信日時: {ab.submittedAt}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    )}

    {activeTab === 'admin' && isMainAdmin && (
      <div className={`rounded-2xl p-5 ${theme.card}`}>
        <div className="mb-4">
          <h2 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
            <Users className={`w-5 h-5 ${theme.accentText}`} />
            <span>ホワイトリスト登録（最大{MAX_WHITELIST_USERS}名）・特別管理者権限</span>
          </h2>
          <p className={`text-xs mt-1 ${theme.mutedText}`}>
            現在登録人数：{portalData.users.length} / {MAX_WHITELIST_USERS} 名
          </p>
        </div>

        <form onSubmit={handleAddUser} className={`p-3.5 rounded-xl mb-5 flex flex-wrap gap-2 ${theme.subCard}`}>
          <input
            type="text"
            placeholder="番号（例: 05）"
            value={newUserNum}
            onChange={e => setNewUserNum(e.target.value)}
            className={`w-28 px-3 py-1.5 rounded-lg text-xs ${theme.input}`}
            required
          />
          <input
            type="text"
            placeholder="氏名・役割"
            value={newUserName}
            onChange={e => setNewUserName(e.target.value)}
            className={`flex-1 min-w-[150px] px-3 py-1.5 rounded-lg text-xs ${theme.input}`}
            required
          />
          <input
            type="email"
            placeholder="Googleメールアドレス"
            value={newUserEmail}
            onChange={e => setNewUserEmail(e.target.value)}
            className={`flex-1 min-w-[200px] px-3 py-1.5 rounded-lg text-xs ${theme.input}`}
            required
          />
          <select
            value={newUserGrantDuration}
            onChange={e => setNewUserGrantDuration(e.target.value)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold ${theme.input}`}
          >
            <option value="none">一般ユーザー</option>
            <option value="1h">特別管理者（1時間）</option>
            <option value="3d">特別管理者（3日間）</option>
            <option value="7d">特別管理者（7日間）</option>
          </select>
          <button type="submit" className={`px-4 py-1.5 rounded-lg text-xs ${theme.primaryBtn}`}>
            追加
          </button>
        </form>

        <div className="space-y-3">
          {portalData.users.map(u => {
            const isSpec = u.role === 'special_admin' && u.expiresAt && u.expiresAt > nowTick;
            return (
              <div key={u.id} className={`p-4 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-3 ${theme.subCard}`}>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold opacity-75">No.{u.num}</span>
                    <span className="font-extrabold text-sm sm:text-base">{u.name}</span>
                    {u.email && <span className={`text-xs ${theme.mutedText}`}>({u.email})</span>}
                    {u.role === 'main_admin' && (
                      <span className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 text-xs font-extrabold">
                        メイン管理者
                      </span>
                    )}
                    {isSpec && (
                      <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-xs font-extrabold">
                        特別管理者（{formatRemainingTime(u.expiresAt)}）
                      </span>
                    )}
                  </div>
                </div>

                {u.role !== 'main_admin' && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      onClick={() => grantSpecialAdmin(u.id, 1000 * 60 * 60 * 24 * 3)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold ${theme.primaryBtn}`}
                    >
                      3日間付与
                    </button>
                    <button
                      onClick={() => grantSpecialAdmin(u.id, 1000 * 60 * 60)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold ${theme.secondaryBtn}`}
                    >
                      1時間付与
                    </button>
                    {isSpec && (
                      <button
                        onClick={() => grantSpecialAdmin(u.id, 0)}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white"
                      >
                        権限解除
                      </button>
                    )}
                    <button
                      onClick={() => handleDeleteUser(u.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    )}
  </main>
</div>


);
}
