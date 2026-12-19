// ── Key Signature lookup ──────────────────────────────────────────────────────
// Delegates to MusicEngine.getKeySignature — the single source of truth shared
// with the diatonic spelling override, so the armatura drawn here can never
// diverge from the accidentals MusicEngine assumes when spelling notes.
function getKeySignatureForContext(root, isMajor) {
    if (!root || !window.musicEngine) return {sharps:[], flats:[]};
    return window.musicEngine.getKeySignature(root, isMajor);
}

// Treble clef standard staff positions for key-sig accidentals
// Y positions computed for: line1=175px(F5), line2=141(D5), line3=107(B4), line4=73(G4), line5=39(E4)
// stepMap: C=0,D=1,E=2,F=3,G=4,A=5,B=6; step = oct*7 + letterIdx
// For treble (voiceIdx>0): Y = 175 - (step - 30) * 17
// For bass   (voiceIdx=0): Y = 243 - (step - 26) * 17
// Accidentals inside a chord. Each one is measured and drawn right-aligned
// against the noteheads, so a wide one (the double flat ♭♭ is twice a ♭)
// grows leftwards instead of running into its note. Two accidentals closer
// than ACC_MIN_STEPS staff steps (a third or less: the glyphs would touch)
// go in separate columns, staggered leftwards.
const ACC_FONT = "bold 22px Arial";   // the default of gui.accFont
const ACC_GAP = 5;        // between the rightmost column and the noteheads
const ACC_COL_GAP = 3;    // between two columns
const ACC_MIN_STEPS = 3;
// Standard treble key-sig positions (step values):
const TREBLE_SHARP_STEPS = {
    'F': 38,  // F5
    'C': 35,  // C5
    'G': 39,  // G5
    'D': 36,  // D5
    'A': 33,  // A4
    'E': 37,  // E5
    'B': 34   // B4
};
const TREBLE_FLAT_STEPS = {
    'B': 34,  // B4
    'E': 37,  // E5
    'A': 33,  // A4
    'D': 36,  // D5
    'G': 32,  // G4
    'C': 35,  // C5
    'F': 31   // F4
};
// Bass clef key-sig standard positions
const BASS_SHARP_STEPS = {
    'F': 24,  // F3
    'C': 21,  // C3
    'G': 25,  // G3
    'D': 22,  // D3
    'A': 19,  // A2
    'E': 23,  // E3
    'B': 20   // B2
};
const BASS_FLAT_STEPS = {
    'B': 20,  // B2
    'E': 23,  // E3
    'A': 19,  // A2
    'D': 22,  // D3
    'G': 18,  // G2
    'C': 21,  // C3
    'F': 17   // F2
};

// Should we draw an accidental on the note, given the active key signature?
// Returns false (no accidental needed), or the symbol to draw.
function shouldShowAccidental(noteAcc, noteLetter, keySig) {
    // Double accidentals (e.g. the diminished 7th spelled "Bbb") are never
    // covered by a single-accidental key signature, so they always need an
    // explicit symbol regardless of context.
    if (noteAcc === 'bb') return '♭♭';
    if (noteAcc === '##') return 'x';

    if (!keySig) {
        if (!noteAcc) return false;
        return noteAcc === 'b' ? '♭' : noteAcc === '#' ? '♯' : null;
    }
    const inFlats  = keySig.flats.includes(noteLetter);
    const inSharps = keySig.sharps.includes(noteLetter);

    if (inFlats) {
        if (noteAcc === 'b')  return false;   // covered by key sig
        if (noteAcc === '')   return '♮';     // natural — needs cancelling
        if (noteAcc === '#')  return '♯';     // chromatic accidental
    } else if (inSharps) {
        if (noteAcc === '#')  return false;   // covered by key sig
        if (noteAcc === '')   return '♮';     // natural — needs cancelling
        if (noteAcc === 'b')  return '♭';     // chromatic accidental
    } else {
        if (!noteAcc) return false;           // natural note outside key sig, no symbol needed
        return noteAcc === 'b' ? '♭' : noteAcc === '#' ? '♯' : null;
    }
    return false;
}

