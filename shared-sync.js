// shared-sync.js - 鯨鯨成長計畫・跨分頁資料儲存與同步核心
const STORAGE_KEY = 'WHALE_GROWTH_PLAN_DATA_V2';

function getTodayStr() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

const TODAY_STR = getTodayStr();

const DEFAULT_STATE = {
    mainTitle: "鯨鯨成長計畫",
    subTitle: "每日修練定課本",
    syncToken: "WHALE-" + Math.floor(1000 + Math.random() * 9000),
    dailyGoalConfirmedDate: "",
    totalStars: 0,
    sutra: {
        currentVolume: 401,
        lastReadPage: 1,
        dailyStartPage: 1,
        todayGoalPages: 4,
        todayCompletedPages: 0,
        lastResetDate: TODAY_STR,
        fontScale: 100,
        showBopomofo: true
    },
    wisdom: {
        wisdom1: { title: "廣論課", lastNoteDate: "", progress: 40, teacherPoints: "1. 聽聞軌理：斷器三過、具六想。\n2. 思惟修習所聞法義。", note: "" },
        wisdom2: { title: "戒學課", lastNoteDate: "", progress: 30, teacherPoints: "1. 戒為無上菩提本，應當一心持淨戒。", note: "" },
        wisdom3: { title: "全廣課", lastNoteDate: "", progress: 50, teacherPoints: "1. 跟著師父與老師的理路深入思惟。", note: "" },
        wisdom4: { title: "念死課", lastNoteDate: "", progress: 35, teacherPoints: "1. 決定死、死無定期、死時除法外餘皆無益。", note: "" },
        wisdom5: { title: "提升課", lastNoteDate: "", progress: 20, teacherPoints: "1. 隨喜自他善行，發起增上意樂。", note: "" }
    },
    awareness: {
        todayGoalCount: 20,
        lastResetDate: TODAY_STR,
        items: [
            { id: "aw-1", title: "第 1 點：情緒與念頭生起時的即時覺察", desc: "當煩惱或緊繃念頭生起時，第一時間認出它。", todayCount: 0 },
            { id: "aw-2", title: "第 2 點：言語與行為前的正念停頓", desc: "開口說話或行動前，先覺察動機是否清淨。", todayCount: 0 }
        ]
    },
    meritToggles: {
        refugeDate: "",
        prayerDate: ""
    },
    virtueToggles: {
        morningVowDate: "",
        mealOfferingDate: "",
        nightDedicationDate: ""
    },
    english: {
        completedDays: [],
        completedDates: [],
        notesByDay: {},
        youtubeByDay: {}
    },
    history: {}
};

function loadWhaleState() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return JSON.parse(JSON.stringify(DEFAULT_STATE));
        const parsed = JSON.parse(raw);
        const state = {
            ...DEFAULT_STATE,
            ...parsed,
            sutra: { ...DEFAULT_STATE.sutra, ...(parsed.sutra || {}) },
            wisdom: { ...DEFAULT_STATE.wisdom, ...(parsed.wisdom || {}) },
            awareness: { ...DEFAULT_STATE.awareness, ...(parsed.awareness || {}) },
            meritToggles: { ...DEFAULT_STATE.meritToggles, ...(parsed.meritToggles || {}) },
            virtueToggles: { ...DEFAULT_STATE.virtueToggles, ...(parsed.virtueToggles || {}) },
            english: { ...DEFAULT_STATE.english, ...(parsed.english || {}) }
        };
        if (state.awareness.lastResetDate !== TODAY_STR) {
            state.awareness.lastResetDate = TODAY_STR;
            state.awareness.items.forEach(i => i.todayCount = 0);
            saveWhaleState(state);
        }
        if (state.sutra.lastResetDate !== TODAY_STR) {
            state.sutra.lastResetDate = TODAY_STR;
            state.sutra.todayCompletedPages = 0;
            state.sutra.dailyStartPage = state.sutra.lastReadPage || 1;
            saveWhaleState(state);
        }
        return state;
    } catch (e) {
        return JSON.parse(JSON.stringify(DEFAULT_STATE));
    }
}

function calculateAllPcts(state) {
    // 1. 見（wisdom1 ~ wisdom5）
    const wKeys = ['wisdom1', 'wisdom2', 'wisdom3', 'wisdom4', 'wisdom5'];
    const wDone = wKeys.filter(k => state.wisdom[k]?.lastNoteDate === TODAY_STR).length;
    const jianPct = Math.round((wDone / wKeys.length) * 100);

    // 2. 方（日日般若 + 日日覺察 + 日日皈依 + 日日祈求）
    const readToday = state.sutra.todayCompletedPages || 0;
    const sutraRatio = Math.min(1, readToday / Math.max(1, state.sutra.todayGoalPages));
    const totalAw = state.awareness.items.reduce((s, i) => s + (i.todayCount || 0), 0);
    const awRatio = Math.min(1, totalAw / Math.max(1, state.awareness.todayGoalCount));
    const refugeRatio = state.meritToggles.refugeDate === TODAY_STR ? 1 : 0;
    const prayerRatio = state.meritToggles.prayerDate === TODAY_STR ? 1 : 0;
    const fangPct = Math.round(((sutraRatio + awRatio + refugeRatio + prayerRatio) / 4) * 100);

    // 3. 其（晨起發願 + 餐餐供養 + 夜間迴向）
    const vCount = [
        state.virtueToggles.morningVowDate === TODAY_STR,
        state.virtueToggles.mealOfferingDate === TODAY_STR,
        state.virtueToggles.nightDedicationDate === TODAY_STR
    ].filter(Boolean).length;
    const qiPct = Math.round((vCount / 3) * 100);

    // 4. 英（49天挑戰）
    const engDays = state.english.completedDays?.length || 0;
    const engPct = Math.min(100, Math.round((engDays / 49) * 100));

    return { jianPct, fangPct, qiPct, engPct, engDays };
}

function saveWhaleState(state) {
    const stats = calculateAllPcts(state);
    if (!state.history) state.history = {};
    const allDone = (stats.jianPct === 100 && stats.fangPct === 100 && stats.qiPct === 100 && stats.engPct === 100);
    const prevAllDone = state.history[TODAY_STR]?.allDone || false;
    if (allDone && !prevAllDone) {
        state.totalStars = (state.totalStars || 0) + 1;
    }
    state.history[TODAY_STR] = { ...stats, allDone };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function exportSyncCode(state) {
    return btoa(unescape(encodeURIComponent(JSON.stringify(state))));
}

function importSyncCode(codeStr) {
    const json = decodeURIComponent(escape(atob(codeStr.trim())));
    const imported = JSON.parse(json);
    saveWhaleState(imported);
    return imported;
}
