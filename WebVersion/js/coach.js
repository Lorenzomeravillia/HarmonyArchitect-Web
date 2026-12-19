// Coach Marks — short explanations, given where and when they are useful
(function () {
    const STORAGE_KEY = 'coachMarksShown_v2';
    // No auto-dismiss timer: tooltips stay until the user advances. A timed
    // reading window is exactly the kind of pressure this app avoids, and
    // reading speed varies a lot — especially for the neurodivergent users
    // this tool is built for. Advance by tapping anywhere or the Avanti button;
    // Salta ends. A counter shows how many steps remain.
    //
    // Three ways in (docs/decisioni.md, v146), nothing up front:
    //  - CVCoach.hint(): after a mistake, one line inside the feedback on the
    //    first tool for hearing better not yet explained (Solo, then
    //    ARPEGGIATOR, then Timbre), while that tool glows. Inline, so it
    //    covers neither the feedback nor the notes.
    //  - CVCoach.tips(['settings']): the first time the settings open, the
    //    marks of the menus in there.
    //  - the ? button: the whole tour, again, settings included; it closes
    //    the settings it opened.
    // A mark or hint seen in one way is not repeated in another (same ids).

    const MARKS = [
        {
            id: 'playBtn',
            target: '#play_btn',
            text: "Tocca per ascoltare. Puoi riascoltare quante volte vuoi, senza penalità.",
            pos: 'above'
        },
        {
            id: 'answerBtns',
            target: '.answers-frame',
            text: "Rispondi quando vuoi: nessun timer, nessuna fretta.",
            pos: 'left'
        },
        {
            id: 'soloFrame',
            target: '#solo_buttons_frame',
            text: "I pulsanti Solo fanno sentire una voce da sola. Valgono per un ascolto: dopo si spengono da soli.",
            pos: 'above'
        },
        {
            id: 'arpeggioBtn',
            target: '#arpeggio_btn',
            text: "ARPEGGIATOR suona le note una alla volta, dal basso verso l'alto: aiuta a sentire ogni voce.",
            pos: 'above'
        },
        {
            id: 'revealBtn',
            target: '#reveal_btn',
            text: "REVEAL mostra la risposta giusta senza contarla come errore: serve per imparare.",
            pos: 'above'
        },
        {
            id: 'timbrePresets',
            target: '#voice_instruments_frame',
            text: "Uno strumento diverso per ogni voce aiuta l'orecchio a separarle. Nel percorso ogni tappa ha tre gradini: timbri separati, poi uguali per le voci in alto, poi un solo strumento. Tocca un gradino per cambiare.",
            pos: 'below'
        },
        {
            id: 'voiceLeading', when: 'settings',
            target: '#voice_leading_menu',
            text: "Voice Leading: con Drop-2 le note sono più distanti tra loro e ogni voce si sente meglio.",
            pos: 'below'
        },
        {
            id: 'tempo', when: 'settings',
            target: '#tempo_menu',
            text: "Tempo: più lento vuol dire più tempo per sentire ogni voce. Andare piano va benissimo.",
            pos: 'below'
        },
        {
            id: 'session', when: 'settings',
            target: '#session_size_menu',
            text: "Session: le sessioni brevi aiutano la concentrazione. Comincia con 5.",
            pos: 'below'
        },
        {
            id: 'smartPractice', when: 'settings',
            target: '#smart_practice_tour_anchor',
            text: "Smart Practice ricorda gli errori e ti ripropone più spesso quello che ti riesce meno.",
            pos: 'below'
        }
    ];
    const HINTS = [
        { id: 'soloFrame', target: '#solo_buttons_frame',
          text: "Per capire l'errore, ascolta una voce alla volta con i pulsanti Solo, qui sotto." },
        { id: 'arpeggioBtn', target: '#arpeggio_btn',
          text: "Prova ARPEGGIATOR, in alto: suona le note una alla volta, dal basso verso l'alto." },
        { id: 'timbrePresets', target: '#voice_instruments_frame',
          text: "La riga Timbre, in alto, sceglie gli strumenti: uno diverso per ogni voce aiuta a separarle." },
    ];
    const PROFILE_MARK = {
        id: 'userProfile',
        target: '#user_profile_btn',
        text: "Accedi qui per salvare i progressi online ☁️",
        pos: 'below'
    };

    let mode = null;            // 'tour' or 'tips' while something is on screen
    let openedPanel = false;    // the tour opened the settings: it closes them
    let queue = [];
    let currentTimeout = null;
    let dismissHandler = null;
    let tourTotal = 0;   // number of steps in the current tour
    let tourPos   = 0;   // 1-based index of the step being shown

    // Build (once) and return the Next/Skip/progress footer inside the tooltip.
    // .coach-mark itself is pointer-events:none, so the controls opt back in.
    function getControls(el, onNext, onSkip) {
        let bar = el.querySelector('.coach-controls');
        if (!bar) {
            bar = document.createElement('div');
            bar.className = 'coach-controls';
            const prog = document.createElement('span');
            prog.className = 'coach-progress';
            const skip = document.createElement('button');
            skip.className = 'coach-skip';
            skip.type = 'button';
            skip.textContent = 'Salta';
            const next = document.createElement('button');
            next.className = 'coach-next';
            next.type = 'button';
            next.textContent = 'Avanti ›';
            bar.appendChild(prog);
            bar.appendChild(skip);
            bar.appendChild(next);
            el.appendChild(bar);
        }
        const next = bar.querySelector('.coach-next');
        const skip = bar.querySelector('.coach-skip');
        next.onclick = (e) => { e.stopPropagation(); onNext && onNext(); };
        skip.onclick = (e) => { e.stopPropagation(); onSkip && onSkip(); };
        return bar;
    }

    function getShown() {
        try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); } catch (e) { return {}; }
    }
    function markShown(id) {
        const shown = getShown();
        shown[id] = true;
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(shown)); } catch (e) {}
    }
    function getEl() { return document.getElementById('coach_mark'); }
    function isVisible(sel) {
        const t = document.querySelector(sel);
        if (!t) return false;
        const r = t.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
    }

    // The tour closes the settings it opened; the student's own stay as they are.
    function closeOpenedPanel() {
        if (!openedPanel) return;
        openedPanel = false;
        document.getElementById('settings_collapsible')?.classList.remove('open');
        const t = document.getElementById('settings_toggle');
        if (t) t.textContent = '⚙';
    }
    function finish() {
        closeOpenedPanel();
        mode = null;
    }

    // ── Core positioning ──────────────────────────────────────────────────────────
    // rect = getBoundingClientRect() of the target → already in viewport coordinates.
    // el   = position:fixed → top/left are viewport coordinates, NO scrollY needed.
    function positionTooltip(el, rect, preferredPos) {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const MARGIN  = 6;   // min gap from viewport edge
        const SPACING = 8;   // gap between target and tooltip box
        const ARROW_H = 9;   // arrow triangle height (matches CSS border)

        // Adaptive width: fit the screen, never overflow
        const TIP_W = Math.min(260, vw - MARGIN * 2);
        el.style.width = TIP_W + 'px';
        el.style.maxWidth = TIP_W + 'px';

        // Measure real tooltip height with current text
        el.style.visibility = 'hidden';
        el.classList.remove('hidden');
        el.style.opacity = '0';
        const tipH = el.offsetHeight || 80;
        el.style.visibility = '';

        // Horizontal: center tooltip over target, clamp to viewport
        const targetCX = rect.left + rect.width / 2;
        let left = targetCX - TIP_W / 2;
        left = Math.max(MARGIN, Math.min(left, vw - TIP_W - MARGIN));
        el.style.left = left + 'px';

        // Decide above vs below based on available space
        const spaceAbove = rect.top - MARGIN;
        const spaceBelow = vh - rect.bottom - MARGIN;
        const needsV = tipH + SPACING + ARROW_H;

        let useAbove;
        if (preferredPos === 'above') {
            // prefer above, fall back to below only if truly no room
            useAbove = spaceAbove >= needsV || spaceAbove >= spaceBelow;
        } else {
            // prefer below, fall back to above if no room
            useAbove = spaceBelow < needsV && spaceAbove >= spaceBelow;
        }

        // Vertical placement (position:fixed → pure viewport coords, no scrollY)
        const arrowEl = el.querySelector('.coach-arrow');
        if (useAbove) {
            let top = rect.top - needsV;
            top = Math.max(MARGIN, top);
            el.style.top    = top + 'px';
            el.style.bottom = '';
            if (arrowEl) arrowEl.className = 'coach-arrow coach-arrow-down';
        } else {
            let top = rect.bottom + SPACING + ARROW_H;
            // Push up if tooltip would overflow bottom
            if (top + tipH > vh - MARGIN) top = Math.max(MARGIN, vh - MARGIN - tipH);
            el.style.top    = top + 'px';
            el.style.bottom = '';
            if (arrowEl) arrowEl.className = 'coach-arrow coach-arrow-up';
        }

        // Arrow: point at horizontal center of the target element
        // arrow has no real width (0×0 box), so left = pixel offset from tooltip left edge
        if (arrowEl) {
            const arrowPx = Math.round(targetCX - left);
            arrowEl.style.left      = Math.max(14, Math.min(arrowPx, TIP_W - 14)) + 'px';
            arrowEl.style.transform = 'none'; // override CSS translateX(-50%)
        }
    }

    // ── Show / hide ───────────────────────────────────────────────────────────────
    function hideCoachMark(cb) {
        const el = getEl();
        if (!el) return cb && cb();
        if (currentTimeout)  { clearTimeout(currentTimeout); currentTimeout = null; }
        if (dismissHandler)  {
            document.removeEventListener('click',      dismissHandler, true);
            document.removeEventListener('touchstart', dismissHandler, true);
            dismissHandler = null;
        }
        el.style.opacity = '0';
        setTimeout(() => { el.classList.add('hidden'); cb && cb(); }, 320);
    }

    function showCoachMark(mark, onDone, progress) {
        const el     = getEl();
        const target = document.querySelector(mark.target);
        if (!el || !target) { onDone && onDone(); return; }

        const rect = target.getBoundingClientRect();
        // Skip if element has no size (hidden / collapsed panel)
        if (rect.width === 0 || rect.height === 0) { onDone && onDone(); return; }

        const textEl = el.querySelector('.coach-text');
        if (textEl) textEl.textContent = mark.text;

        function done() {
            hideCoachMark(() => setTimeout(() => onDone && onDone(), 200));
        }
        function endTour() {
            // Salta on a moment's tips: the rest of them are not shown again.
            if (mode === 'tips') queue.forEach(m => markShown(m.id));
            queue = [];
            hideCoachMark(finish);
        }

        // Footer: progress counter + Salta + Avanti. Last step shows "Fatto";
        // a tip on its own just "Ho capito".
        const bar  = getControls(el, done, endTour);
        const prog = bar.querySelector('.coach-progress');
        const next = bar.querySelector('.coach-next');
        const skip = bar.querySelector('.coach-skip');
        const single = !progress || progress.total <= 1;
        const isLast = progress && progress.pos >= progress.total;
        if (prog) prog.textContent = single ? '' : (progress.pos + '/' + progress.total);
        if (skip) skip.hidden = single;
        if (next) next.textContent = single ? 'Ho capito' : (isLast ? 'Fatto' : 'Avanti ›');

        // Position before revealing (prevents flash of wrong position)
        positionTooltip(el, rect, mark.pos);

        // Fade in
        el.style.opacity = '0';
        requestAnimationFrame(() => {
            el.style.transition = 'opacity 0.25s';
            el.style.opacity    = '1';
        });

        markShown(mark.id);

        // Tap anywhere outside the tooltip to advance (no timer). Tapping inside
        // — including Next/Skip — is handled by their own listeners.
        // IMPORTANT: exclude the coach_btn (?) so it can restart the tour.
        dismissHandler = function (e) {
            const coachBtn = document.getElementById('coach_btn');
            if (coachBtn && (e.target === coachBtn || coachBtn.contains(e.target))) return;
            if (el.contains(e.target)) return;
            done();
        };
        setTimeout(() => {
            document.addEventListener('click',      dismissHandler, true);
            document.addEventListener('touchstart', dismissHandler, { capture: true, passive: true });
        }, 150);
    }

    // ── Queue ─────────────────────────────────────────────────────────────────────
    function runQueue() {
        if (queue.length === 0) {
            closeOpenedPanel();
            if (mode === 'tour' && !getShown()[PROFILE_MARK.id]) {
                // After the panel has closed (its CSS has no transition).
                setTimeout(() => showCoachMark(PROFILE_MARK, finish, { pos: tourTotal, total: tourTotal }), 400);
                return;
            }
            finish();
            return;
        }
        tourPos++;
        showCoachMark(queue.shift(), runQueue, { pos: tourPos, total: tourTotal });
    }


    function startTour(resetAll) {
        // ── Interrompi immediatamente qualsiasi tour in corso ────────────────
        queue = [];  // svuota la coda esistente: runQueue non andrà avanti
        if (currentTimeout)  { clearTimeout(currentTimeout); currentTimeout = null; }
        if (dismissHandler)  {
            document.removeEventListener('click',      dismissHandler, true);
            document.removeEventListener('touchstart', dismissHandler, true);
            dismissHandler = null;
        }
        mode = 'tour';
        // ── Apri il pannello impostazioni per dare dimensioni valide agli elementi ─
        // e ricordati di chiuderlo alla fine, se l'ha aperto il tour.
        const settingsPanel = document.getElementById('settings_collapsible');
        if (settingsPanel && !settingsPanel.classList.contains('open')) {
            settingsPanel.classList.add('open');
            const t = document.getElementById('settings_toggle');
            if (t) t.textContent = '⚙▴';
            openedPanel = true;
        }

        hideCoachMark(() => {
            const shown = resetAll ? {} : getShown();
            // Skip elements with no visible size (e.g. a hidden row)
            queue = MARKS.filter(m => !shown[m.id] && isVisible(m.target));
            const profile = !shown[PROFILE_MARK.id] && isVisible(PROFILE_MARK.target);
            tourTotal = queue.length + (profile ? 1 : 0);
            tourPos   = 0;
            if (tourTotal > 0) setTimeout(runQueue, 400);
            else finish();
        });
    }

    // The marks of one moment that have not been seen yet; nothing if
    // something is already on screen.
    function tips(groups) {
        if (mode) return;
        const shown = getShown();
        const list = MARKS.filter(m => m.when && groups.includes(m.when) && !shown[m.id] && isVisible(m.target));
        if (!list.length) return;
        mode = 'tips';
        queue = list;
        tourTotal = list.length;
        tourPos = 0;
        runQueue();
    }

    // ? button: reset and replay all
    document.addEventListener('DOMContentLoaded', () => {
        const btn = document.getElementById('coach_btn');
        if (btn) {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                try { localStorage.removeItem(STORAGE_KEY); } catch (e2) {}
                startTour(true);
            });
        }
    });

    window._coachStartTour = startTour;
    // The next hint not yet seen (and its tool glows), or '' when all are.
    function hint() {
        const shown = getShown();
        const h = HINTS.find(x => !shown[x.id] && isVisible(x.target));
        if (!h) return '';
        markShown(h.id);
        const t = document.querySelector(h.target);
        document.querySelectorAll('.tip-glow').forEach(e => e.classList.remove('tip-glow'));
        void t.offsetWidth;                       // restart the animation
        t.classList.add('tip-glow');
        setTimeout(() => t.classList.remove('tip-glow'), 3800);
        return h.text;
    }

    window.CVCoach = { tips, hint };
})();