class GUI {
    constructor() {
        // The font of the accidentals on the staff. Its glyphs are not the
        // same width everywhere (on iPhone ♭ is wider than in Chrome), which
        // is why the layout measures them; the tests draw with a wider one.
        this.accFont = ACC_FONT;
        this.canvas = document.getElementById("staff_canvas");
        this.ctx = this.canvas.getContext("2d");

        // ── Timbre preset buttons ──────────────────────────────
        const selectContainer = document.getElementById("voice_instruments_frame");
        const presetDefs = [
            { name: 'Clear Mix',  dots: 1 },
            { name: 'Jazz Combo', dots: 2 },
            { name: 'Orchestra',  dots: 3 },
            // Single-timbre option for the beginner guitar track — marked with
            // an icon instead of dots, since it isn't a point on the same
            // timbral-variety scale as the other three.
            { name: 'Chitarra',   icon: '🎸' },
        ];
        presetDefs.forEach((p, i) => {
            const btn = document.createElement('button');
            btn.className = 'btn preset-btn' + (i === 0 ? ' active' : '');
            const dotHTML = p.icon
                ? p.icon
                : [1,2,3].map(d =>
                    `<span style="opacity:${d <= p.dots ? '1' : '0.22'}">●</span>`
                  ).join('');
            btn.innerHTML = `<span style="letter-spacing:2px;font-size:13px;">${dotHTML}</span>&nbsp;${p.name}`;
            btn.dataset.preset = p.name;
            btn.onclick = () => {
                document.querySelectorAll('.preset-btn:not(.rung-btn)').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                window.audioEngine.applyPreset(p.name);
            };
            selectContainer.appendChild(btn);
        });
        
        // Hard-sync the internal engine matrix to match the UI visual default immediately.
        if (window.audioEngine) window.audioEngine.applyPreset(presetDefs[0].name);

        // ── Mixer (Settings) ────────────────────────────────────
        window.addEventListener('cv-channels-changed', () => this.renderMixer());
        const reset = document.getElementById('mixer_reset');
        if (reset) reset.onclick = () => {
            if (!window.audioEngine) return;
            window.audioEngine.resetUserMix();
            this.renderMixer();
        };
        this.renderMixer();

        // ── Solo buttons ────────────────────────────────────────
        const solo_frame = document.getElementById("solo_buttons_frame");
        const defaultLabels = ["Bass", "Voice", "Voice", "Voice", "Voice", "Voice", "Top"];  // relabelled by updateSoloButtons
        defaultLabels.forEach((s, i) => {
            let b = document.createElement("button");
            b.className = "btn solo-btn";
            b.innerText = s;
            
            b.style.userSelect = "none";
            b.style.webkitUserSelect = "none";
            b.style.webkitTouchCallout = "none";
            
            let longPressTimer = null;
            let isLongPress = false;
            let isTouch = false;

            const handleStart = (e) => {
                if (e.type === 'touchstart') isTouch = true;
                else if (isTouch) return;

                // INSTANT iOS Safeback: context must resume in the sync gesture window BEFORE the async timeout starts
                if (window.audioEngine && window.audioEngine.ctx && window.audioEngine.ctx.state === 'suspended') {
                    window.audioEngine.ctx.resume().catch(() => {});
                }
                
                isLongPress = false;
                longPressTimer = setTimeout(() => {
                    isLongPress = true;
                    if (navigator.vibrate) navigator.vibrate(50);
                    if (window.startGraduatedBlend) window.startGraduatedBlend(i);
                }, 800);
            };

            const handleEnd = (e) => {
                if (e.type !== 'touchend' && isTouch) return;
                
                if (longPressTimer) clearTimeout(longPressTimer);
                if (!isLongPress && window.toggleSolo) {
                    window.toggleSolo(i);
                }
            };
            
            b.addEventListener('touchstart', handleStart, {passive: true});
            b.addEventListener('touchend', handleEnd, {passive: true});
            b.addEventListener('mousedown', (e) => { 
                if (e.button !== 0) return; 
                handleStart(e); 
            });
            b.addEventListener('mouseup', handleEnd);
            b.addEventListener('mouseleave', () => { 
                if (longPressTimer) clearTimeout(longPressTimer); 
            });
            b.addEventListener('contextmenu', e => e.preventDefault());
            
            b.style.display = 'none';
            solo_frame.appendChild(b);
        });

        this.logicW = 600;
        this.logicH = 440;

        // Canvas click/touch → play individual note
        const handleCanvasTap = (clientX, clientY) => {
            if (!window.noteHitboxes) return;
            const rct = this.canvas.getBoundingClientRect();
            const px = ((clientX - rct.left) / rct.width) * this.logicW;
            const py = ((clientY - rct.top) / rct.height) * this.logicH;
            
            let closest = null;
            let minDist = 22; // 44px diameter physical hit zone
            
            // Nearest neighbor scan
            for (let hb of window.noteHitboxes) {
                let dist = Math.hypot(px - hb.x, py - hb.y);
                if (dist < minDist) {
                    minDist = dist;
                    closest = hb;
                }
            }
            
            if (closest) {
                if (window.audioEngine.ctx?.state === 'suspended') window.audioEngine.ctx.resume();
                window.audioEngine.playPitch(closest.voiceIdx, closest.freq, 1.0, closest.chordIdx);
                this._animateNotePulse(closest);
            }
        };

        this.canvas.addEventListener("mousedown", (e) => {
            if (e.pointerType === 'touch') return; // Prevent double trigger
            handleCanvasTap(e.clientX, e.clientY);
        });

        this.canvas.addEventListener("touchstart", (e) => {
            e.preventDefault(); // Prevents phantom clicks delaying UI
            if (e.touches.length > 0) {
                handleCanvasTap(e.touches[0].clientX, e.touches[0].clientY);
            }
        }, { passive: false });

        // Auto-resize
        this._resizeObserver = new ResizeObserver(() => {
            if (window.lastChords) {
                this.drawPitches(window.lastChords, window.lastKeyContext);
            } else {
                this.drawEmptyStaff();
            }
        });
        const staffFrame = this.canvas.closest('.staff-frame');
        if (staffFrame) this._resizeObserver.observe(staffFrame);

        this.drawEmptyStaff();
    }

