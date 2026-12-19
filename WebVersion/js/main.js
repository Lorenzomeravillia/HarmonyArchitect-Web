// iOS detection (must precede start overlay handler)
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;

let currentSessionId = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : 'sim-' + Date.now();
let currentSessionStart = null;
let currentChallengeStart = null;
let currentRevealUsed = false;
let currentSoloUsed = false;
let currentChallengeReplays = 0;
let currentSessionReplayCount = 0;
let currentSessionRevealCount = 0;

window._playbackSessionId = 0;
window.cancelActivePlaybacks = function() {
    window._playbackSessionId++;
    if (window.audioEngine && window.audioEngine.stopAll) window.audioEngine.stopAll();
};

// Sample-cache service worker: after the first visit, instrument samples are
// served from device storage instead of the network (see sw.js for the
// versioning contract). Registered as early as possible so it controls the
// page before the user taps START and the first sample loads begin.
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js')
        .then(reg => { if (window.audioEngine) window.audioEngine.logEvent('sample-cache SW registered, scope=' + reg.scope); })
        .catch(e => { if (window.audioEngine) window.audioEngine.logEvent('sample-cache SW registration failed: ' + e.message); });
}

document.addEventListener("DOMContentLoaded", async () => {
    if (window.dbClient) window.dbClient.init();

    // [B2B MIGRATION] Class Join Interceptor
    const urlParams = new URLSearchParams(window.location.search);
    const joinCode = urlParams.get('join_class');
    
    if (joinCode) {
        document.getElementById('start_overlay').style.display = 'none';
        document.getElementById('join_class_modal').style.display = 'flex';
        
        document.getElementById('btn_confirm_join').onclick = async () => {
            const name = document.getElementById('join_student_name').value.trim();
            if (!name) return;
            
            document.getElementById('btn_confirm_join').innerText = 'Connessione Cloud...';
            
            let checks = 0;
            while ((!window.dbClient || !window.dbClient.isReady) && checks < 50) {
                await new Promise(r => setTimeout(r, 100));
                checks++;
            }
            
            if (window.dbClient && window.dbClient.isReady) {
                const { data: cData } = await window.dbClient.supabase.schema('cv').from('classes').select('id, name').eq('invite_code', joinCode).single();
                if (cData) {
                    const uid = window.dbClient.getUserId();
                    await window.dbClient.supabase.schema('cv').from('class_members').upsert({
                        class_id: cData.id,
                        user_id: uid,
                        display_name: name
                    });
                    
                    alert("Welcome to the class: " + cData.name + "! From now on, all your exercises will automatically generate reports for your teacher.");
                    window.history.replaceState({}, document.title, window.location.pathname);
                } else {
                    const e = document.getElementById('join_error_text');
                    e.innerText = "Class code disabled or not found.";
                    e.style.display = 'block';
                    return;
                }
            } else {
                alert("Database connector offline.");
            }
            
            document.getElementById('join_class_modal').style.display = 'none';
            document.getElementById('start_overlay').style.display = 'flex';
        };
    }

    // Event Delegation tracking for Solos
    document.getElementById("solo_buttons_frame")?.addEventListener("click", () => currentSoloUsed = true, true);

    // ── Welcome and start ──────────────────────────────────
    // The welcome's button unlocks audio (on iOS it must happen inside a tap)
    // without playing anything; the samples load while the student reads.
    // Someone new then answers one question, where to start; anyone else goes
    // back to where they were. Nothing plays until the student taps START,
    // which pulses meanwhile (gui.updateVeil). The rest is explained in place,
    // when it is needed (coach.js: CVCoach.tips), not in a tour up front.
    // Why: Apple HIG on onboarding and NN/g on tutorials (docs/decisioni.md).
    const WELCOME_KEY = 'cv_welcome_v1';
    let startOverlay = document.getElementById("start_overlay");
    let welcomeIsNew = false;           // set by fillWelcome() at the end of the start-up

    function isNewStudent() {
        if (localStorage.getItem(WELCOME_KEY)) return false;
        let store = null;
        try { store = JSON.parse(localStorage.getItem('cv_path_v1') || 'null'); } catch (e) {}
        const used = localStorage.getItem(LEVEL_KEY) || localStorage.getItem('cv_familiarity') || localStorage.getItem(PROG_STYLE_KEY)
            || localStorage.getItem('coachMarksShown_v2') || (store && store.units && Object.keys(store.units).length);
        return !used;
    }

    // Must stay synchronous in the tap: the engine's session kick needs the
    // live gesture to bless the activator's first play(). The silence-<audio>
    // activator is owned by the engine: do NOT play it here (see
    // unlockAndLoad in audio_engine.js).
    function unlockAudio() {
        try {
            if ('mediaSession' in navigator) {
                navigator.mediaSession.metadata = new MediaMetadata({
                    title: 'ClearVoicing',
                    artist: 'Ear Training',
                    album: 'ClearVoicing'
                });
                navigator.mediaSession.playbackState = 'playing';
            }
        } catch (e) {
            if (window.audioEngine) window.audioEngine.logEvent('mediaSession setup THREW: ' + e.message);
        }
        window.audioEngine.unlockAndLoad();
        if (!isIOS) {
            if (document.documentElement.requestFullscreen) {
                document.documentElement.requestFullscreen().catch(() => {});
            } else if (document.documentElement.webkitRequestFullscreen) {
                document.documentElement.webkitRequestFullscreen();
            }
        }
    }

    // Into the exercise: the first question is ready, silent, START pulsing.
    // then: 'settings' opens the settings, 'exercise' the exercise sheet.
    function enterApp(then) {
        try { localStorage.setItem(WELCOME_KEY, '1'); } catch (e) {}
        startOverlay.style.display = 'none';
        // After the question is ready: building it closes the settings.
        Promise.resolve(startNewChallenge()).then(() => {
            if (then === 'settings') {
                openSettings();
                if (window.CVCoach) window.CVCoach.tips(['settings']);
            } else if (then === 'exercise') openExerciseSheet();
        });
        watchAudio();
    }

    // Audio watchdog: if the engine is not up a few seconds after entering,
    // show the real status on screen (the classic iOS unlock failure).
    function watchAudio() {
        let waited = 0;
        const t = setInterval(() => {
            waited += 250;
            const eng = window.audioEngine;
            if (eng && eng.ready) clearInterval(t);
            else if (waited >= 4000) {
                clearInterval(t);
                showAudioTrouble(eng ? eng.getAudioStatus() : 'audio engine missing');
            }
        }, 250);
    }

    // The path chosen on the welcome becomes the current exercise.
    function choosePath(pathId) {
        CVCurriculum.setCurrentPath(pathId);
        localStorage.setItem(PLAY_MODE_KEY, 'Path');
        const menu = document.getElementById('play_mode_menu');
        if (menu) menu.value = 'Path';
        syncStyleVisibility();
        repopulateLevels();
        repopulateKeys();
        updateExerciseSummary();
    }
    const chosenPath = () => (document.querySelector('.welcome-path[aria-checked="true"]') || {}).dataset?.path || 'generale';

    document.getElementById('welcome_start')?.addEventListener('click', () => {
        unlockAudio();
        if (!welcomeIsNew) { enterApp(); return; }
        document.getElementById('welcome_home').hidden = true;
        document.getElementById('welcome_choice').hidden = false;
        startOverlay.scrollTop = 0;
    });
    document.querySelectorAll('.welcome-path').forEach(b => b.addEventListener('click', () => {
        document.querySelectorAll('.welcome-path').forEach(o => o.setAttribute('aria-checked', o === b ? 'true' : 'false'));
    }));
    document.getElementById('welcome_go')?.addEventListener('click', () => { choosePath(chosenPath()); enterApp(); });
    document.getElementById('welcome_settings')?.addEventListener('click', () => { choosePath(chosenPath()); enterApp('settings'); });
    document.getElementById('welcome_free')?.addEventListener('click', () => { choosePath(chosenPath()); enterApp('exercise'); });

    // Visible, only-on-failure audio diagnostic. Appears as a tappable banner so
    // the user can report exactly where audio breaks (context state, sample load,
    // fallback) — essential for an iOS issue that can't be reproduced off-device.
    let audioTroubleTimer = null;
    function hideAudioTrouble() {
        if (audioTroubleTimer) { clearInterval(audioTroubleTimer); audioTroubleTimer = null; }
        const b = document.getElementById('audio_trouble');
        if (b) b.remove();
    }

    // Keep the banner live while it is on screen. The recovery work that
    // matters most happens AFTER the first failure — the watchdog re-poking
    // the context for minutes, the activator contention test — and a snapshot
    // taken the instant audio failed never shows any of it.
    function startAudioTroubleRefresh() {
        if (audioTroubleTimer) return;
        audioTroubleTimer = setInterval(() => {
            const eng = window.audioEngine;
            if (!eng || !document.getElementById('audio_trouble')) return;
            const banner = document.getElementById('audio_trouble');
            if (eng.ready && !banner.dataset.sticky) { hideAudioTrouble(); return; }
            const st = document.getElementById('audio_trouble_status');
            const lg = document.getElementById('audio_trouble_log');
            if (st) st.textContent = eng.getAudioStatus();
            if (lg) {
                const atBottom = lg.scrollTop + lg.clientHeight >= lg.scrollHeight - 4;
                lg.textContent = eng.getDebugLog();
                if (atBottom) lg.scrollTop = lg.scrollHeight;
            }
        }, 2000);
    }

    // The engine reports failures that happen later than the start tap
    // (e.g. recovery after a long spell in the background).
    // Kept on screen even if the <audio> fallback makes the app ready again:
    // the log is what tells us why Web Audio didn't come back.
    window.addEventListener('cv-audio-trouble', (e) => {
        showAudioTrouble(e.detail || '');
        const b = document.getElementById('audio_trouble');
        if (b) b.dataset.sticky = '1';
    });

    function showAudioTrouble(status) {
        let b = document.getElementById('audio_trouble');
        if (!b) {
            b = document.createElement('div');
            b.id = 'audio_trouble';
            b.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:99998;max-height:55vh;overflow-y:auto;'
                + 'background:#3A1B1B;border:1px solid #E8873D;color:#FFD9B0;border-radius:10px;'
                + 'padding:10px 32px 10px 12px;font:600 12px/1.4 Inter,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.5);';
            document.body.appendChild(b);
        }
        const log = window.audioEngine ? window.audioEngine.getDebugLog() : '';
        const wedged = (status || '').includes('audio-system-wedged');
        const headline = wedged
            ? '<b style="color:#E8873D;">L\'audio di iOS è bloccato a livello di sistema.</b> Riavvia il telefono per ripristinarlo (non dipende dall\'app).<br>'
            : '<b style="color:#E8873D;">Audio didn\'t start.</b> Check the side mute switch.<br>';
        b.innerHTML = '<button id="audio_trouble_close" aria-label="Close" style="position:absolute;top:6px;right:8px;width:26px;height:26px;border:none;background:transparent;color:#FFD9B0;font-size:20px;line-height:1;cursor:pointer;">&times;</button>'
            + headline
            + '<span id="audio_trouble_status" style="opacity:.8;font-weight:400;">' + status + '</span>'
            + '<pre id="audio_trouble_log" style="white-space:pre-wrap;font:400 10px/1.4 monospace;opacity:.7;margin:8px 0 0;max-height:22vh;overflow-y:auto;">' + log + '</pre>'
            + '<div style="display:flex;gap:8px;margin-top:8px;">'
            + '<button id="audio_trouble_retry" style="flex:1;padding:8px;border-radius:6px;border:1px solid #E8873D;background:#E8873D;color:#1a0f08;font-weight:700;">Retry</button>'
            + '<button id="audio_trouble_copy" style="flex:1;padding:8px;border-radius:6px;border:1px solid #FFD9B0;background:transparent;color:#FFD9B0;font-weight:700;">Copy log</button>'
            + '</div>';

        document.getElementById('audio_trouble_close').onclick = () => hideAudioTrouble();
        startAudioTroubleRefresh();

        document.getElementById('audio_trouble_retry').onclick = async () => {
            try { if (window.audioEngine) await window.audioEngine.forceRecover(); } catch (e) {}
            // If recovery worked, dismiss the banner and play; otherwise refresh
            // the diagnostic in place so the user can see the latest state/log.
            if (window.audioEngine && window.audioEngine.ready) {
                hideAudioTrouble();
                const pb = document.getElementById('play_btn');
                if (pb) pb.click();
                return;
            }
            const pb = document.getElementById('play_btn');
            if (pb) pb.click();
            setTimeout(() => {
                if (window.audioEngine && window.audioEngine.ready) { hideAudioTrouble(); return; }
                const st = document.getElementById('audio_trouble_status');
                const lg = document.getElementById('audio_trouble_log');
                if (st) st.textContent = window.audioEngine ? window.audioEngine.getAudioStatus() : '';
                if (lg) lg.textContent = window.audioEngine ? window.audioEngine.getDebugLog() : '';
            }, 1200);
        };
        document.getElementById('audio_trouble_copy').onclick = async () => {
            const text = (window.audioEngine ? window.audioEngine.getAudioStatus() : '') + '\n\n' + log;
            const btn = document.getElementById('audio_trouble_copy');
            try {
                await navigator.clipboard.writeText(text);
                btn.textContent = 'Copied!';
            } catch (e) {
                btn.textContent = 'Copy failed';
            }
            setTimeout(() => { btn.textContent = 'Copy log'; }, 1500);
        };
    }

    window.gui = new GUI();

    console.log("=== MAIN JS: INIT ===");
    console.log("window.dbClient =", window.dbClient);

    // ── Paywall Dynamic Rendering ──────────────────────────
    function showPaywall() {
        const title = document.querySelector('#paywall_modal h2');
        const bodyText = document.getElementById('paywall_body_text');
        const loginBtn = document.getElementById('paywall_login_btn');
        const upgradeBtn = document.getElementById('paywall_upgrade_btn');
        
        const user = window.dbClient?.user;
        const authProv = user?.app_metadata?.provider || 'anonymous';
        if (user && authProv !== 'anonymous') {
            loginBtn.classList.add('hidden');
            upgradeBtn.classList.remove('hidden');
            bodyText.textContent = "Your daily free slots are exhausted. Upgrade to PRO for infinite practice!";
            title.textContent = "Unlock Infinite Power ⚡";
        } else {
            loginBtn.classList.remove('hidden');
            upgradeBtn.classList.add('hidden');
            bodyText.textContent = "You've used all your anonymous sessions for today! Login to save your progress.";
            title.textContent = "Out of Energy ⚡";
        }
        document.getElementById('paywall_modal').classList.remove('hidden');
    }

    // ── Supabase & Auth Initialization ─────────────────────
    const profileBtn = document.getElementById('user_profile_btn');
    const authModal = document.getElementById('auth_modal');
    const paywallModal = document.getElementById('paywall_modal');
    const energyBadge = document.getElementById('energy_badge');

    window.getDbEnergy = async () => {
        if (window.dbClient) return await window.dbClient.getEnergy();
        return '∞';
    };

    window.consumeDbEnergy = async () => {
        return true; // Infinite energy during beta phase
    };

    async function updateEnergyUI() {
        let e = await window.getDbEnergy();
        if (energyBadge) energyBadge.textContent = e === '∞' ? '∞' : e;
    }

    // Since dbClient initializes asynchronously inside DOMContentLoaded, we don't need a heavy callback observer. 
    // We just poll or wait for dbClient.isReady
    // Adaptive polling for dbClient readiness to avoid slow-network races
    const dbPoller = setInterval(async () => {
        if (window.dbClient && window.dbClient.isReady) {
            clearInterval(dbPoller);
            
            if (window.dbClient.user) {
                const isAnon = window.dbClient.user.app_metadata?.provider === 'anonymous';
                if (!isAnon) {
                    authModal.classList.add('hidden');
                    document.getElementById('auth_msg').textContent = "Logged in as " + window.dbClient.user.email;
                }
                
                // Tutti gli iscritti a una classe (anche Maestri in test) meritano di vedere il loro nome palesarsi
                window.dbClient.supabase.schema('cv').from('class_members')
                    .select('display_name')
                    .eq('user_id', window.dbClient.user.id)
                    .limit(1)
                    .single()
                    .then(({ data }) => {
                        if (data && data.display_name) {
                            const badgeName = document.getElementById('student_badge_name');
                            const badgeContainer = document.getElementById('student_badge_container');
                            if (badgeName && badgeContainer) {
                                badgeName.innerText = data.display_name;
                                badgeContainer.style.display = 'flex';
                            }
                        }
                    }).catch(e => { /* Not a student, suppress error */ });
            }
            await updateEnergyUI();
        }
    }, 500);

    profileBtn?.addEventListener('click', () => {
        const user = window.dbClient?.user;
        const isAnon = user?.app_metadata?.provider === 'anonymous';
        if (user && !isAnon) {
            alert("Logged in as: " + user.email + "\nTier: free");
        } else {
            authModal.classList.remove('hidden');
        }
    });

    document.getElementById('auth_close_btn')?.addEventListener('click', () => {
        authModal.classList.add('hidden');
    });
    // Click backdrop to close
    authModal?.addEventListener('click', (e) => {
        if (e.target === authModal) authModal.classList.add('hidden');
    });
    paywallModal?.addEventListener('click', (e) => {
        if (e.target === paywallModal) paywallModal.classList.add('hidden');
    });

    document.getElementById('auth_magic_link_btn')?.addEventListener('click', async () => {
        const email = document.getElementById('auth_email').value;
        if (!email || !email.includes('@')) return alert("Enter a valid email");
        
        const btn = document.getElementById('auth_magic_link_btn');
        btn.textContent = "Sending...";
        
        try {
            const client = window.getDbClient();
            if (!client) {
                btn.textContent = "Send Magic Link ✉️";
                return alert("Fatal error: cannot initialize Auth service. Are you offline?");
            }
            const { error } = await client.auth.signInWithOtp({ email: email });
            if (error) {
                alert("Error: " + error.message);
                btn.textContent = "Send Magic Link ✉️";
            } else {
                document.getElementById('auth_msg').textContent = "Check your email for the login link!";
                btn.style.display = 'none';
            }
        } catch (err) {
            console.error("Auth Exception:", err);
            alert("Network error. Please check your connection or ad-blocker.");
            btn.textContent = "Send Magic Link ✉️";
        }
    });
    // Paywall beta bypass
    document.getElementById('beta_bypass_btn')?.addEventListener('click', (e) => {
        e.preventDefault();
        localStorage.setItem('beta_bypass', 'true');
        alert("Developer Beta Bypass Activated! You now have unlimited local test energy.");
        document.getElementById('paywall_modal').classList.add('hidden');
        updateEnergyUI();
    });
    // Paywall buttons
    document.getElementById('paywall_login_btn')?.addEventListener('click', () => {
        paywallModal.classList.add('hidden');
        authModal.classList.remove('hidden');
    });
    
    document.getElementById('paywall_upgrade_btn')?.addEventListener('click', () => {
        alert("Redirecting to LemonSqueezy Checkout... (To be implemented)");
    });

    // ── Settings toggle (all viewports, starts closed) ─────
    const settingsToggle = document.getElementById("settings_toggle");
    const settingsPanel  = document.getElementById("settings_collapsible");

    function openSettings()  {
        settingsPanel?.classList.add("open");
        if (settingsToggle) settingsToggle.textContent = "⚙▴";
    }
    function closeSettings() {
        settingsPanel?.classList.remove("open");
        if (settingsToggle) settingsToggle.textContent = "⚙";
    }

    settingsToggle?.addEventListener("click", () => {
        if (settingsPanel?.classList.contains("open")) closeSettings();
        else {
            openSettings();
            // The first time, a few words on what is in there.
            if (window.CVCoach) setTimeout(() => window.CVCoach.tips(['settings']), 350);
        }
    });

    // ── Gentle resume on first touchstart (iOS fallback) ───
    // ctx may be null if unlockAndLoad() hasn't fired yet — use optional chaining.
    document.addEventListener('touchstart', function () {
        if (window.audioEngine?.ctx?.state === 'suspended') {
            window.audioEngine.ctx.resume().catch(() => {});
        }
    }, { once: true, passive: true });

    // ── Reset button ────────────────────────────────────────
    document.getElementById('reset_btn')?.addEventListener('click', resetSession);

    // Exercise content and the pure helpers that work on it live in
    // content.js (window.CVContent), where the tests can load them too.
    const {
        ROOTS, GUITAR_SINGLE_LEVEL, GUITAR_PROG_STYLE, GUITAR_QUALITY_ROOTS, GUITAR_KEYS,
        isMinorTemplate, LEVEL_POOLS_SINGLE, PROG_STYLES, getProgPool, transposeChord
    } = window.CVContent;
    const CVContent = window.CVContent;
    const CVExercises = window.CVExercises;
    const CVCurriculum = window.CVCurriculum;
    // The question on screen (see js/exercises/common.js for its shape).
    window.cvChallenge = null;
    const curVoicings = () => (window.cvChallenge ? window.cvChallenge.voicings : null);

    // ── Notation (global) ───────────────────────────────────────────────────
    // Italian students read fixed-do names (Do, Re, Mi), not letter names.
    // This is a display layer only: every internal symbol, answer comparison
    // and DB payload stays on the English sigla.
    const NOTATION_KEY = 'cv_notation';
    const NOTE_IT    = { C:'Do', D:'Re', E:'Mi', F:'Fa', G:'Sol', A:'La', B:'Si' };
    const QUALITY_IT = { '':'maggiore', 'm':'minore', 'dim':'diminuito', 'aug':'aumentato' };

    function getNotation() {
        const sel = document.getElementById('notation_menu');
        if (sel && sel.value) return sel.value;
        // Italian by default: the app is used by Italian students, who read
        // fixed-do names. Anyone who has picked a notation keeps their choice,
        // since that is stored and wins over this fallback.
        return localStorage.getItem(NOTATION_KEY) || 'it';
    }

    // "Bb" → "Sib", "Am" → "Lam". With expand, basic triads are spelled out
    // ("La minore") — used where there are few buttons and clarity wins.
    function chordToItalian(sym, expand) {
        const m = String(sym).match(/^([A-G])([b#]?)(.*)$/);
        if (!m) return sym;
        const base = NOTE_IT[m[1]] + m[2];
        const qual = m[3];
        if (expand && QUALITY_IT[qual] !== undefined) {
            return qual === '' ? base + ' maggiore' : base + ' ' + QUALITY_IT[qual];
        }
        return base + qual;
    }

    // Answer labels come in two shapes: a bare chord symbol (single-chord mode)
    // or "Roman numerals\n(C - F - G)" (progressions). Only the chord tokens
    // are translated — the roman-numeral line is already language-neutral.
    function localizeAnswerText(text) {
        if (getNotation() !== 'it') return text;
        const lines = String(text).split('\n');
        if (lines.length > 1) {
            lines[1] = lines[1].replace(/\(([^)]*)\)/, (_, inner) =>
                '(' + inner.split(' - ').map(c => chordToItalian(c.trim(), false)).join(' - ') + ')');
            return lines.join('\n');
        }
        return chordToItalian(text, true);
    }

    const PROG_STYLE_KEY = 'cv_prog_style';
    const LEVEL_KEY      = 'cv_level';
    const PLAY_MODE_KEY  = 'cv_play_mode';

    // 'path' (the step-by-step Percorso), 'chord' or 'progression' (free practice).
    function getPlayMode() {
        const v = document.getElementById('play_mode_menu')?.value || '';
        return v === 'Path' ? 'path' : v.includes('Progression') ? 'progression' : 'chord';
    }

    function isOptimizedVoicing() {
        return document.getElementById('voice_leading_menu').value.includes('Optimized');
    }

    // What the next question is built from: the current step of the path, or
    // the free selection (type and level, plus the style for progressions).
    //   { type, config, guitar, level, pathId?, unitId? }
    function currentPlan() {
        const mode = getPlayMode();
        if (mode === 'path') {
            const pathId = CVCurriculum.currentPathId();
            const unitId = CVCurriculum.currentUnitId(pathId);
            const unit = CVCurriculum.unitById(unitId);
            return { type: unit.type, config: CVCurriculum.unitConfig(unit), guitar: !!CVCurriculum.getPath(pathId).guitar,
                     level: CVCurriculum.unitNumber(pathId, unitId), pathId, unitId,
                     // The rung of the timbre ladder being practised (null: no ladder here).
                     rung: CVCurriculum.ladderOf(unitId) ? CVCurriculum.currentRung(unitId) : null };
        }
        const level = document.getElementById('level_select').value;
        if (mode === 'progression') {
            const style = getProgStyle();
            return { type: 'progression', config: { style, level, pool: getProgPool(style, level) },
                     guitar: style === GUITAR_PROG_STYLE, level: parseInt(level) || 1 };
        }
        const pool = LEVEL_POOLS_SINGLE[level] || LEVEL_POOLS_SINGLE["1: Basic Triads"];
        return { type: 'chord', config: { qualities: CVContent.qualitiesOf(pool), size: 4 },
                 guitar: level === GUITAR_SINGLE_LEVEL, level: parseInt(level) || 1 };
    }
    function getProgStyle() {
        const sel = document.getElementById('style_menu');
        if (sel && sel.value && PROG_STYLES[sel.value]) return sel.value;
        const saved = localStorage.getItem(PROG_STYLE_KEY);
        return (saved && PROG_STYLES[saved]) ? saved : 'Classical';
    }

    // ── Familiarity map (local, no login needed) ────────────────────────────
    // A lightweight per-item tally in localStorage that fills up as you play,
    // so progress is *visible* and accumulates over time. Works offline and for
    // anonymous users (the cloud SM-2 data only exists once logged in), which is
    // exactly the moment that matters: the first sessions on a fresh install.
    const FAM_KEY = 'cv_familiarity';
    function loadFam() {
        try { return JSON.parse(localStorage.getItem(FAM_KEY) || '{}'); } catch (e) { return {}; }
    }
    function recordFam(category, key, correct) {
        if (!category || !key) return;
        const fam = loadFam();
        if (!fam[category]) fam[category] = {};
        const cell = fam[category][key] || { seen: 0, correct: 0 };
        cell.seen += 1;
        if (correct) cell.correct += 1;
        fam[category][key] = cell;
        try { localStorage.setItem(FAM_KEY, JSON.stringify(fam)); } catch (e) {}
    }
    // Returns a familiarity tier 0..3 (none / learning / familiar / mastered).
    function famTier(cell) {
        if (!cell || cell.seen === 0) return 0;
        const r = cell.correct / cell.seen;
        if (cell.seen >= 3 && r >= 0.85) return 3;
        if (r >= 0.5) return 2;
        return 1;
    }
    // ── Session tracking ────────────────────────────────────
    let sessionCorrect = 0;
    let sessionTotal   = 0;
    let streak         = 0;

    function getSessionSize() {
        const sel = document.getElementById('session_size_menu');
        return sel ? parseInt(sel.value) : 5;
    }

    // ── Earcons ─────────────────────────────────────────────
    function playEarcon(correct) {
        try {
            let ctx = window.audioEngine?.ctx;
            if (!ctx) return;
            let now = ctx.currentTime;
            let gain = ctx.createGain();
            gain.connect(ctx.destination);
            gain.gain.setValueAtTime(0.15, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + (correct ? 0.3 : 0.25));
            if (correct) {
                [523.25, 659.25].forEach((f, i) => {
                    let osc = ctx.createOscillator();
                    osc.type = 'sine';
                    osc.frequency.value = f;
                    osc.connect(gain);
                    osc.start(now + i * 0.05);
                    osc.stop(now + 0.3);
                });
            } else {
                [200, 212].forEach(f => {
                    let osc = ctx.createOscillator();
                    osc.type = 'sawtooth';
                    osc.frequency.value = f;
                    osc.connect(gain);
                    osc.start(now);
                    osc.stop(now + 0.25);
                });
            }
        } catch (e) {}
    }

    // ── Progress updates ────────────────────────────────────
    function updateProgress() {
        const sz   = getSessionSize();
        const fill = document.getElementById('progress_fill');
        const text = document.getElementById('progress_text');
        const topFill = document.getElementById('top_progress_fill');
        const pct  = sessionTotal > 0 ? Math.round(sessionCorrect / sessionTotal * 100) : 0;
        const prog = Math.min((sessionTotal / sz) * 100, 100);
        if (fill)    fill.style.width = prog + '%';
        if (topFill) topFill.style.width = prog + '%';
        if (text)    text.textContent = '✓' + sessionCorrect + '/' + sz + ' (' + pct + '%)';
    }

    function updateStreak() {
        const badge = document.getElementById('streak_badge');
        if (!badge) return;
        if (streak >= 2) {
            badge.style.display = 'inline';
            badge.textContent = '🔥' + streak;
            badge.style.animation = 'none';
            badge.offsetHeight; // reflow
            badge.style.animation = '';
        } else {
            badge.style.display = 'none';
        }
    }

    // ── Post-answer feedback ────────────────────────────────
    // Understated, adult tone — confirmation without gamified noise.
    const CORRECT_MSGS = ['Correct.', "That's the one.", 'Yes — well heard.', 'Right.', 'Exactly.'];
    const WRONG_MSGS   = ['Not quite.', 'Close — listen again.', 'Not this time.'];

    function pickMsg(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

    // The session's last question has been answered: the feedback stays, so
    // the last question can be heard again, and the Next button leads to the
    // session's result instead of a new question.
    const sessionOver = () => sessionTotal >= getSessionSize();

    function showNextPopup(correct, revealed, aided) {
        const inlineFb = document.getElementById('inline_feedback');
        const status   = document.getElementById('fb_status');
        const hearBtn  = document.getElementById('hear_difference_btn');
        const nextBtn  = document.getElementById('next_popup_continue');

        // Critical-note comparison is offered only on a wrong answer in single-chord
        // mode, where both the correct and the chosen chord are plain symbols we can
        // voice. Opt-in: the user can compare or just move on — never forced.
        const ch = window.cvChallenge;
        const canCompare = !correct && !revealed && !!ch && ch.type !== 'progression' && !!ch.lastWrong;

        if (status) {
            if (revealed) {
                status.textContent = 'Revealed — listen and remember.';
                status.className = 'fb-status fb-status-no';
            } else if (aided) {
                // Answered with the notes on screen: shown, but not counted.
                status.textContent = (correct ? 'Giusto, con un aiuto: ' : 'Non è questa. Con un aiuto ')
                    + (ch && ch.unitId ? 'non conta per la tappa.' : 'non conta nei progressi.');
                status.className = 'fb-status ' + (correct ? 'fb-status-ok' : 'fb-status-no');
            } else {
                status.textContent = correct ? pickMsg(CORRECT_MSGS) : pickMsg(WRONG_MSGS);
                status.className = 'fb-status ' + (correct ? 'fb-status-ok' : 'fb-status-no');
            }
        }
        if (hearBtn) hearBtn.style.display = canCompare ? '' : 'none';
        // After a mistake, one line on a tool for hearing it better, the first
        // not yet explained: inside the feedback, so it hides nothing.
        const tip = document.getElementById('fb_tip');
        if (tip) {
            const text = !correct && !revealed && window.CVCoach ? window.CVCoach.hint() : '';
            tip.textContent = text || '';
            tip.hidden = !text;
        }
        const over = sessionOver();
        if (status && over && !revealed) status.textContent += ' Sessione finita: ' + sessionCorrect + ' su ' + getSessionSize() + '.';
        if (nextBtn) nextBtn.textContent = over ? 'Vedi il risultato' : 'Play Next';

        if (inlineFb) inlineFb.classList.add('visible');
    }
    function hideNextPopup() {
        const inlineFb = document.getElementById('inline_feedback');
        if (inlineFb) inlineFb.classList.remove('visible');
    }

    document.getElementById('next_popup_continue').addEventListener('click', () => {
        if (sessionOver()) { showSessionComplete(); return; }
        hideNextPopup();
        startNewChallenge();
        setTimeout(() => document.getElementById('play_btn').click(), 300);
    });
    document.getElementById('next_popup_replay').addEventListener('click', () => {
        // Do NOT hide inline controls — only replay the audio
        document.getElementById('play_btn').click();
    });
    document.getElementById('next_popup_stop').addEventListener('click', hideNextPopup);

    // ── Critical-note comparison (opt-in, single-chord wrong answers) ─────────
    // Plays — slowly, one at a time, in each voice's own timbre — exactly the
    // notes that tell the correct chord apart from the one the user picked. Hear
    // (and see, via staff highlight) the tones you missed, instead of re-hearing
    // the whole blob. Lightweight on purpose: one tap, no extra screens.
    function freqToPc(freq) { return ((Math.round(69 + 12 * Math.log2(freq / 440)) % 12) + 12) % 12; }

    function playCriticalNotes() {
        const ch = window.cvChallenge;
        if (!ch || ch.type !== 'chord') return;
        const correctV = ch.voicings[0];
        const wrongSym = ch.lastWrong;
        if (!correctV || !wrongSym) return;

        const isOpt   = isOptimizedVoicing();
        const wrongV  = window.musicEngine.generateVoicing(wrongSym, 'C3', isOpt) || [];
        const wrongPCs = new Set(wrongV.map(n => freqToPc(n.frequency)));

        // The distinguishing tones: present in the correct chord, absent in the wrong one.
        let critical = correctV.filter(n => !wrongPCs.has(freqToPc(n.frequency)));
        if (critical.length === 0) critical = correctV; // identical pc content (shouldn't happen)
        critical = critical.slice().sort((a, b) => a.frequency - b.frequency);

        window.cancelActivePlaybacks();
        const gap = 700; // unhurried, one note at a time
        critical.forEach((n, i) => {
            setTimeout(() => {
                window.audioEngine.playPitch(n.voiceIdx, n.frequency, 1.4, 0);
                if (window.gui?.highlight) window.gui.highlight(n.voiceIdx, n.frequency, 1100, 0);
            }, i * gap);
        });
    }

    // A voice answer carries its instrument: it follows the timbre in use.
    window.addEventListener('cv-channels-changed', () => {
        if (window.cvChallenge && window.cvChallenge.type === 'voice') relabelAnswers();
    });
    document.getElementById('hear_difference_btn')?.addEventListener('click', () => {
        const ch = window.cvChallenge;
        // "Which voice?": the difference is the voice that moved, alone,
        // through both chords.
        if (ch && ch.type === 'voice') window.toggleSolo(parseInt(ch.answer.split(':')[1], 10));
        else playCriticalNotes();
    });

    // ── Session complete ────────────────────────────────────
    // When the last answer is recorded: the session is saved, once. Its result
    // is shown only when asked for (showSessionComplete), and can be closed to
    // go back to the last question.
    function finishSession() {
        const sz  = getSessionSize();
        const pct = Math.round(sessionCorrect / sz * 100);
        if (window.dbClient && window.dbClient.isReady && currentSessionStart) {
             const sessionPayload = {
                 id: currentSessionId,
                 user_id: window.dbClient.getUserId(),
                 started_at: currentSessionStart.toISOString(),
                 completed_at: new Date().toISOString(),
                 level: (window.cvChallenge && window.cvChallenge.level) || 1,
                 mode: getPlayMode() === 'path' && window.cvChallenge ? 'Path ' + window.cvChallenge.unitId : document.getElementById("play_mode_menu").value,
                 timbre_preset: (window.audioEngine && window.audioEngine.currentPreset) || 'default',
                 tempo: (document.getElementById("tempo_menu") || {}).value || '1560',
                 voice_leading: document.getElementById("voice_leading_menu").value,
                 total_challenges: sz,
                 correct_count: sessionCorrect,
                 reveal_count: currentSessionRevealCount,
                 replay_count: currentSessionReplayCount,
                 score_pct: pct,
                 duration_seconds: Math.floor((Date.now() - currentSessionStart.getTime()) / 1000)
             };
             window.dbClient.saveSession(sessionPayload);
        }
    }

    function showSessionComplete() {
        const sz  = getSessionSize();
        const pct = Math.round(sessionCorrect / sz * 100);
        let badge, title;
        if (pct >= 90) { badge = '🥇'; title = 'Excellent!'; }
        else if (pct >= 70) { badge = '🥈'; title = 'Great work!'; }
        else if (pct >= 50) { badge = '🥉'; title = 'Good start!'; }
        else { badge = '💪'; title = 'Keep practicing!'; }
        let detail = sessionCorrect + '/' + sz + ' correct (' + pct + '%)';
        if (streak >= 3) detail += ' | Best streak: 🔥' + streak;
        document.getElementById('session_badge').textContent  = badge;
        document.getElementById('session_title').textContent  = title;
        document.getElementById('session_detail').textContent = detail;
        renderProgressMap(document.getElementById('session_map'));
        document.getElementById('session_overlay').classList.remove('hidden');
    }

    // Renders the accumulated familiarity map: every chord type / progression
    // you've touched, with a small bar that deepens from "learning" to
    // "mastered". Only shows what you've actually practiced, so the map visibly
    // grows over time — progress you can see, without gamified noise.
    function renderProgressMap(container) {
        if (!container) return;
        const fam = loadFam();
        const TIER_COLOR = ['#3A4A5C', '#C26A23', '#2980D9', '#84CC16']; // none/learning/familiar/mastered
        const TIER_LABEL = ['', 'Learning', 'Familiar', 'Mastered'];
        const SECTIONS = [
            { cat: 'chord', title: 'Chords' },
            { cat: 'prog',  title: 'Progressions' },
            { cat: 'voice', title: 'Voci' }
        ];
        // "v2/3b": the second voice from the top, of three over a bass.
        const voiceName = (key) => {
            const [rank, set] = key.split('/');
            return (rank === 'v1' ? 'Voce alta' : 'Voce ' + rank.slice(1)) + ' di ' + parseInt(set, 10)
                + (/b$/.test(set) ? ' + basso' : '');
        };

        let html = '';
        for (const sec of SECTIONS) {
            const items = fam[sec.cat] ? Object.keys(fam[sec.cat]) : [];
            if (items.length === 0) continue;
            // Order by familiarity, strongest first.
            items.sort((a, b) => famTier(fam[sec.cat][b]) - famTier(fam[sec.cat][a]));
            html += '<div class="map-section"><div class="map-section-title">' + sec.title + '</div>';
            for (const key of items) {
                const cell = fam[sec.cat][key];
                const tier = famTier(cell);
                const pct  = Math.round((cell.correct / cell.seen) * 100);
                const label = (sec.cat === 'chord') ? (key === 'M' ? 'major' : key) : sec.cat === 'voice' ? voiceName(key) : key.split('\n')[0];
                html += '<div class="map-row">'
                      +   '<span class="map-name">' + label + '</span>'
                      +   '<span class="map-bar"><span class="map-bar-fill" style="width:' + Math.max(8, pct) + '%; background:' + TIER_COLOR[tier] + ';"></span></span>'
                      +   '<span class="map-tier" style="color:' + TIER_COLOR[tier] + ';">' + (TIER_LABEL[tier] || '') + '</span>'
                      + '</div>';
            }
            html += '</div>';
        }
        container.innerHTML = html || '<div class="map-empty">Your progress map fills in as you play.</div>';
    }

    function resetSession() {
        sessionCorrect = 0;
        sessionTotal   = 0;
        streak         = 0;
        currentSessionId = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : 'sim-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
        currentSessionStart = null;
        currentSessionReplayCount = 0;
        currentSessionRevealCount = 0;
        updateProgress();
        updateStreak();
        document.getElementById('session_overlay').classList.add('hidden');
        hideNextPopup();
    }

    // Back to the last question, to hear it again; its feedback is still there.
    document.getElementById('session_back_btn')?.addEventListener('click', () => {
        document.getElementById('session_overlay').classList.add('hidden');
    });

    document.getElementById('session_restart_btn')?.addEventListener('click', async () => {
        const hasEnergy = await window.consumeDbEnergy();
        updateEnergyUI();
        
        if (!hasEnergy) {
            showPaywall();
            return;
        }

        resetSession();
        startNewChallenge();
    });

    document.getElementById('session_size_menu')?.addEventListener('change', resetSession);

    // ── Level + Style selects ───────────────────────────────
    const levelSelect = document.getElementById("level_select");
    const styleSelect = document.getElementById("style_menu");

    // Populate the Style selector once (Progression mode only).
    if (styleSelect && styleSelect.options.length === 0) {
        Object.keys(PROG_STYLES).forEach(st => {
            const opt = document.createElement("option");
            opt.value = st; opt.text = st;
            styleSelect.appendChild(opt);
        });
        // The saved style, read directly: getProgStyle() looks at the menu
        // first, and a menu that has just been filled already shows its first
        // entry, so the saved choice was never restored.
        const savedStyle = localStorage.getItem(PROG_STYLE_KEY);
        if (savedStyle && PROG_STYLES[savedStyle]) styleSelect.value = savedStyle;
    }

    // Level options depend on context: single-chord levels, or the lessons of
    // the chosen progression Style. Keeps the same menu the user already knows
    // (no extra control) while staying idiom-coherent.
    function repopulateLevels() {
        if (getPlayMode() === 'path') return; // the path lists its own steps
        const isProg = getPlayMode() === 'progression';
        const keys = isProg
            ? Object.keys(PROG_STYLES[getProgStyle()] || {})
            : Object.keys(LEVEL_POOLS_SINGLE);
        const prev = levelSelect.value;
        levelSelect.innerHTML = "";
        keys.forEach(lvl => {
            const opt = document.createElement("option");
            opt.value = lvl; opt.text = lvl;
            levelSelect.appendChild(opt);
        });
        // Preserve selection if still valid, then fall back to the last level
        // this user chose, so adding a new first entry never silently moves
        // a returning student off the level they were working on.
        const saved = localStorage.getItem(LEVEL_KEY);
        if (keys.includes(prev)) levelSelect.value = prev;
        else if (saved && keys.includes(saved)) levelSelect.value = saved;
    }

    // Style only applies to progressions — hide the whole labelled row in the
    // sheet, not just the control, or an orphan label is left behind.
    function syncStyleVisibility() {
        const mode = getPlayMode();
        const show = (id, on) => { const el = document.getElementById(id); if (el) el.hidden = !on; };
        show("row_style", mode === 'progression');
        show("row_level", mode !== 'path');
        show("row_path", mode === 'path');
        show("path_units", mode === 'path');
        if (mode === 'path') renderPathUnits();
    }

    // ── Exercise picker sheet ───────────────────────────────────────────────
    // One header button replaces four inline selects that no longer fit on a
    // phone; it shows what is currently selected so the choice stays visible
    // without opening the sheet.
    function updateExerciseSummary() {
        const el = document.getElementById("exercise_summary");
        if (!el) return;
        const mode = getPlayMode();
        const parts = [];
        if (mode === 'path') {
            const pathId = CVCurriculum.currentPathId();
            const unitId = CVCurriculum.currentUnitId(pathId);
            parts.push(CVCurriculum.unitNumber(pathId, unitId) + '. ' + CVCurriculum.unitById(unitId).name);
            if (CVCurriculum.getPath(pathId).guitar) parts.push('🎸');
        } else {
            if (levelSelect.value) parts.push(levelSelect.value.replace(/^\d+:\s*/, ""));
            if (mode === 'progression') parts.push(getProgStyle());
        }
        const keySel = document.getElementById("key_select");
        if (keySel && keySel.value && keySel.value !== "auto") {
            const opt = keySel.options[keySel.selectedIndex];
            if (opt) parts.push(opt.text);
        }
        el.textContent = parts.join(" · ") || "…";
        // The timbre belongs to the exercise too: every change of mode, path
        // or step comes through here.
        syncTimbre();
    }

    // The Timbre row and the timbre in use. On a path with the timbre ladder
    // the row shows the rungs of the current step, and the rung being
    // practised decides the timbre; anywhere else the preset buttons do.
    function syncTimbre() {
        if (!window.gui || !window.audioEngine) return;
        const plan = getPlayMode() === 'path' ? currentPlan() : null;
        const lad = plan && plan.rung !== null ? CVCurriculum.ladderOf(plan.unitId) : null;
        window.gui.renderTimbreLadder(lad ? {
            rungs: lad, current: plan.rung, passed: CVCurriculum.stats(plan.unitId).passed,
            onPick: (i) => {
                CVCurriculum.setRung(plan.unitId, i);
                syncTimbre();
                if (getPlayMode() === 'path') renderPathUnits();
                handleReactiveRegen();
            },
        } : null);
        const chosen = document.querySelector('.preset-btn.active:not(.rung-btn)');
        const wanted = lad ? lad[plan.rung].preset : (chosen && chosen.dataset.preset) || 'Clear Mix';
        if (window.audioEngine.currentPreset !== wanted) window.audioEngine.applyPreset(wanted);
    }

    function openExerciseSheet() {
        const m = document.getElementById("exercise_modal");
        if (!m) return;
        syncStyleVisibility();
        m.hidden = false;
    }
    function closeExerciseSheet() {
        const m = document.getElementById("exercise_modal");
        if (m) m.hidden = true;
        updateExerciseSummary();
    }

    document.getElementById("exercise_btn")?.addEventListener("click", openExerciseSheet);
    document.getElementById("exercise_close")?.addEventListener("click", closeExerciseSheet);
    document.getElementById("exercise_done")?.addEventListener("click", closeExerciseSheet);
    // Tapping the dimmed backdrop closes; taps inside the sheet must not.
    document.getElementById("exercise_modal")?.addEventListener("click", (e) => {
        if (e.target.id === "exercise_modal") closeExerciseSheet();
    });

    // ── Theme ───────────────────────────────────────────────────────────────
    const THEME_KEY = 'cv_theme';
    function applyTheme(name) {
        const theme = name === 'pastel' ? 'pastel' : 'night';
        document.documentElement.dataset.theme = theme;
        // Keep the browser/status-bar chrome in step with the page.
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', theme === 'pastel' ? '#FFF4FA' : '#2EC4B6');
        // The staff is a canvas: it can't inherit CSS, so it must be redrawn.
        if (window.gui && window.gui.drawPitches) {
            window.gui.drawPitches(window.lastChords || [], window.lastKeyContext || null);
        }
    }

    // ── Tonalità selector ───────────────────────────────────────────────────
    // One control covers both requests: pick a key explicitly, or leave it on
    // "Auto" and simply never be handed a key that is awkward on guitar.
    function isGuitarProgContext() {
        const plan = currentPlan();
        return plan.type === 'progression' && plan.guitar;
    }
    function isGuitarSingleContext() {
        const plan = currentPlan();
        return plan.type === 'chord' && plan.guitar;
    }

    function repopulateKeys() {
        const sel = document.getElementById("key_select");
        if (!sel) return;
        const it   = getNotation() === 'it';
        const prev = sel.value;
        let opts;

        if (isGuitarProgContext()) {
            opts = [{ v:"auto", t:"Auto 🎸" }]
                .concat(GUITAR_KEYS.map(k => ({ v:k.id, t: it ? k.it : k.en })));
        } else if (isGuitarSingleContext()) {
            opts = [{ v:"auto", t:"Auto 🎸" }]
                .concat(GUITAR_QUALITY_ROOTS.map(r => ({ v:r, t: it ? chordToItalian(r, false) : r })));
        } else {
            opts = [{ v:"auto", t:"Auto" }]
                .concat(ROOTS.map(r => ({ v:r, t: it ? chordToItalian(r, false) : r })));
        }

        sel.innerHTML = "";
        opts.forEach(o => {
            const el = document.createElement("option");
            el.value = o.v; el.text = o.t;
            sel.appendChild(el);
        });
        if (opts.some(o => o.v === prev)) sel.value = prev;
    }

    // What an answer button says. A voice answer ("voice:4") is named like
    // its Solo button, with its instrument; the others are chord symbols.
    function answerLabel(o) {
        const ch = window.cvChallenge;
        if (ch && ch.type === 'voice') return window.gui.voiceOptionLabels(ch)[o] || String(o);
        return localizeAnswerText(o);
    }

    // Mark an answer as right or wrong while KEEPING its chord names. Only
    // the first line used to survive, so the moment you answered, the very
    // chords you might want to pick up and play on your instrument vanished
    // from the button — exactly when they matter most.
    function markAnswer(text, mark) {
        const lines = answerLabel(text).split('\n');
        lines[0] = mark + ' ' + lines[0];
        return lines.join('\n');
    }

    // Re-label answer buttons in place when notation changes, so switching
    // language mid-session doesn't throw away the current question.
    function relabelAnswers() {
        document.querySelectorAll('.answers-frame .answer-btn').forEach(b => {
            if (b.dataset.answered || !b.dataset.answer) return;
            b.innerText = answerLabel(b.dataset.answer);
        });
    }

    // Restore the saved notation before the first paint, so the menus below
    // are populated in the language the user last chose.
    const notationMenu = document.getElementById('notation_menu');
    if (notationMenu) notationMenu.value = localStorage.getItem(NOTATION_KEY) || 'it';

    const themeMenu = document.getElementById('theme_menu');
    const savedTheme = localStorage.getItem(THEME_KEY) || 'night';
    if (themeMenu) themeMenu.value = savedTheme;
    applyTheme(savedTheme);
    themeMenu?.addEventListener('change', (e) => {
        localStorage.setItem(THEME_KEY, e.target.value);
        applyTheme(e.target.value);
    });

    // ── Percorso: the step-by-step path in the exercise sheet ───────────────
    const pathMenu = document.getElementById("path_menu");
    if (pathMenu && pathMenu.options.length === 0) {
        CVCurriculum.PATHS.forEach(pth => {
            const opt = document.createElement("option");
            opt.value = pth.id; opt.text = pth.name;
            pathMenu.appendChild(opt);
        });
    }
    // Each step with its state: passed, open (with how it is going) or locked.
    function renderPathUnits() {
        const box = document.getElementById("path_units");
        if (!box) return;
        const pathId = CVCurriculum.currentPathId();
        if (pathMenu) pathMenu.value = pathId;
        const current = CVCurriculum.currentUnitId(pathId);
        const crit = CVCurriculum.CRITERION;
        box.innerHTML = '';
        const pathNow = CVCurriculum.getPath(pathId);
        const lad = pathNow.ladder ? CVCurriculum.LADDER : null;
        const rc = CVCurriculum.RUNG_CRITERION;
        const what = pathNow.units[0].type === 'voice' ? 'ogni voce riconosciuta' : 'ogni accordo o giro giusto';
        const rule = 'con il ' + Math.round(crit.accuracy * 100) + '% sulle ultime ' + crit.window + ' risposte, e '
            + what + ' almeno al ' + Math.round(crit.itemAccuracy * 100) + '%';
        const note = document.createElement('p');
        note.className = 'path-note';
        note.textContent = lad
            ? 'Ogni tappa si sale in ' + lad.length + ' gradini di timbro: ' + lad.map(r => '«' + r.name + '» (' + r.desc + ')').join(', ')
                + '. Dai primi si passa con ' + rc.right + ' risposte giuste sulle ultime ' + rc.window + '; la tappa si supera sull’ultimo, '
                + rule + '. Il gradino si sceglie dalla riga Timbre, quando vuoi.'
            : 'Una tappa si supera ' + rule + '.';
        box.appendChild(note);
        pathNow.units.forEach((u, i) => {
            const st = CVCurriculum.status(pathId, u.id);
            const stats = CVCurriculum.stats(u.id);
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'path-unit ' + st + (u.id === current ? ' current' : '');
            b.disabled = st === 'locked';
            const pct = Math.round(stats.accuracy * 100);
            const state = st === 'done' ? '✓'
                : st === 'locked' ? '🔒'
                : stats.answered ? Math.min(stats.answered, stats.window) + '/' + stats.window + ' · ' + pct + '%' : 'nuova';
            // How far the rung being practised is from its own criterion.
            const target = stats.last ? crit.accuracy : rc.right / rc.window;
            const bar = st === 'open' ? Math.round(100 * Math.min(1, stats.answered / stats.window) * Math.min(1, stats.accuracy / target)) : (st === 'done' ? 100 : 0);
            b.innerHTML = '<span class="pu-num"></span><span class="pu-body"><b class="pu-name"></b><small class="pu-desc"></small>'
                + '<small class="pu-rungs"></small><span class="pu-bar"><i style="width:' + bar + '%"></i></span></span><span class="pu-state"></span>';
            // The rungs of the ladder, where the student is on this step.
            const rungs = b.querySelector('.pu-rungs');
            if (lad && st !== 'locked' && (st === 'open' || stats.passed.slice(1).some(Boolean))) {
                rungs.textContent = 'Timbri: ' + lad.map((r, k) =>
                    (stats.passed[k] ? '✓ ' : k === stats.rung ? '▸ ' : '') + r.name).join(' · ');
            } else rungs.remove();
            b.querySelector('.pu-num').textContent = i + 1;
            b.querySelector('.pu-name').textContent = u.name;
            b.querySelector('.pu-desc').textContent = u.desc || '';
            b.querySelector('.pu-state').textContent = state;
            if (st !== 'locked') b.addEventListener('click', () => {
                if (u.id === CVCurriculum.currentUnitId(pathId)) return;
                CVCurriculum.setCurrentUnit(pathId, u.id);
                renderPathUnits();
                repopulateKeys();
                updateExerciseSummary();
                handleReactiveRegen();
            });
            box.appendChild(b);
        });
    }
    pathMenu?.addEventListener("change", () => {
        CVCurriculum.setCurrentPath(pathMenu.value);
        renderPathUnits();
        repopulateKeys();
        updateExerciseSummary();
        handleReactiveRegen();
    });

    // The mode is remembered. Someone opening the app for the first time
    // starts on the path, and stays on it the next times: having answered on
    // the path counts as having chosen it (without this, the first answer
    // made a new student "someone who already used the app", and the second
    // visit opened in free mode). Anyone who used the app before the path
    // existed stays where they were (the free modes) and can switch to the
    // path from the sheet. A student of the guitar track gets the guitar
    // path when they do.
    (function restorePlayMode() {
        const menu = document.getElementById("play_mode_menu");
        if (!menu) return;
        let store = null;
        try { store = JSON.parse(localStorage.getItem('cv_path_v1') || 'null'); } catch (e) {}
        const saved = localStorage.getItem(PLAY_MODE_KEY);
        const onPath = !!(store && store.units && Object.keys(store.units).length);
        const returning = localStorage.getItem(LEVEL_KEY) || localStorage.getItem('cv_familiarity') || localStorage.getItem(PROG_STYLE_KEY);
        const wanted = saved || (returning && !onPath ? 'Single Chord' : 'Path');
        if ([...menu.options].some(o => o.value === wanted)) menu.value = wanted;
        if (!store || !store.path) {
            const guitarStudent = localStorage.getItem(LEVEL_KEY) === GUITAR_SINGLE_LEVEL || localStorage.getItem(PROG_STYLE_KEY) === GUITAR_PROG_STYLE;
            CVCurriculum.setCurrentPath(guitarStudent ? 'chitarra' : 'generale');
        }
    })();

    syncStyleVisibility();
    repopulateLevels();
    repopulateKeys();
    updateExerciseSummary();

    // The welcome: "Inizia" for someone new, "Continua" and where they left
    // off for anyone else.
    (function fillWelcome() {
        welcomeIsNew = isNewStudent();
        if (welcomeIsNew) return;
        const btn = document.getElementById('welcome_start');
        if (btn) btn.textContent = 'Continua';
        const resume = document.getElementById('welcome_resume');
        if (!resume) return;
        let where;
        if (getPlayMode() === 'path') {
            const pathId = CVCurriculum.currentPathId(), unitId = CVCurriculum.currentUnitId(pathId);
            where = 'percorso ' + CVCurriculum.getPath(pathId).name.replace(/^\P{L}+/u, '') + ' · '
                + CVCurriculum.unitNumber(pathId, unitId) + '. ' + CVCurriculum.unitById(unitId).name;
        } else where = (document.getElementById('exercise_summary') || {}).textContent || '';
        resume.textContent = 'Riprendi da: ' + where;
        resume.hidden = !where;
    })();

    // ── Reactive Auto-Regeneration ──────────────────────────
    function handleReactiveRegen() {
        // Only trigger mid-session regeneration if the app is visibly running
        if (document.getElementById("start_overlay")?.style.display === "none") {
            // Switch play button back to START first: the new question's
            // veil names the button it shows.
            const playBtn = document.getElementById('play_btn');
            if (playBtn && playBtn.textContent === '▶ PLAY') playBtn.textContent = '▶ START';
            resetSession();
            startNewChallenge();
            if (navigator.vibrate) navigator.vibrate(10);
        }
    }
    
    document.getElementById("play_mode_menu")?.addEventListener("change", (e) => {
        localStorage.setItem(PLAY_MODE_KEY, e.target.value);
        syncStyleVisibility();
        repopulateLevels();
        repopulateKeys();
        updateExerciseSummary();
        handleReactiveRegen();
    });
    document.getElementById("level_select")?.addEventListener("change", () => {
        localStorage.setItem(LEVEL_KEY, levelSelect.value);
        repopulateKeys();
        updateExerciseSummary();
        handleReactiveRegen();
    });
    document.getElementById("key_select")?.addEventListener("change", () => {
        updateExerciseSummary();
        handleReactiveRegen();
    });
    document.getElementById("notation_menu")?.addEventListener("change", (e) => {
        localStorage.setItem(NOTATION_KEY, e.target.value);
        repopulateKeys();
        updateExerciseSummary();
        window.gui.updateSoloButtons();
        relabelAnswers();
    });
    styleSelect?.addEventListener("change", () => {
        localStorage.setItem(PROG_STYLE_KEY, styleSelect.value);
        repopulateLevels();
        repopulateKeys();
        updateExerciseSummary();
        handleReactiveRegen();
    });
    
    // Smart Practice: the menu, the badge and the engine read one saved
    // setting. (The menu used to say ON while the engine checked a flag that
    // nothing ever wrote, so it never chose a single question.)
    const adaptiveMenu = document.getElementById("adaptive_mode_menu");
    function syncSmartPractice() {
        const on = !!window.adaptiveEngine && window.adaptiveEngine.isEnabled;
        if (adaptiveMenu) adaptiveMenu.value = on ? "on" : "off";
        const smartBadge = document.getElementById("smart_badge");
        if (smartBadge) smartBadge.style.display = on ? "inline-block" : "none";
    }
    syncSmartPractice();
    adaptiveMenu?.addEventListener("change", (e) => {
        if (window.adaptiveEngine) window.adaptiveEngine.isEnabled = e.target.value === "on";
        syncSmartPractice();
        handleReactiveRegen();
    });


    // ── REVEAL button ───────────────────────────────────────
    document.getElementById('reveal_btn')?.addEventListener('click', () => {
        const ch = window.cvChallenge;
        if (!ch) return;
        currentRevealUsed = true;
        currentSessionRevealCount++;
        showNotes(ch);
        // Highlight correct answer button and lock all (no scoring)
        const answersFrame = document.querySelector('.answers-frame');
        if (answersFrame) {
            answersFrame.querySelectorAll('.answer-btn').forEach(btn => {
                btn.dataset.answered = '1';
                if (btn.dataset.answer === ch.answer) {
                    btn.classList.add('correct');
                    btn.textContent = markAnswer(btn.dataset.answer, '✓');
                }
            });
        }
        // Show inline feedback controls (Replay / Play Next)
        showNextPopup(false, true);
    });

    // ── Recording an answer ─────────────────────────────────
    // One answer, recorded everywhere from the same data (the challenge): the
    // local progress map, Smart Practice, the path step and, online, the
    // database. Returns what the path step made of it.
    //
    // An answer given after asking to see the notes (ch.aided) is the
    // exception: it is saved online, marked as revealed, and nowhere else.
    // It says the student can read the chord, not that they can hear it.
    function recordAnswer(ch, answer, correct, reactionTime) {
        const counts = CVExercises.counts(ch);
        if (counts) {
            recordFam(ch.fam.cat, ch.fam.key, correct);
            if (window.adaptiveEngine) window.adaptiveEngine.recordResult(ch.meta, answer, correct);
        }
        let path = null;
        if (counts && ch.unitId) {
            path = CVCurriculum.record(ch.pathId, ch.unitId, ch.itemKey, correct, ch.rung);
        }
        // Voice questions stay on the device for now: the online table was
        // made for chords and progressions, and a row it refused would sit
        // in the offline queue and be retried at every start.
        if (window.dbClient && window.dbClient.isReady && ch.type !== 'voice') {
            window.dbClient.saveChallenge({
                user_id: window.dbClient.getUserId(),
                // session_id omesso: viene inserito nel DB solo alla fine della sessione,
                // quindi il FK su cv.sessions.id fallirebbe silenziosamente se passato qui.
                challenge_index: sessionTotal,
                chord_type: ch.label,
                chord_root: ch.meta.root,
                chord_quality: ch.type === 'chord' ? CVContent.qualityKey(ch.meta.quality) : 'progression',
                key_context: ch.keyContext ? ch.keyContext.root : null,
                roman_numeral: ch.label,
                progression_sequence: ch.type === 'progression' ? ch.symbols : [],
                answer_given: answer,
                is_correct: correct,
                used_reveal: currentRevealUsed || !counts,
                used_solo: currentSoloUsed,
                replay_count: currentChallengeReplays,
                reaction_time_ms: reactionTime
            });
        }
        currentRevealUsed = false;
        currentSoloUsed = false;
        currentChallengeReplays = 0;
        return { path };
    }

    // ── Listening first ─────────────────────────────────────
    // The staff and the chord-tone names of the Solo buttons stay hidden
    // until the question is answered: with them on screen the answer could
    // be read instead of heard.
    function showNotes(ch) {
        if (!ch || ch.notesVisible) return;
        ch.notesVisible = true;
        window.gui.drawPitches(ch.voicings, ch.keyContext);
        window.gui.updateSoloButtons();
        window.gui.updateVeil();
    }
    // "Mostra le note": a help the student may always ask for. The answer
    // that follows is shown as right or wrong but does not count.
    document.getElementById('show_notes_btn')?.addEventListener('click', () => {
        const ch = window.cvChallenge;
        if (!ch || ch.notesVisible) return;
        ch.aided = true;
        showNotes(ch);
    });
    // Where the question is which voice moved, hearing a voice alone (Solo)
    // or the notes one by one (Arpeggio) answers it: both stay available,
    // as helps, and the student is told once per question.
    function usedListeningAid() {
        const ch = window.cvChallenge;
        if (!ch || !ch.soloIsAid || ch.notesVisible || ch.aided) return;
        ch.aided = true;
        showToast('Solo e Arpeggio qui sono un aiuto: questa risposta non conta ' + (ch.unitId ? 'per la tappa.' : 'nei progressi.'));
    }

    // ── Answer buttons ──────────────────────────────────────
    function createAnswers(ch) {
        const answersFrame = document.querySelector(".answers-frame");
        answersFrame.innerHTML = "";

        const opts = ch.ordered ? ch.options.slice(0, 4) : ch.options.slice(0, 4).sort(() => Math.random() - 0.5);

        opts.forEach(o => {
            let b = document.createElement("button");
            b.className = "btn answer-btn";
            // dataset.answer stays on the internal English symbol (it is what
            // scoring and the DB payload compare against); only the label is
            // localized.
            b.innerText = answerLabel(o);
            b.dataset.answer = o;

            b.onclick = () => {
              try {
                if (b.dataset.answered) return;
                answersFrame.querySelectorAll('.answer-btn').forEach(btn => btn.dataset.answered = '1');

                const reactionTime = currentChallengeStart ? Date.now() - currentChallengeStart : null;
                currentChallengeStart = null;

                sessionTotal++;
                const correct = CVExercises[ch.type].evaluate(ch, o);
                const aided = !CVExercises.counts(ch);
                const outcome = recordAnswer(ch, o, correct, reactionTime);
                showNotes(ch);

                // Remember the chosen wrong chord so the optional critical-note
                // comparison can voice the difference (single-chord mode only).
                ch.lastWrong = (correct || ch.type === 'progression') ? null : o;

                if (correct) {
                    sessionCorrect++;
                    streak++;
                    b.classList.add('correct');
                    b.innerText = markAnswer(o, '✓');
                } else {
                    streak = 0;
                    b.classList.add('wrong');
                    b.innerText = markAnswer(o, '✗');
                    answersFrame.querySelectorAll('.answer-btn').forEach(btn => {
                        if (btn.dataset.answer === ch.answer) {
                            btn.classList.add('correct');
                            btn.innerText = markAnswer(btn.dataset.answer, '✓');
                        }
                    });
                }

                playEarcon(correct);
                updateProgress();
                updateStreak();
                if (navigator.vibrate) navigator.vibrate(correct ? 10 : [30, 20, 30]);
                if (outcome.path && outcome.path.completedNow) announceStepPassed(ch, outcome.path.next);
                else if (outcome.path && outcome.path.rungPassed !== null) announceRungPassed(ch, outcome.path);

                if (sessionOver()) finishSession();
                setTimeout(() => showNextPopup(correct, false, aided), 1000);
              } catch (e) {
                alert("CRASH IN ANSWER_BTN: " + e.message + "\n\n" + e.stack);
              }
            };
            answersFrame.appendChild(b);
        });

        // Auto-scale font for long answer texts (Progression mode)
        const maxLen = Math.max(...opts.map(o => {
            const lines = answerLabel(o).split('\n');
            return Math.max(lines[0].length, lines[1] ? lines[1].length : 0);
        }));

        if (maxLen > 33) {
            answersFrame.querySelectorAll('.answer-btn').forEach(b => {
                b.style.fontSize = '10px';
                b.style.padding = '8px 4px';
                b.style.whiteSpace = 'pre-wrap';
                b.style.wordBreak = 'break-word';
            });
        } else if (maxLen > 24) {
            answersFrame.querySelectorAll('.answer-btn').forEach(b => {
                b.style.fontSize = '12px';
                b.style.whiteSpace = 'pre-wrap';
                b.style.wordBreak = 'break-word';
            });
        }

        if (!ch.played) {
            answersFrame.style.opacity = '0.5';
            answersFrame.style.pointerEvents = 'none';
        }
    }

    // A path step was just passed: say so, and show which one opened.
    function announceStepPassed(ch, next) {
        const done = CVCurriculum.unitById(ch.unitId);
        showToast('🎉 Tappa superata: «' + done.name + '»'
            + (next ? '. Si apre «' + next.name + '».' : '. Hai completato il percorso!'));
        repopulateKeys();
        updateExerciseSummary();
        renderPathUnits();
    }

    // A rung of the timbre ladder was just left behind: say what changes in
    // the sound from the next question on.
    function announceRungPassed(ch, out) {
        const lad = CVCurriculum.ladderOf(ch.unitId);
        const now = lad[out.rung];
        showToast(out.rung > out.rungPassed
            ? '🎉 Gradino «' + lad[out.rungPassed].name + '» superato. Ora «' + now.name + '»: ' + now.desc + '.'
                + (out.rung === lad.length - 1 ? ' La tappa si supera qui.' : '')
            : '🎉 Gradino «' + lad[out.rungPassed].name + '» superato.');
        syncTimbre();
        renderPathUnits();
    }

    function showToast(text) {
        let t = document.getElementById('cv_toast');
        if (!t) {
            t = document.createElement('div');
            t.id = 'cv_toast';
            t.className = 'cv-toast';
            t.setAttribute('role', 'status');
            document.body.appendChild(t);
        }
        t.textContent = text;
        t.classList.add('visible');
        clearTimeout(showToast._timer);
        showToast._timer = setTimeout(() => t.classList.remove('visible'), 5000);
    }

    // Resolve the key/root for a challenge. Returns { root, minor }, where
    // minor is null when the mode is not constrained (the pool decides).
    function pickKey(plan) {
        const sel = document.getElementById("key_select");
        const val = sel && sel.value ? sel.value : "auto";

        if (val !== "auto") {
            const gk = GUITAR_KEYS.find(k => k.id === val);
            if (gk) return { root: gk.root, minor: gk.minor };
            if (ROOTS.includes(val)) return { root: val, minor: null };
        }
        // Auto on the guitar progression track: draw a whole key (root + mode)
        // so major and minor templates stay coherent with the announced key.
        if (plan.type === 'progression' && plan.guitar) {
            const gk = GUITAR_KEYS[Math.floor(Math.random() * GUITAR_KEYS.length)];
            return { root: gk.root, minor: gk.minor };
        }
        const pool = plan.type === 'chord' && plan.guitar ? GUITAR_QUALITY_ROOTS : ROOTS;
        return { root: pool[Math.floor(Math.random() * pool.length)], minor: null };
    }

    // ── Start new challenge ─────────────────────────────────
    // Builds the next question from the current plan (a path step, or the
    // free selection) through its exercise type, and puts it on screen.
    // Everything about the question lives in window.cvChallenge.
    async function startNewChallenge() {
        if (sessionTotal === 0 && sessionCorrect === 0) {
            // Check energy ONLY at the very beginning of a completely new session
            let energyStr = await window.getDbEnergy();
            if (energyStr !== '∞' && parseInt(energyStr) <= 0) {
                showPaywall();
                return false; // Stop here, don't start the challenge
            }
        }

        hideNextPopup(); // Ensure feedback controls hidden on new challenge
        closeSettings();
        if (window.audioEngine.ctx.state === 'suspended') window.audioEngine.ctx.resume();
        window.gui.drawPitches([]);
        window.gui.resetSoloButtons();

        const plan = currentPlan();
        // The key: an explicit pick from the Tonalità menu, or a random draw
        // restricted to what the plan allows (guitar-playable on that track).
        const pickedKey = pickKey(plan);
        let root = pickedKey.root;
        // Smart Practice may want to drill a root the student is weak on, but
        // the key contract wins: an explicit Tonalità pick must be honoured,
        // and on the guitar track every key has to stay playable on the
        // instrument. Quality/progression overrides still apply in both cases.
        const keyIsPinned = (document.getElementById("key_select")?.value || "auto") !== "auto" || plan.guitar;
        // The engine is told exactly what this plan may ask, so it can only
        // force something that belongs here.
        let overrides = null;
        if (window.adaptiveEngine && window.adaptiveEngine.isEnabled) {
            overrides = window.adaptiveEngine.selectNextChallengeOverrides(plan.type === 'progression'
                ? { mode: 'progression', progressions: plan.config.pool.map(CVContent.templateLabel), roots: ROOTS, rootPinned: keyIsPinned }
                : plan.type === 'voice'
                ? { mode: 'voice', voices: CVExercises.voice.ranks(plan.config).map(r => CVExercises.voice.setKey(plan.config) + ':' + r) }
                : { mode: 'single', qualities: plan.config.qualities, roots: ROOTS, rootPinned: keyIsPinned });
        }
        if (overrides && overrides.forceRoot && !keyIsPinned) root = overrides.forceRoot;

        const ex = CVExercises[plan.type];
        const ch = plan.type === 'progression'
            ? ex.generate({ ...plan.config, minor: pickedKey.minor },
                          { root, forced: overrides ? overrides.forceProgression || null : null })
            : plan.type === 'voice'
            ? ex.generate(plan.config, { root, forced: overrides ? overrides.forceVoice || null : null })
            : ex.generate(plan.config,
                          { root, forced: overrides && typeof overrides.forceQuality === 'string' ? overrides.forceQuality : null });
        ch.pathId = plan.pathId || null;
        ch.unitId = plan.unitId || null;
        ch.level  = plan.level;
        ch.rung   = plan.rung == null ? null : plan.rung;
        syncTimbre();
        // Voiced now, so the Solo buttons appear before the first PLAY.
        ch.voicings = CVExercises.voicings(ch, isOptimizedVoicing());
        window.cvChallenge = ch;

        window.gui.drawPitches([], ch.keyContext);
        createAnswers(ch);
        window.gui.updateSoloButtons();
        window.gui.updateVeil();

        // Forcing a redraw at the very end to prevent the ResizeObserver or Fullscreen API
        // from clearing the key signature on the very first iteration.
        requestAnimationFrame(() => {
            if (ch.keyContext) window.gui.drawPitches([], ch.keyContext);
        });
        return true;
    }

    document.getElementById("next_btn")?.addEventListener("click", startNewChallenge);

    document.getElementById("play_btn").addEventListener("click", async () => {
      try {
        if (!currentChallengeStart) currentChallengeStart = Date.now();
        if (!currentSessionStart) currentSessionStart = new Date();
        currentChallengeReplays++;
        currentSessionReplayCount++;

        // iOS: fire-and-forget resume dentro il trusted gesture window del PLAY button
        if (window.Tone && Tone.getContext().state !== 'running') Tone.getContext().resume();
        else if (window.audioEngine?.fallbackCtx?.state === 'suspended') window.audioEngine.fallbackCtx.resume();
        window.cancelActivePlaybacks();

        // Guard: if somehow no challenge loaded yet, start one
        if (!window.cvChallenge) {
            let started = await startNewChallenge();
            if (started === false) return; // Stop if paywall or error
        }
        const ch = window.cvChallenge;
        // Switch button label from START → PLAY after first use
        const playBtn = document.getElementById('play_btn');
        if (playBtn && playBtn.textContent === '▶ START') playBtn.textContent = '▶ PLAY';

        ch.played = true;
        const answersFrame = document.querySelector('.answers-frame');
        if (answersFrame) {
            answersFrame.style.opacity = '1';
            answersFrame.style.pointerEvents = 'auto';
        }

        const isOptimized = isOptimizedVoicing();
        const tempoMs     = parseInt((document.getElementById("tempo_menu") || {}).value) || 1560;
        const cutDuration = (tempoMs / 1000) * 0.82;
        const currentSession = window._playbackSessionId;

        // Voiced again on every play: the Voice Leading menu may have changed.
        ch.voicings = CVExercises.voicings(ch, isOptimized);
        window.gui.drawPitches(ch.voicings, ch.keyContext);
        window.gui.updateSoloButtons();
        window.gui.updateVeil();
        ch.voicings.forEach((v, i) => {
            // The first chord starts right away, inside the tap.
            const go = () => {
                if (window._playbackSessionId !== currentSession) return;
                window.audioEngine.playChord(v, cutDuration, i);
            };
            if (i === 0) go(); else setTimeout(go, i * tempoMs);
        });
        window.gui.setInsight(ch.symbols.length > 1
            ? "Progression (" + tempoMs + "ms). Drop-2: " + (isOptimized ? "ON" : "OFF")
            : `Base: C3 | Voicing: ${isOptimized ? "Opt. (Drop-2)" : "Root"}`);
      } catch (err) {
        alert("CRASH IN PLAY_BTN: " + err.message + "\n\n" + err.stack);
      }
    });

    // ── ARPEGGIATOR ─────────────────────────────────────────
    document.getElementById("arpeggio_btn").addEventListener("click", () => {
        if (window.audioEngine.ctx.state === 'suspended') window.audioEngine.ctx.resume();
        if (!curVoicings()) return;
        usedListeningAid();
        
        window.cancelActivePlaybacks();
        const currentSession = window._playbackSessionId;
        
        const tempoMs = parseInt((document.getElementById("tempo_menu") || {}).value) || 1560;
        let cIdx = 0, pIdx = 0;
        function arpNext() {
            if (window._playbackSessionId !== currentSession) return;
            if (cIdx >= curVoicings().length) return;
            let chord = curVoicings()[cIdx];
            if (pIdx >= chord.length) {
                pIdx = 0; cIdx++;
                if (cIdx < curVoicings().length) setTimeout(arpNext, tempoMs);
                return;
            }
            let note = chord[pIdx];
            window.audioEngine.playPitch(note.voiceIdx, note.frequency, 0.6, cIdx);
            pIdx++;
            setTimeout(arpNext, tempoMs * 0.30);
        }
        arpNext();
    });

    // ── GRADUATED BLEND MODE ────────────────────────────────
    let blendCancelled = true;
    let currentBlendTimeout = null;

    window.cancelGraduatedBlend = function() {
        if (blendCancelled) return;
        blendCancelled = true;
        if (currentBlendTimeout) clearTimeout(currentBlendTimeout);
        resetBlendMode();
    };

    window.toggleSolo = function(voiceIndex) {
        if (window.audioEngine.ctx?.state === 'suspended') window.audioEngine.ctx.resume();
        if (!curVoicings()) return;
        usedListeningAid();
        
        window.cancelActivePlaybacks();
        window.cancelGraduatedBlend();
        
        let count = parseInt(localStorage.getItem('soloUsesCount') || '0');
        if (count < 2) {
            count++;
            localStorage.setItem('soloUsesCount', count.toString());
            if (count === 2) {
                window.coachInstance?.showCoachMark(
                    "Tip: press and hold any Solo button to hear the voice gradually blend into the full mix.", 
                    6000
                );
            }
        }
        
        const b = document.querySelectorAll('#solo_buttons_frame .solo-btn')[voiceIndex] || null;
        let cIdx = 0;
        const currentSession = window._playbackSessionId;
        function solNext() {
            if (window._playbackSessionId !== currentSession) return;
            if (cIdx >= curVoicings().length) return;
            let chord = curVoicings()[cIdx];
            if (chord) {
                let n = chord.find(c => c.voiceIdx === voiceIndex);
                if (n) {
                    window.audioEngine.playPitch(n.voiceIdx, n.frequency, 1.2, cIdx);
                    if (b) {
                        b.classList.add('flash-active');
                        setTimeout(() => b.classList.remove('flash-active'), 250);
                    }
                } else {
                    if (b) {
                        b.classList.add('flash-missing');
                        setTimeout(() => b.classList.remove('flash-missing'), 250);
                    }
                }
            }
            cIdx++;
            let isoTempo = parseInt((document.getElementById('tempo_menu') || {}).value) || 1560;
            if (cIdx < curVoicings().length) setTimeout(solNext, isoTempo);
        }
        solNext();
    };

    window.startGraduatedBlend = async function(targetVoiceIndex, totalSteps = 5) {
        if (!curVoicings()) return;
        if (window.audioEngine.ctx?.state === 'suspended') window.audioEngine.ctx.resume();
        
        // Let UI know we used solo in this challenge
        currentSoloUsed = true;
        usedListeningAid();
        
        window.cancelActivePlaybacks();
        window.cancelGraduatedBlend();
        blendCancelled = false;
        
        const voicings = curVoicings();
        let isoTempo = parseInt((document.getElementById('tempo_menu') || {}).value) || 1560;
        const dur = (isoTempo / 1000) * 0.82;
        
        const soloBtn = document.querySelectorAll('#solo_buttons_frame .solo-btn')[targetVoiceIndex] || null;
        const baseHtml = soloBtn ? soloBtn.innerHTML.replace(/<span.*span>/g, '').trim() : '';
        
        const currentSession = window._playbackSessionId;
        
        const stepLoop = async (step) => {
            if (blendCancelled || window._playbackSessionId !== currentSession) return;
            
            if (step >= totalSteps) {
                resetBlendMode();
                if (!localStorage.getItem('coachMarksShown.graduatedBlend')) {
                    localStorage.setItem('coachMarksShown.graduatedBlend', 'true');
                    window.coachInstance?.showCoachMark(
                        "You just heard the voice emerge from silence to full mix. Try singing it next time — your brain locks onto a voice you can produce.", 
                        6000
                    );
                }
                return;
            }

            if (soloBtn) {
                soloBtn.classList.add('blend-active');
                soloBtn.innerHTML = `${baseHtml} <span style="font-size: 10px; opacity: 0.7;">[${step + 1}/${totalSteps}]</span>`;
            }
            
            const linearProgress = step / (totalSteps - 1);
            const contextVolume = Math.pow(linearProgress, 2.5); // Steep power curve for subtle build
            
            const volumeMap = {};
            for (let i = 0; i < 7; i++) {
                volumeMap[i] = (i === targetVoiceIndex) ? 1.0 : contextVolume;
            }

            const tickDur = isoTempo / 2;
            
            window.audioEngine.playClick(0.015);
            drawCountdownNumber("2");
            
            await new Promise(r => {
                currentBlendTimeout = setTimeout(r, tickDur);
            });
            if (blendCancelled || window._playbackSessionId !== currentSession) { clearCountdown(); return; }

            window.audioEngine.playClick(0.015);
            drawCountdownNumber("1");
            setTimeout(clearCountdown, 150);

            // Wait for the '1' beat to complete ('levare' before music starts)
            await new Promise(r => {
                currentBlendTimeout = setTimeout(r, tickDur);
            });
            if (blendCancelled || window._playbackSessionId !== currentSession) { clearCountdown(); return; }
            
            voicings.forEach((v, i) => {
                const triggerDelay = i * isoTempo;
                if (!blendCancelled) {
                    setTimeout(() => {
                        if (!blendCancelled && window._playbackSessionId === currentSession) {
                            window.audioEngine.playChordWithVolumes(v, volumeMap, dur, i);
                        }
                    }, triggerDelay);
                }
            });

            const pauseTime = isoTempo;
            await new Promise(r => {
                currentBlendTimeout = setTimeout(r, (voicings.length * isoTempo) + pauseTime);
            });
            
            stepLoop(step + 1);
        };
        
        stepLoop(0);
    };

    function resetBlendMode() {
        document.querySelectorAll('#solo_buttons_frame .solo-btn').forEach(btn => {
            btn.classList.remove('blend-active');
            btn.innerHTML = btn.innerHTML.replace(/<span.*span>/g, '').trim();
        });
        clearCountdown();
    }

    function drawCountdownNumber(numStr) {
        let overlay = document.getElementById("countdown_overlay");
        if (!overlay) {
            overlay = document.createElement("div");
            overlay.id = "countdown_overlay";
            overlay.style.position = "absolute";
            overlay.style.top = "50%";
            overlay.style.left = "50%";
            overlay.style.transform = "translate(-50%, -50%)";
            overlay.style.fontSize = "72px";
            overlay.style.color = "white";
            overlay.style.fontWeight = "bold";
            overlay.style.pointerEvents = "none";
            overlay.style.zIndex = "100";
            overlay.style.transition = "opacity 0.15s ease";
            
            const staffFrame = document.querySelector(".staff-frame");
            if (staffFrame) {
                if (window.getComputedStyle(staffFrame).position === "static") {
                    staffFrame.style.position = "relative";
                }
                staffFrame.appendChild(overlay);
            }
        }
        overlay.innerText = numStr;
        overlay.style.opacity = "0.4";
    }

    function clearCountdown() {
        const overlay = document.getElementById("countdown_overlay");
        if (overlay) {
            overlay.style.opacity = "0";
        }
    }
    
    // Tap anywhere to cancel blend mode
    const cancelIfOutside = (e) => {
        if (!blendCancelled && window.cancelGraduatedBlend) {
            if (!e.target.closest('.solo-btn')) {
                window.cancelGraduatedBlend();
            }
        }
    };
    
    document.addEventListener('touchstart', cancelIfOutside, {passive: true});
    document.addEventListener('mousedown', cancelIfOutside);

});
