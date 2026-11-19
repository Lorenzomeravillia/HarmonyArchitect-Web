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

    // ── PWA Start Overlay ──────────────────────────────────
    let startOverlay = document.getElementById("start_overlay");
    if (startOverlay) {
        startOverlay.addEventListener("click", async (e) => {
            if (e.target.tagName.toLowerCase() === 'a') {
                return; // Let the link work!
            }
            startOverlay.style.display = "none";

            // ── iOS Audio Session ────────────────────────────────
            // The silence-<audio> activator (the AVAudioSession kick) is now
            // owned entirely by the audio engine: unlockAndLoad() starts it
            // synchronously inside this tap and waits for it to actually be
            // playing BEFORE creating the AudioContext (a context minted
            // under the pre-kick soloAmbient session is born unresumable).
            // Do NOT play the activator here: play() flips el.paused to
            // false synchronously, which would make the engine think the
            // session is already switched and skip its wait.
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

            // Must stay synchronous in the tap: the engine's session kick
            // needs the live gesture to bless the activator's first play().
            window.audioEngine.unlockAndLoad();
            // Pre-load first challenge so PLAY is ready immediately
            startNewChallenge();
            if (!isIOS) {
                if (document.documentElement.requestFullscreen) {
                    document.documentElement.requestFullscreen();
                } else if (document.documentElement.webkitRequestFullscreen) {
                    document.documentElement.webkitRequestFullscreen();
                }
            }
            if (window._coachAutoStart) {
                window._coachAutoStart();
            }

            // Frictionless start + audio watchdog. We wait for the engine to be
            // actually READY (context running + samples loaded) before auto-playing
            // the first chord, instead of firing on a blind timer that could hit
            // before audio is up. If audio never comes up (the classic iOS unlock
            // failure), we surface the real status on screen so it's diagnosable.
            let _audioWaited = 0;
            const _audioWatch = setInterval(() => {
                _audioWaited += 250;
                const eng = window.audioEngine;
                if (eng && eng.ready) {
                    clearInterval(_audioWatch);
                    const pb = document.getElementById('play_btn');
                    if (pb && !window.hasPlayedCurrentChallenge) pb.click();
                } else if (_audioWaited >= 4000) {
                    clearInterval(_audioWatch);
                    showAudioTrouble(eng ? eng.getAudioStatus() : 'audio engine missing');
                }
            }, 250);
        });
    }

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
        else openSettings();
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

    function showNextPopup(correct, revealed) {
        const inlineFb = document.getElementById('inline_feedback');
        const status   = document.getElementById('fb_status');
        const hearBtn  = document.getElementById('hear_difference_btn');

        // Critical-note comparison is offered only on a wrong answer in single-chord
        // mode, where both the correct and the chosen chord are plain symbols we can
        // voice. Opt-in: the user can compare or just move on — never forced.
        const canCompare = !correct && !revealed && !window.currentProgression && !!window._lastWrongSymbol;

        if (status) {
            if (revealed) {
                status.textContent = 'Revealed — listen and remember.';
                status.className = 'fb-status fb-status-no';
            } else {
                status.textContent = correct ? pickMsg(CORRECT_MSGS) : pickMsg(WRONG_MSGS);
                status.className = 'fb-status ' + (correct ? 'fb-status-ok' : 'fb-status-no');
            }
        }
        if (hearBtn) hearBtn.style.display = canCompare ? '' : 'none';

        if (inlineFb) inlineFb.classList.add('visible');
    }
    function hideNextPopup() {
        const inlineFb = document.getElementById('inline_feedback');
        if (inlineFb) inlineFb.classList.remove('visible');
    }

    document.getElementById('next_popup_continue').addEventListener('click', () => {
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
        if (!window.currentVoicings || window.currentProgression) return;
        const correctV = window.currentVoicings[0];
        const wrongSym = window._lastWrongSymbol;
        if (!correctV || !wrongSym) return;

        const isOpt   = document.getElementById('voice_leading_menu').value.includes('Optimized');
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

    document.getElementById('hear_difference_btn')?.addEventListener('click', playCriticalNotes);

    // ── Session complete ────────────────────────────────────
    function showSessionComplete() {
        const sz  = getSessionSize();
        const pct = Math.round(sessionCorrect / sz * 100);

        if (window.dbClient && window.dbClient.isReady && currentSessionStart) {
             const sessionPayload = {
                 id: currentSessionId,
                 user_id: window.dbClient.getUserId(),
                 started_at: currentSessionStart.toISOString(),
                 completed_at: new Date().toISOString(),
                 level: parseInt(document.getElementById("level_select").value.charAt(0)) || 1,
                 mode: document.getElementById("play_mode_menu").value,
                 timbre_preset: document.querySelector('.preset-btn.active')?.textContent || 'default',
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
            { cat: 'prog',  title: 'Progressions' }
        ];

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
                const label = (sec.cat === 'chord') ? (key === 'M' ? 'major' : key) : key.split('\n')[0];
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
        styleSelect.value = getProgStyle();
    }

    // Level options depend on context: single-chord levels, or the lessons of
    // the chosen progression Style. Keeps the same menu the user already knows
    // (no extra control) while staying idiom-coherent.
    function repopulateLevels() {
        const isProg = document.getElementById("play_mode_menu").value.includes("Progression");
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
        const isProg = document.getElementById("play_mode_menu").value.includes("Progression");
        const row = document.getElementById("row_style");
        if (row) row.hidden = !isProg;
    }

    // ── Exercise picker sheet ───────────────────────────────────────────────
    // One header button replaces four inline selects that no longer fit on a
    // phone; it shows what is currently selected so the choice stays visible
    // without opening the sheet.
    function updateExerciseSummary() {
        const el = document.getElementById("exercise_summary");
        if (!el) return;
        const isProg = document.getElementById("play_mode_menu").value.includes("Progression");
        const parts = [];
        if (levelSelect.value) parts.push(levelSelect.value.replace(/^\d+:\s*/, ""));
        if (isProg) parts.push(getProgStyle());
        const keySel = document.getElementById("key_select");
        if (keySel && keySel.value && keySel.value !== "auto") {
            const opt = keySel.options[keySel.selectedIndex];
            if (opt) parts.push(opt.text);
        }
        el.textContent = parts.join(" · ") || "…";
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
        const isProg = document.getElementById("play_mode_menu").value.includes("Progression");
        return isProg && getProgStyle() === GUITAR_PROG_STYLE;
    }
    function isGuitarSingleContext() {
        const isProg = document.getElementById("play_mode_menu").value.includes("Progression");
        return !isProg && levelSelect.value === GUITAR_SINGLE_LEVEL;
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

    // Mark an answer as right or wrong while KEEPING its chord names. Only
    // the first line used to survive, so the moment you answered, the very
    // chords you might want to pick up and play on your instrument vanished
    // from the button — exactly when they matter most.
    function markAnswer(text, mark) {
        const lines = localizeAnswerText(text).split('\n');
        lines[0] = mark + ' ' + lines[0];
        return lines.join('\n');
    }

    // Re-label answer buttons in place when notation changes, so switching
    // language mid-session doesn't throw away the current question.
    function relabelAnswers() {
        document.querySelectorAll('.answers-frame .answer-btn').forEach(b => {
            if (b.dataset.answered || !b.dataset.answer) return;
            b.innerText = localizeAnswerText(b.dataset.answer);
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

    syncStyleVisibility();
    repopulateLevels();
    repopulateKeys();
    updateExerciseSummary();

    // ── Reactive Auto-Regeneration ──────────────────────────
    function handleReactiveRegen() {
        // Only trigger mid-session regeneration if the app is visibly running
        if (document.getElementById("start_overlay")?.style.display === "none") {
            resetSession();
            startNewChallenge();
            if (navigator.vibrate) navigator.vibrate(10);
            
            // Switch play button back back to START visually if it was green
            const playBtn = document.getElementById('play_btn');
            if (playBtn && playBtn.textContent === '▶ PLAY') playBtn.textContent = '▶ START';
        }
    }
    
    document.getElementById("play_mode_menu")?.addEventListener("change", () => {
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
        if (!window.correctAnswerText) return;
        currentRevealUsed = true;
        currentSessionRevealCount++;
        // Highlight correct answer button and lock all (no scoring)
        const answersFrame = document.querySelector('.answers-frame');
        if (answersFrame) {
            answersFrame.querySelectorAll('.answer-btn').forEach(btn => {
                btn.dataset.answered = '1';
                if (btn.dataset.answer === window.correctAnswerText) {
                    btn.classList.add('correct');
                    btn.textContent = markAnswer(btn.dataset.answer, '✓');
                }
            });
        }
        // Show inline feedback controls (Replay / Play Next)
        showNextPopup(false, true);
    });

    // ── Answer buttons ──────────────────────────────────────
    function createAnswers(targetBtnText, wrongOptsTexts) {
        const answersFrame = document.querySelector(".answers-frame");
        answersFrame.innerHTML = "";
        window.correctAnswerText = targetBtnText;

        let opts = [targetBtnText, ...wrongOptsTexts].slice(0, 4);
        opts.sort(() => Math.random() - 0.5);

        opts.forEach(o => {
            let b = document.createElement("button");
            b.className = "btn answer-btn";
            // dataset.answer stays on the internal English symbol (it is what
            // scoring and the DB payload compare against); only the label is
            // localized.
            b.innerText = localizeAnswerText(o);
            b.dataset.answer = o;

            b.onclick = () => {
              try {
                if (b.dataset.answered) return;
                answersFrame.querySelectorAll('.answer-btn').forEach(btn => btn.dataset.answered = '1');

                const reactionTime = currentChallengeStart ? Date.now() - currentChallengeStart : null;
                currentChallengeStart = null;

                sessionTotal++;
                const correct = (o === window.correctAnswerText);
                const meta = window.currentChallengeMeta || null;
                recordFam(window._famCat, window._famKey, correct);

                if (window.dbClient && window.dbClient.isReady) {
                    const payload = {
                        user_id: window.dbClient.getUserId(),
                        // session_id omesso: viene inserito nel DB solo alla fine della sessione,
                        // quindi il FK su cv.sessions.id fallirebbe silenziosamente se passato qui.
                        challenge_index: sessionTotal,
                        chord_type: window.realProgressionLabel || window.currentSymbol,
                        // From the question itself. These were parsed back out of the
                        // symbol with a regex that read maj7, m7 and m7b5 all as "m"
                        // and the root of Cmaj7 as "Cmaj".
                        chord_root: meta ? meta.root : null,
                        chord_quality: meta && meta.mode === 'single' ? CVContent.qualityKey(meta.quality) : 'progression',
                        key_context: window.currentKeyContext ? window.currentKeyContext.root : null,
                        roman_numeral: window.realProgressionLabel,
                        progression_sequence: window.currentProgression || [],
                        answer_given: o,
                        is_correct: correct,
                        used_reveal: currentRevealUsed,
                        used_solo: currentSoloUsed,
                        replay_count: currentChallengeReplays,
                        reaction_time_ms: reactionTime
                    };
                    window.dbClient.saveChallenge(payload);
                }
                // Smart Practice keeps its schedule on the device, so it learns
                // from every answer, online or not.
                if (window.adaptiveEngine && meta) window.adaptiveEngine.recordResult(meta, o, correct);
                
                currentRevealUsed = false;
                currentSoloUsed = false;
                currentChallengeReplays = 0;

                // Remember the chosen wrong chord so the optional critical-note
                // comparison can voice the difference (single-chord mode only).
                window._lastWrongSymbol = (correct || window.currentProgression) ? null : o;

                if (correct) {
                    sessionCorrect++;
                    streak++;
                    b.classList.add('correct');
                    b.innerText = markAnswer(o, '✓');
                    // combo_label removed from UI
                } else {
                    streak = 0;
                    b.classList.add('wrong');
                    b.innerText = markAnswer(o, '✗');
                    answersFrame.querySelectorAll('.answer-btn').forEach(btn => {
                        if (btn.dataset.answer === window.correctAnswerText) {
                            btn.classList.add('correct');
                            btn.innerText = markAnswer(btn.dataset.answer, '✓');
                        }
                    });
                }

                playEarcon(correct);
                updateProgress();
                updateStreak();
                if (navigator.vibrate) navigator.vibrate(correct ? 10 : [30, 20, 30]);

                setTimeout(() => {
                    if (sessionTotal >= getSessionSize()) showSessionComplete();
                    else showNextPopup(correct);
                }, 1000);
              } catch (e) {
                alert("CRASH IN ANSWER_BTN: " + e.message + "\n\n" + e.stack);
              }
            };
            answersFrame.appendChild(b);
        });

        // Auto-scale font for long answer texts (Progression mode)
        const maxLen = Math.max(...opts.map(o => {
            const lines = localizeAnswerText(o).split('\n');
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
        
        if (!window.hasPlayedCurrentChallenge) {
            answersFrame.style.opacity = '0.5';
            answersFrame.style.pointerEvents = 'none';
        }
    }

    // Resolve the key/root for a challenge. Returns { root, minor }, where
    // minor is null when the mode is not constrained (the level's pool decides).
    function pickKey(isProgression) {
        const sel = document.getElementById("key_select");
        const val = sel && sel.value ? sel.value : "auto";

        if (val !== "auto") {
            const gk = GUITAR_KEYS.find(k => k.id === val);
            if (gk) return { root: gk.root, minor: gk.minor };
            if (ROOTS.includes(val)) return { root: val, minor: null };
        }
        // Auto on the guitar progression track: draw a whole key (root + mode)
        // so major and minor templates stay coherent with the announced key.
        if (isProgression && getProgStyle() === GUITAR_PROG_STYLE) {
            const gk = GUITAR_KEYS[Math.floor(Math.random() * GUITAR_KEYS.length)];
            return { root: gk.root, minor: gk.minor };
        }
        const pool = isGuitarSingleContext() ? GUITAR_QUALITY_ROOTS : ROOTS;
        return { root: pool[Math.floor(Math.random() * pool.length)], minor: null };
    }

    // ── Start new challenge ─────────────────────────────────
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

        window.hasPlayedCurrentChallenge = false;
        window._lastWrongSymbol = null; // clear stale comparison target for the new challenge

        const isProgression = document.getElementById("play_mode_menu").value.includes("Progression");
        const level = document.getElementById("level_select").value;
        // Resolve the key for this challenge: an explicit pick from the
        // Tonalità menu, or a random draw restricted to what the level allows
        // (guitar-playable keys only, on the beginner track).
        const pickedKey = pickKey(isProgression);

        // --- ADAPTIVE OVERRIDES ---
        let currentRoot = pickedKey.root;
        // Smart Practice may want to drill a root the student is weak on, but
        // the key contract wins: an explicit Tonalità pick must be honoured,
        // and on the guitar track every key has to stay playable on the
        // instrument. Quality/progression overrides still apply in both cases.
        const keyIsPinned = (document.getElementById("key_select")?.value || "auto") !== "auto"
            || isGuitarSingleContext()
            || (isProgression && getProgStyle() === GUITAR_PROG_STYLE);
        // The engine is told exactly what this level may ask, so it can only
        // force something that belongs here.
        let overrides = null;
        if (window.adaptiveEngine && window.adaptiveEngine.isEnabled) {
            overrides = window.adaptiveEngine.selectNextChallengeOverrides(isProgression
                ? { mode: 'progression', progressions: getProgPool(getProgStyle(), level).map(CVContent.templateLabel),
                    roots: ROOTS, rootPinned: keyIsPinned }
                : { mode: 'single', qualities: CVContent.qualitiesOf(LEVEL_POOLS_SINGLE[level] || LEVEL_POOLS_SINGLE["1: Basic Triads"]),
                    roots: ROOTS, rootPinned: keyIsPinned });
        }
        if (overrides && overrides.forceRoot && !keyIsPinned) currentRoot = overrides.forceRoot;

        if (isProgression) {
            const progStyle = getProgStyle();
            let pool = getProgPool(progStyle, level);
            // A chosen key carries its mode: a minor key must not be handed a
            // major template (or the announced tonality would be a lie).
            if (pickedKey.minor !== null) {
                const sameMode = pool.filter(p => isMinorTemplate(p) === pickedKey.minor);
                if (sameMode.length) pool = sameMode;
            }
            let targetItem = null;
            if (overrides && overrides.forceProgression) {
                 const match = pool.find(p => CVContent.templateLabel(p) === overrides.forceProgression);
                 if (match) targetItem = match;
            }
            let item = targetItem || pool[Math.floor(Math.random() * pool.length)];
            let parts = item.split("|");
            const isMinorProg = isMinorTemplate(item);
            const keyId = currentRoot; // before the minor respelling: what Smart Practice may force back
            // Db, Gb and Ab minor are theoretical or near-theoretical keys (8,
            // 9 and 7 flats): Db minor needs an Fb for its own third. Standard
            // practice writes them as C#, F# and G# minor. Respell the tonic
            // before anything is transposed, so the answer labels, the staff
            // and the key signature all agree.
            const MINOR_TONIC = { Db: 'C#', Gb: 'F#', Ab: 'G#' };
            if (isMinorProg && MINOR_TONIC[currentRoot]) currentRoot = MINOR_TONIC[currentRoot];
            let name = parts[0] + "\n(" + parts.slice(1).map(c => transposeChord(c, currentRoot)).join(" - ") + ")";
            window.currentProgression = parts.slice(1).map(c => transposeChord(c, currentRoot));
            document.getElementById("combo_label")?.innerText;
            window.realProgressionLabel = parts[0].split("\n")[0] + " in " + currentRoot;
            window._famCat = 'prog';
            window._famKey = parts[0];
            // What this question is about, recorded with the answer. Taken from
            // the question itself, never parsed back from the chord symbol.
            window.currentChallengeMeta = { mode: 'progression', progression: parts[0], root: currentRoot, key: keyId };

            // Key context for the key signature (isMinorProg computed above).
            window.currentKeyContext = { root: currentRoot, isMajor: !isMinorProg };
            window.gui.drawPitches([], window.currentKeyContext);

            let wrongOpts = [];
            let targetLength = parts.length - 1; // Number of chords
            let safePool  = pool.filter(p => {
                let pparts = p.split("|");
                return p !== item && (pparts.length - 1 === targetLength);
            }).sort(() => Math.random() - 0.5); // not always the same three when there are more
            // Distractors must be transposed to the SAME key as the question —
            // using a different root would make the odd one out obvious.
            safePool.forEach(p => {
                let pparts = p.split("|");
                wrongOpts.push(pparts[0] + "\n(" + pparts.slice(1).map(c => transposeChord(c, currentRoot)).join(" - ") + ")");
            });
            if (wrongOpts.length < 3) {
                let usedNames = new Set([parts[0], ...safePool.map(p => p.split("|")[0])]);
                // Distractors stay within the same Style, so a wrong option is
                // never a giveaway from another idiom.
                for (let lvlPool of Object.values(PROG_STYLES[progStyle] || {})) {
                    for (let p of lvlPool) {
                        if (wrongOpts.length >= 3) break;
                        let pparts = p.split("|");
                        let pLength = pparts.length - 1;
                        const modeOk = pickedKey.minor === null || isMinorTemplate(p) === pickedKey.minor;
                        if (pLength === targetLength && modeOk && !usedNames.has(pparts[0])) {
                            usedNames.add(pparts[0]);
                            wrongOpts.push(pparts[0] + "\n(" + pparts.slice(1).map(c => transposeChord(c, currentRoot)).join(" - ") + ")");
                        }
                    }
                    if (wrongOpts.length >= 3) break;
                }
            }
            createAnswers(name, wrongOpts);
            // Pre-generate voicing so SOLO buttons appear immediately
            let _prevV = null;
            const _isOpt = document.getElementById('voice_leading_menu').value.includes('Optimized');
            const _vv = window.currentProgression.map(s => {
                const v = window.musicEngine.generateVoicing(s, 'C3', _isOpt, _prevV);
                _prevV = v; // FIXED: Update context for the next chord
                return v;
            });
            window.currentVoicings = _vv;
            // UI Fix: Ricerca l'accordo con la massima densità per generare tutti i bottoni 
            // necessari, in modo da coprire anche i canali delle voci interne opzionali.
            const _maxV = _vv.reduce((max, v) => v.length > max.length ? v : max, _vv[0]);
            window.gui.updateSoloButtons(_maxV);
            
            // Forcing a redraw at the very end to prevent the ResizeObserver or Fullscreen API 
            // from clearing the key signature on the very first iteration.
            requestAnimationFrame(() => {
                if (window.currentKeyContext) {
                    window.gui.drawPitches([], window.currentKeyContext);
                }
            });
        } else {
            window.currentProgression = null;
            window.currentKeyContext = null;  // Single chord: no key signature
            let pool = LEVEL_POOLS_SINGLE[level] || LEVEL_POOLS_SINGLE["1: Basic Triads"];
            // Answers first, then the right one at random among them: see
            // pickQualityOptions in content.js for why that keeps it fair.
            const forced = overrides && typeof overrides.forceQuality === 'string' ? overrides.forceQuality : null;
            const pick = CVContent.pickQualityOptions(CVContent.qualitiesOf(pool), { forced });
            let qual  = pick.target;
            let targetChord = currentRoot + qual;
            window.currentSymbol = targetChord;
            document.getElementById("combo_label")?.innerText;
            window.realProgressionLabel = targetChord;
            window._famCat = 'chord';
            window._famKey = qual || 'M';
            window.currentChallengeMeta = { mode: 'single', quality: qual, root: currentRoot };

            const wrongQuals = pick.options.filter(q => q !== qual);
            // Same root on every button: the question is the quality, not the note.
            createAnswers(targetChord, wrongQuals.map(q => currentRoot + q));
            // Pre-generate voicing so SOLO buttons appear immediately
            const _isOpt2 = document.getElementById('voice_leading_menu').value.includes('Optimized');
            const _tv = window.musicEngine.generateVoicing(targetChord, 'C3', _isOpt2);
            window.currentVoicings = [_tv];
            window.gui.updateSoloButtons(_tv);
        }
        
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
        if (!window.currentSymbol && !window.currentProgression) {
            let started = await startNewChallenge();
            if (started === false) return; // Stop if paywall or error
        }
        // Switch button label from START → PLAY after first use
        const playBtn = document.getElementById('play_btn');
        if (playBtn && playBtn.textContent === '▶ START') playBtn.textContent = '▶ PLAY';
        
        window.hasPlayedCurrentChallenge = true;
        const answersFrame = document.querySelector('.answers-frame');
        if (answersFrame) {
            answersFrame.style.opacity = '1';
            answersFrame.style.pointerEvents = 'auto';
        }

        const baseOctave  = "C3";
        const isOptimized = document.getElementById("voice_leading_menu").value.includes("Optimized");
        const tempoMs     = parseInt((document.getElementById("tempo_menu") || {}).value) || 1560;
        const cutDuration = (tempoMs / 1000) * 0.82;

        const currentSession = window._playbackSessionId;

        if (window.currentProgression) {
            let prevV = null;
            let voicings = window.currentProgression.map(s => {
                let v = window.musicEngine.generateVoicing(s, baseOctave, isOptimized, prevV);
                prevV = v;
                return v;
            });
            window.currentVoicings = voicings;
            window.gui.drawPitches(voicings, window.currentKeyContext);
            // UI Fix: Aggiorna i bottoni usando il voicing più denso della progressione appena generata
            const maxV = voicings.reduce((max, v) => v.length > max.length ? v : max, voicings[0]);
            window.gui.updateSoloButtons(maxV);
            voicings.forEach((v, i) => setTimeout(() => {
                if (window._playbackSessionId !== currentSession) return;
                window.audioEngine.playChord(v, cutDuration, i);
            }, i * tempoMs));
            window.gui.setInsight("Progression (" + tempoMs + "ms). Drop-2: " + (isOptimized ? "ON" : "OFF"));
        } else {
            let sym = window.currentSymbol;
            let targetVoicing = window.musicEngine.generateVoicing(sym, baseOctave, isOptimized);
            window.currentVoicings = [targetVoicing];
            window.gui.drawPitches([targetVoicing], null);  // No key sig for single chord
            window.gui.updateSoloButtons(targetVoicing);
            if (window._playbackSessionId === currentSession) {
                window.audioEngine.playChord(targetVoicing, cutDuration, 0);
            }
            window.gui.setInsight(`Base: C3 | Voicing: ${isOptimized ? "Opt. (Drop-2)" : "Root"}`);
        }
      } catch (err) {
        alert("CRASH IN PLAY_BTN: " + err.message + "\n\n" + err.stack);
      }
    });

    // ── ARPEGGIATOR ─────────────────────────────────────────
    document.getElementById("arpeggio_btn").addEventListener("click", () => {
        if (window.audioEngine.ctx.state === 'suspended') window.audioEngine.ctx.resume();
        if (!window.currentVoicings) return;
        
        window.cancelActivePlaybacks();
        const currentSession = window._playbackSessionId;
        
        const tempoMs = parseInt((document.getElementById("tempo_menu") || {}).value) || 1560;
        let cIdx = 0, pIdx = 0;
        function arpNext() {
            if (window._playbackSessionId !== currentSession) return;
            if (cIdx >= window.currentVoicings.length) return;
            let chord = window.currentVoicings[cIdx];
            if (pIdx >= chord.length) {
                pIdx = 0; cIdx++;
                if (cIdx < window.currentVoicings.length) setTimeout(arpNext, tempoMs);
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
        if (!window.currentVoicings) return;
        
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
            if (cIdx >= window.currentVoicings.length) return;
            let chord = window.currentVoicings[cIdx];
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
            if (cIdx < window.currentVoicings.length) setTimeout(solNext, isoTempo);
        }
        solNext();
    };

    window.startGraduatedBlend = async function(targetVoiceIndex, totalSteps = 5) {
        if (!window.currentVoicings) return;
        if (window.audioEngine.ctx?.state === 'suspended') window.audioEngine.ctx.resume();
        
        // Let UI know we used solo in this challenge
        currentSoloUsed = true;
        
        window.cancelActivePlaybacks();
        window.cancelGraduatedBlend();
        blendCancelled = false;
        
        const voicings = window.currentVoicings;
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