    updateSoloButtons() {
        const buttons = document.querySelectorAll('#solo_buttons_frame .solo-btn');
        let activeIndices = new Set();
        const voicings = window.cvChallenge ? window.cvChallenge.voicings : null;
        if (voicings) {
            voicings.forEach(chord => {
                chord.forEach(n => activeIndices.add(n.voiceIdx));
            });
        }
        // A single chord: name each voice by the chord tone it plays (Root,
        // b3, 5, b7…), coloured like its notehead and the legend. In a
        // progression a voice plays a different chord tone in every chord,
        // so there it is named by position, in the convention of the style.
        // Before the answer the notes are hidden (see notesHidden), and so are
        // these names: "b3" under a Solo button would answer "major or minor?".
        const roles = this._voiceRoleNames(activeIndices);
        const single = voicings && voicings.length === 1 && !this.notesHidden() ? voicings[0] : null;
        const byVoice = {};
        if (single) single.forEach(n => { byVoice[n.voiceIdx] = n; });

        buttons.forEach((btn, i) => {
            if (activeIndices.has(i)) {
                btn.style.display = '';
                const n = byVoice[i];
                if (n && n.degreeLabel) {
                    // A doubled root above the bass gets an arrow so the
                    // two Root buttons can be told apart.
                    btn.textContent = n.degree !== 1 ? n.degreeLabel : (i === 0 ? 'Root' : 'Root ↑');
                    btn.style.boxShadow = 'inset 0 -3px 0 ' + n.color;
                } else {
                    btn.textContent = roles[i] || ('Voice ' + i);
                    btn.style.boxShadow = '';
                }
            } else {
                btn.style.display = 'none';
            }
        });
        this.renderMixer(activeIndices);
    }

    // Position names for the voices of a progression. Voices sit in fixed
    // slots (0 = bass, 6 = top, inner voices from 3 up; see AI_MEMORY.md),
    // so the slot number itself skips values and counts from the bottom.
    // Names count the voices actually present from the top down instead,
    // the way arrangers do (Drop 2 = the 2nd voice from the top):
    //   Jazz       Lead · Voice 2 · Voice 3 · … · Bass
    //   Classical  Soprano · Alto · Tenor · Bass (four-part writing)
    //   others     Top · Voice 2 · … · Bass
    _voiceRoleNames(activeIndices) {
        // The style of the question on screen (a path step carries its own),
        // else the style chosen in the sheet.
        let style = (window.cvChallenge && window.cvChallenge.style) || '';
        if (!style && !window.cvChallenge) {
            try {
                const sel = document.getElementById('style_menu');
                style = (sel && sel.value) || localStorage.getItem('cv_prog_style') || '';
            } catch (e) {}
        }
        // In the language of the Notazione setting, like the chord names.
        const it = this._italian();
        const upper = [...activeIndices].filter(i => i !== 0).sort((a, b) => b - a);
        const names = { 0: it ? 'Basso' : 'Bass' };
        if (style === 'Classical' && upper.length === 3) {
            (it ? ['Soprano', 'Contralto', 'Tenore'] : ['Soprano', 'Alto', 'Tenor']).forEach((n, k) => { names[upper[k]] = n; });
            return names;
        }
        upper.forEach((slot, k) => {
            names[slot] = k === 0 ? (style === 'Jazz' ? 'Lead' : (it ? 'Alta' : 'Top')) : (it ? 'Voce ' : 'Voice ') + (k + 1);
        });
        return names;
    }

    // The Timbre row on a path with the timbre ladder: the rungs of the
    // current step take the place of the preset buttons (which stay in the
    // row, hidden, and come back with ladder = null).
    //   ladder: { rungs: [{ name, desc }], current, passed: [bool], onPick(i) } | null
    renderTimbreLadder(ladder) {
        const frame = document.getElementById('voice_instruments_frame');
        if (!frame) return;
        frame.querySelectorAll('.rung-btn').forEach(b => b.remove());
        frame.classList.toggle('ladder-on', !!ladder);
        if (!ladder) return;
        ladder.rungs.forEach((r, i) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn preset-btn rung-btn' + (i === ladder.current ? ' active' : '') + (ladder.passed[i] ? ' passed' : '');
            const mark = document.createElement('span');
            mark.className = 'rung-mark';
            mark.textContent = ladder.passed[i] ? '✓' : String(i + 1);
            btn.append(mark, ' ' + r.name);
            btn.title = r.desc;
            btn.setAttribute('aria-pressed', i === ladder.current ? 'true' : 'false');
            btn.setAttribute('aria-label', 'Gradino ' + (i + 1) + ', ' + r.name + ': ' + r.desc + (ladder.passed[i] ? ' (superato)' : ''));
            btn.onclick = () => { if (i !== ladder.current) ladder.onPick(i); };
            frame.appendChild(btn);
        });
    }

    _italian() {
        try {
            const sel = document.getElementById('notation_menu');
            return ((sel && sel.value) || localStorage.getItem('cv_notation') || 'it') === 'it';
        } catch (e) { return true; }
    }

    // The instrument's name, as the mixer and the voice answers show it.
    _instrumentName(inst) {
        const IT = { contrabass: 'Contrabbasso', cello: 'Violoncello', bassoon: 'Fagotto', 'french-horn': 'Corno', violin: 'Violino',
            clarinet: 'Clarinetto', flute: 'Flauto', piano: 'Pianoforte', 'guitar-nylon': 'Chitarra', trumpet: 'Tromba',
            saxophone: 'Sassofono', organ: 'Organo', harp: 'Arpa', 'bass-electric': 'Basso elettrico' };
        const EN = { 'guitar-nylon': 'Nylon guitar', 'bass-electric': 'Electric bass', 'french-horn': 'French horn' };
        if (!inst) return '';
        return (this._italian() ? IT[inst] : EN[inst]) || inst.charAt(0).toUpperCase() + inst.slice(1);
    }

    // The answers of a "which voice?" question, keyed by option ("voice:4"):
    // the same name the Solo button has, plus the instrument when that tells
    // the voices apart (with one timbre for all, the name alone is left).
    voiceOptionLabels(challenge) {
        const eng = window.audioEngine;
        const slots = challenge.options.map(o => parseInt(String(o).split(':')[1], 10));
        const active = new Set([0, ...slots]);
        const roles = this._voiceRoleNames(active);
        const insts = slots.map(sl => (eng && eng.channels ? eng.channels[sl] : ''));
        const distinct = new Set(insts).size === insts.length;
        const out = {};
        slots.forEach((sl, k) => {
            out['voice:' + sl] = roles[sl] + (distinct && insts[k] ? '\n' + this._instrumentName(insts[k]) : '');
        });
        return out;
    }

    // One slider per voice for the current preset, top voice first, named
    // like the Solo buttons in a progression plus the instrument. Called
    // again when the voices in use or the instruments change. The gain is
    // read at every note, so a change is heard on the next PLAY.
    renderMixer(activeIndices) {
        const box = document.getElementById('mixer_rows');
        const eng = window.audioEngine;
        if (!box || !eng) return;
        if (activeIndices && activeIndices.size) this._mixerSlots = new Set(activeIndices);
        const slots = [...(this._mixerSlots || new Set([0, 3, 4, 6]))].sort((a, b) => b - a);
        const roles = this._voiceRoleNames(new Set(slots));
        // Rebuilt only when something it shows changed: this runs on every
        // new exercise, and must not yank a slider out from under a finger.
        const key = [eng.currentPreset, slots.join(','), slots.map(i => eng.channels[i]).join(','),
            slots.map(i => eng.getUserGain(i)).join(','), roles && Object.values(roles).join(',')].join('|');
        if (key === this._mixerKey) return;
        this._mixerKey = key;
        const presetEl = document.getElementById('mixer_preset');
        if (presetEl) presetEl.textContent = eng.currentPreset || '';
        const pretty = (inst) => this._instrumentName(inst);

        box.innerHTML = '';
        slots.forEach(slot => {
            const name = document.createElement('span');
            name.className = 'mixer-name';
            name.textContent = roles[slot] || ('Voice ' + slot);
            const small = document.createElement('small');
            small.textContent = ' · ' + pretty(eng.channels[slot]);
            name.appendChild(small);

            const slider = document.createElement('input');
            slider.type = 'range';
            slider.className = 'mixer-slider';
            slider.min = '0'; slider.max = '200'; slider.step = '5';
            slider.value = String(Math.round(eng.getUserGain(slot) * 100));
            slider.setAttribute('aria-label', 'Volume ' + name.textContent);

            const val = document.createElement('span');
            val.className = 'mixer-val';
            val.textContent = slider.value + '%';

            slider.oninput = () => {
                val.textContent = slider.value + '%';
                eng.setUserGain(slot, parseInt(slider.value, 10) / 100);
            };
            box.append(name, slider, val);
        });
    }

    resetSoloButtons() {
        document.querySelectorAll('#solo_buttons_frame .solo-btn').forEach(btn => {
            btn.style.display = 'none';
        });
    }

    _animateNotePulse(hb) {
        if (!this.canvas) return;
        const rct = this.canvas.getBoundingClientRect();
        // Project canvas logical coordinate space back to raw viewport DOM coordinates
        const domX = rct.left + (hb.x / this.logicW) * rct.width;
        const domY = rct.top + (hb.y / this.logicH) * rct.height;
        
        let ring = document.createElement('div');
        ring.className = 'note-pulse-ring';
        ring.style.left = domX + 'px';
        ring.style.top = domY + 'px';
        document.body.appendChild(ring);
        
        // Let CSS animation complete before purging
        setTimeout(() => { if (ring.parentNode) ring.remove(); }, 400);
    }

    _sizeCanvas() {
        const container = this.canvas.closest('.staff-frame');
        if (!container) return;
        let containerW = container.clientWidth - 8;
        let containerH = container.clientHeight - 8;
        const isLandscape = window.innerWidth > window.innerHeight;
        if (isLandscape && containerH < 100) {
            const middleFrame = container.closest('.middle-frame');
            if (middleFrame) {
                const rect = middleFrame.getBoundingClientRect();
                containerH = rect.height - 8;
                containerW = rect.width - 140 - 8;
            }
        }
        const targetRatio = this.logicW / this.logicH;
        let displayW, displayH;
        if (containerW / containerH > targetRatio) {
            displayH = containerH;
            displayW = Math.floor(containerH * targetRatio);
        } else {
            displayW = containerW;
            displayH = Math.floor(containerW / targetRatio);
        }
        this.canvas.style.width  = displayW + 'px';
        this.canvas.style.height = displayH + 'px';
        const ratio = window.devicePixelRatio || 1;
        const needW = Math.floor(this.logicW * ratio);
        const needH = Math.floor(this.logicH * ratio);
        if (this.canvas.width !== needW || this.canvas.height !== needH) {
            this.canvas.width  = needW;
            this.canvas.height = needH;
        }
    }

    // Staff colours come from CSS custom properties so the canvas follows the
    // selected theme (the canvas can't inherit CSS the way the DOM does).
    // Read once per draw rather than per note: getComputedStyle is not free.
    _readThemeColors() {
        const cs = getComputedStyle(document.documentElement);
        const pick = (name, fallback) => (cs.getPropertyValue(name).trim() || fallback);
        this.theme = {
            bg:         pick('--staff-bg', '#050814'),
            line:       pick('--staff-line', '#8A9FCF'),
            keysig:     pick('--staff-keysig', '#B0C8EF'),
            ledger:     pick('--staff-ledger', '#A5BAE6'),
            noteStroke: pick('--staff-note-stroke', '#010205'),
            gloss:      pick('--staff-gloss', '#FFFFFF'),
            accidental: pick('--staff-accidental', '#FFFFFF'),
            glow:       pick('--staff-glow', '#FFFFFF')
        };
        return this.theme;
    }

    // ── Draw the clef + staff lines, return x where key sig / notes begin ──
    drawEmptyStaff(keySig) {
        this._sizeCanvas();
        const ratio = window.devicePixelRatio || 1;
        this.ctx.setTransform(1, 0, 0, 1, 0, 0);
        this.ctx.scale(ratio, ratio);
        const w = this.logicW;
        const h = this.logicH;
        this.ctx.clearRect(0, 0, w, h);
        const th = this._readThemeColors();
        this.ctx.fillStyle = th.bg;
        this.ctx.fillRect(0, 0, w, h);
        this.ctx.strokeStyle = th.line;
        this.ctx.lineWidth = 1;
        this.ctx.fillStyle = th.line;
        this.ctx.textAlign = "left";
        this.ctx.textBaseline = "alphabetic";
        // Treble staff lines (Shifted +20px down)
        [59, 93, 127, 161, 195].forEach(y => {
            this.ctx.beginPath(); this.ctx.moveTo(30, y); this.ctx.lineTo(w - 30, y); this.ctx.stroke();
        });
        this.ctx.font = "normal 140px serif";
        this.ctx.fillText("𝄞", 30, 189);
        // Bass staff lines (Shifted +20px down)
        [263, 297, 331, 365, 399].forEach(y => {
            this.ctx.beginPath(); this.ctx.moveTo(30, y); this.ctx.lineTo(w - 30, y); this.ctx.stroke();
        });
        this.ctx.font = "normal 110px serif";
        this.ctx.fillText("𝄢", 30, 377);
        // Bracket
        this.ctx.lineWidth = 2;
        this.ctx.beginPath(); this.ctx.moveTo(30, 59); this.ctx.lineTo(30, 399); this.ctx.stroke();

        // Draw key signature if provided
        let noteStartX = 110; // default x after clef
        if (keySig && (keySig.sharps.length > 0 || keySig.flats.length > 0)) {
            noteStartX = this._drawKeySignature(keySig);
        }
        return noteStartX;
    }

    // ── Render key signature accidentals, return x after key sig ──
    _drawKeySignature(keySig) {
        const isSharp = keySig.sharps.length > 0;
        const acc = isSharp ? keySig.sharps : keySig.flats;
        const symbol = isSharp ? '♯' : '♭';
        const trebleSteps = isSharp ? TREBLE_SHARP_STEPS : TREBLE_FLAT_STEPS;
        const bassSteps   = isSharp ? BASS_SHARP_STEPS : BASS_FLAT_STEPS;

        this.ctx.fillStyle = (this.theme || this._readThemeColors()).keysig;
        this.ctx.font = "bold 26px Arial";

        let x = 112; // start x after clef

        acc.forEach(letter => {
            // Treble clef note position
            const tStep = trebleSteps[letter];
            if (tStep !== undefined) {
                const ty = 195 - (tStep - 30) * 17;
                this.ctx.fillText(symbol, x, ty + 9);
            }
            // Bass clef note position
            const bStep = bassSteps[letter];
            if (bStep !== undefined) {
                const by = 263 - (bStep - 26) * 17;
                this.ctx.fillText(symbol, x, by + 9);
            }
            x += 16;
        });

        return x + 10; // x where notes begin
    }

    // ── Main draw function ──────────────────────────────────────────────────────
    // keyContext: { root: 'Bb', isMajor: true } in Progression mode, null otherwise
    drawPitches(chords, keyContext) {
        window.lastChords = chords;
        window.lastKeyContext = keyContext || null;
        window.noteHitboxes = [];
        if (!window.activeGlows) window.activeGlows = new Set();

        // Compute key signature
        const keySig = keyContext
            ? getKeySignatureForContext(keyContext.root, keyContext.isMajor)
            : null;

        const noteStartX = this.drawEmptyStaff(keySig);
        // drawEmptyStaff has just refreshed this.theme for the current theme.
        const th = this.theme;

        if (!chords || chords.length === 0) return;
        // Listening comes first: the notes are drawn once the question has
        // been answered (or the student asked to see them). The chords stay in
        // window.lastChords, so the next redraw shows them.
        if (this.notesHidden()) return;

        const w = 600;
        const staffEnd = w - 30;
        const availW = staffEnd - noteStartX;
        // One chord per measure, as in any written chord progression. The
        // barlines matter for reading the accidentals: an accidental holds
        // until the next barline, so without them every ♮ after a chromatic
        // chord looked like it cancelled the previous chord's note.
        const measureW = availW / chords.length;

        const layouts = chords.map(chordList => this._layoutChord(chordList, keySig));

        // Barlines through the whole grand staff, then a final barline.
        this.ctx.strokeStyle = th.line;
        this.ctx.lineWidth = 1.5;
        for (let i = 1; i < chords.length; i++) {
            const bx = Math.round(noteStartX + measureW * i) + 0.5;
            this.ctx.beginPath(); this.ctx.moveTo(bx, 59); this.ctx.lineTo(bx, 399); this.ctx.stroke();
        }
        this.ctx.lineWidth = 1.5;
        this.ctx.beginPath(); this.ctx.moveTo(staffEnd - 7, 59); this.ctx.lineTo(staffEnd - 7, 399); this.ctx.stroke();
        this.ctx.fillStyle = th.line;
        this.ctx.fillRect(staffEnd - 4, 59, 4, 340);

        chords.forEach((chordList, i) => {
            const lay = layouts[i];
            // Centre the chord's full width (accidentals + noteheads) in its
            // measure; the last measure leaves room for the final barline.
            const mStart = noteStartX + measureW * i;
            const mWidth = measureW - (i === chords.length - 1 ? 8 : 0);
            const xBase = mStart + (mWidth - (lay.left + lay.right)) / 2 + lay.left;

            chordList.forEach((n, k) => {
                let j = n.voiceIdx;
                let y = lay.y[k];
                // Seconds can't share a column: the upper note moves right.
                let x = xBase + (lay.shift[k] ? 21 : 0);

                // Ledger lines
                this.ctx.strokeStyle = th.ledger;
                this.ctx.lineWidth = 2;
                if (j === 0) {
                    if (y >= 433) for (let ly = 433; ly <= y+5; ly += 34) { this.ctx.beginPath(); this.ctx.moveTo(x-8,ly); this.ctx.lineTo(x+28,ly); this.ctx.stroke(); }
                    if (y <= 229) for (let ly = 229; ly >= y-5; ly -= 34) { this.ctx.beginPath(); this.ctx.moveTo(x-8,ly); this.ctx.lineTo(x+28,ly); this.ctx.stroke(); }
                } else {
                    if (y >= 229) for (let ly = 229; ly <= y+5; ly += 34) { this.ctx.beginPath(); this.ctx.moveTo(x-8,ly); this.ctx.lineTo(x+28,ly); this.ctx.stroke(); }
                    if (y <= 25)  for (let ly = 25;  ly >= y-5; ly -= 34) { this.ctx.beginPath(); this.ctx.moveTo(x-8,ly); this.ctx.lineTo(x+28,ly); this.ctx.stroke(); }
                }

                // Note head
                this.ctx.fillStyle = n.color;
                this.ctx.beginPath();
                this.ctx.ellipse(x + 10, y, 11, 9, 0, 0, 2 * Math.PI);
                if (window.activeGlows.has(j + "-" + i)) {
                    this.ctx.shadowColor = th.glow;
                    this.ctx.shadowBlur = 18;
                    this.ctx.strokeStyle = th.glow;
                    this.ctx.lineWidth = 2;
                } else {
                    this.ctx.shadowBlur = 0;
                    this.ctx.strokeStyle = th.noteStroke;
                    this.ctx.lineWidth = 1;
                }
                this.ctx.fill();
                this.ctx.stroke();
                this.ctx.shadowBlur = 0;

                // Gloss
                this.ctx.fillStyle = th.gloss;
                this.ctx.beginPath();
                this.ctx.ellipse(x + 5, y - 2, 4, 3, 0, 0, 2 * Math.PI);
                this.ctx.fill();

                // Hitbox
                window.noteHitboxes.push({ x: x+10, y, freq: n.frequency, voiceIdx: n.voiceIdx, chordIdx: i, color: n.color });

                // Accidental — suppress if covered by key signature. Always
                // left of the chord (not of a shifted notehead), in the column
                // _layoutChord assigned so close accidentals don't collide.
                const accSymbol = lay.acc[k];
                if (accSymbol) {
                    this.ctx.fillStyle = th.accidental;
                    this.ctx.font = this.accFont;
                    this.ctx.textAlign = 'right';
                    this.ctx.fillText(accSymbol, xBase + lay.accRight[lay.col[k]], y + 8);
                    this.ctx.textAlign = 'left';
                }
            });
        });
    }

    // Engraving layout for one chord, per staff (bass = voice 0, treble = the
    // rest): which noteheads sit right of the column because they form a
    // second with the note below, and which column each accidental takes.
    // Returns per-note arrays plus the chord's extent left/right of xBase.
    _layoutChord(chordList, keySig) {
        const n = chordList.length;
        const y = new Array(n), shift = new Array(n).fill(false);
        const acc = new Array(n).fill(''), col = new Array(n).fill(0);
        const staves = [[], []];
        chordList.forEach((note, k) => {
            const bass = note.voiceIdx === 0;
            y[k] = bass ? (263 - (note.step - 26) * 17) : (195 - (note.step - 30) * 17);
            acc[k] = shouldShowAccidental(note.accidental, note.name ? note.name[0] : '', keySig) || '';
            staves[bass ? 0 : 1].push(k);
        });
        let maxCol = -1, anyShift = false;
        staves.forEach(idxs => {
            // Noteheads, bottom-up: a note a step (or unison) above an
            // unshifted note goes to the right; a cluster alternates.
            const up = idxs.slice().sort((a, b) => chordList[a].step - chordList[b].step);
            for (let m = 1; m < up.length; m++) {
                const d = chordList[up[m]].step - chordList[up[m - 1]].step;
                if (d <= 1 && !shift[up[m - 1]]) { shift[up[m]] = true; anyShift = true; }
            }
            // Accidentals, top-down: each takes the nearest column with no
            // accidental in it closer than ACC_MIN_STEPS.
            const cols = [];
            up.slice().reverse().filter(k => acc[k]).forEach(k => {
                let c = 0;
                while (cols[c] && cols[c].some(o => Math.abs(chordList[o].step - chordList[k].step) < ACC_MIN_STEPS)) c++;
                (cols[c] = cols[c] || []).push(k);
                col[k] = c;
                maxCol = Math.max(maxCol, c);
            });
        });
        // Each column as wide as its widest accidental; accRight[c] is the
        // column's right edge, relative to the chord's notehead column.
        this.ctx.font = this.accFont;
        const colW = new Array(maxCol + 1).fill(0);
        acc.forEach((a, k) => { if (a) colW[col[k]] = Math.max(colW[col[k]], this.ctx.measureText(a).width); });
        const accRight = [];
        for (let c = 0; c <= maxCol; c++) accRight[c] = c === 0 ? -ACC_GAP : accRight[c - 1] - colW[c - 1] - ACC_COL_GAP;
        return {
            y, shift, acc, col, accRight,
            left: maxCol < 0 ? 10 : -(accRight[maxCol] - colW[maxCol]) + 2,
            right: anyShift ? 45 : 24
        };
    }

    // True while the question on screen has not been answered: the staff
    // stays empty and the Solo buttons are named by position.
    notesHidden() {
        const ch = window.cvChallenge;
        return !!ch && !ch.notesVisible;
    }

    // The card over the empty staff: what is being asked, and the button
    // that shows the notes as a declared help. Gone once the notes are out.
    updateVeil() {
        const ch = window.cvChallenge;
        // Nothing plays on its own: while a question waits to be heard, START
        // pulses (css: .cta-pulse) so it is clear what to tap first.
        const play = document.getElementById('play_btn');
        if (play) play.classList.toggle('cta-pulse', !!ch && !ch.played);
        const veil = document.getElementById('staff_veil');
        if (!veil) return;
        const hidden = this.notesHidden();
        veil.hidden = !hidden;
        if (!hidden) return;
        const prompt = document.getElementById('veil_prompt');
        if (prompt) prompt.textContent = ch.prompt || 'Ascolta';
        const sub = document.getElementById('veil_sub');
        if (sub) {
            const label = play ? play.textContent.replace(/[^A-Za-zÀ-ÿ ]/g, '').trim() : 'START';
            sub.textContent = ch.played ? 'Ascolta: le note compaiono dopo la risposta.'
                : 'Tocca ' + (label || 'START') + ' per ascoltare. Riascolta quanto vuoi: non c\'è un tempo limite.';
        }
        const btn = document.getElementById('show_notes_btn');
        if (btn) btn.hidden = !ch.played;
        const note = document.getElementById('veil_help_note');
        if (note) {
            note.hidden = !ch.played;
            note.textContent = ch.unitId ? 'È un aiuto: la risposta non conta per la tappa.' : 'È un aiuto: la risposta non conta nei progressi.';
        }
    }

    setInsight(text) {
        const el = document.getElementById("insight_label");
        if (el) el.innerText = text;
    }

    highlight(voiceIdx, freq, durationMs, chordIdx = null) {
        if (this.notesHidden()) {
            // No notehead to light: the voice's Solo button glows instead,
            // so the eye still learns which voice is which.
            const b = document.querySelectorAll('#solo_buttons_frame .solo-btn')[voiceIdx];
            if (b) {
                b.classList.add('flash-active');
                setTimeout(() => b.classList.remove('flash-active'), Math.min(durationMs || 300, 600));
            }
            return;
        }
        if (!window.noteHitboxes) return;
        if (!window.activeGlows) window.activeGlows = new Set();
        let hits = window.noteHitboxes.filter(h => {
            let matchFreq = h.voiceIdx === voiceIdx && Math.abs(h.freq - freq) < 2;
            if (chordIdx !== null && chordIdx !== undefined) return matchFreq && h.chordIdx === chordIdx;
            return matchFreq;
        });
        let keys = [];
        hits.forEach(h => {
            let key = h.voiceIdx + "-" + h.chordIdx;
            window.activeGlows.add(key);
            keys.push(key);
        });
        this.drawPitches(window.lastChords, window.lastKeyContext);
        setTimeout(() => {
            if (window.activeGlows) {
                keys.forEach(k => window.activeGlows.delete(k));
                this.drawPitches(window.lastChords, window.lastKeyContext);
            }
        }, durationMs);
    }
}
