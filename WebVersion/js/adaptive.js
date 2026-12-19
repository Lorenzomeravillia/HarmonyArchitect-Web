// Smart Practice: spaced repetition of the chord qualities, progressions
// and keys a student gets wrong.
//
// The schedule lives on the device (localStorage), so it works offline, for
// anonymous users and whatever state the database is in. The cloud copy in
// cv.weak_spots is only a mirror for the teacher dashboard: nothing here
// reads it back. (Reading it back is how the old version picked questions,
// and it never ran: the on/off flag it checked was never written, and the
// rows it would have read stored "m" for maj7, m7 and m7b5 alike.)
(function() {
    const ADAPTIVE_ENABLED_KEY = 'cv_adaptive_enabled';
    const STORE_KEY = 'cv_srs_v1';
    const RETRY_MS = 90 * 1000;     // a miss comes back later in the same session
    const DAY_MS = 24 * 60 * 60 * 1000;
    const RECENT = 10;              // error rate is measured on the last 10 answers

    const qualityKey = (q) => (q === '' || q == null ? 'M' : q);
    const qualityFromKey = (k) => (k === 'M' ? '' : k);

    class AdaptiveEngine {

        // On unless the student turned it off: the menu has always shown ON.
        get isEnabled() {
            try { return localStorage.getItem(ADAPTIVE_ENABLED_KEY) !== 'false'; } catch (e) { return true; }
        }

        set isEnabled(val) {
            try { localStorage.setItem(ADAPTIVE_ENABLED_KEY, val ? 'true' : 'false'); } catch (e) {}
        }

        // ============================================
        // Local schedule (SM-2, simplified)
        // ============================================

        _load() {
            try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch (e) { return {}; }
        }
        _save(store) {
            try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) {}
        }
        static errorRate(item) {
            const r = item.recent || '';
            if (!r.length) return 0;
            return r.split('').filter(c => c === '0').length / r.length;
        }

        // What a result says about the student, as [dimension, value] pairs.
        // meta comes from the question itself (main.js), never from parsing
        // the chord symbol back: { mode, quality, root, key, progression }.
        _dimensions(meta) {
            if (!meta) return [];
            if (meta.mode === 'single') return [['quality', qualityKey(meta.quality)], ['root', meta.root]];
            if (meta.mode === 'progression') return [['progression', meta.progression], ['key', meta.key]];
            // Which voice the student misses, among how many: "3:v2" is the
            // middle voice of three. The root is not recorded: it says
            // nothing about hearing a voice.
            if (meta.mode === 'voice') return [['voice', meta.set + ':' + meta.voice]];
            return [];
        }

        // Records one answer. Synchronous for the local schedule; the cloud
        // mirror runs in the background and may silently fail.
        recordResult(meta, answerGiven, isCorrect, now = Date.now()) {
            const store = this._load();
            for (const [dim, value] of this._dimensions(meta)) {
                if (value == null || value === '') continue;
                const id = dim + '|' + value;
                const it = store[id] || { dim, value, n: 0, ok: 0, recent: '', ease: 2.5, ivl: 0, due: now };
                it.n += 1;
                if (isCorrect) it.ok += 1;
                it.recent = (it.recent + (isCorrect ? '1' : '0')).slice(-RECENT);
                if (isCorrect) {
                    it.ivl = it.ivl === 0 ? 1 : Math.min(60, it.ivl * it.ease);
                    it.ease = Math.min(3.0, it.ease + 0.1);
                    it.due = now + it.ivl * DAY_MS;
                } else {
                    it.ease = Math.max(1.3, it.ease - 0.2);
                    it.ivl = 0;
                    it.due = now + RETRY_MS;
                }
                it.last = now;
                store[id] = it;
            }
            this._save(store);
            this._mirrorToCloud(meta, answerGiven, isCorrect);
        }

        // ============================================
        // Selection
        // ============================================

        // ctx says what this question may ask, so nothing outside the current
        // level or style can be forced, whatever is stored:
        //   { mode: 'single', qualities: ['', 'm', ...], roots: [...], rootPinned }
        //   { mode: 'progression', progressions: ['I – V', ...], roots: [...], rootPinned }
        //   { mode: 'voice', voices: ['3b:v1', '3b:v2', '3b:v3'] }  (set key : voice, see exercises/voice.js)
        // Returns { forceQuality } | { forceProgression } | { forceRoot } | { forceVoice } | null.
        selectNextChallengeOverrides(ctx, { now = Date.now(), rng = Math.random } = {}) {
            if (!this.isEnabled || !ctx) return null;
            const valid = this._validItems(ctx);
            if (!valid.length) return null;

            const roll = rng();
            if (roll < 0.6) {
                // Practise the weakest item that is due.
                const due = valid
                    .filter(it => it.due <= now && AdaptiveEngine.errorRate(it) > 0)
                    .sort((a, b) => AdaptiveEngine.errorRate(b) - AdaptiveEngine.errorRate(a) || a.due - b.due);
                return due.length ? this._override(due[0]) : null;
            }
            if (roll < 0.9) return null; // the level as it comes
            // Now and then, check something that is going well.
            const strong = valid.filter(it => it.n >= 5 && AdaptiveEngine.errorRate(it) <= 0.2);
            return strong.length ? this._override(strong[Math.floor(rng() * strong.length)]) : null;
        }

        _validItems(ctx) {
            const store = this._load();
            const roots = ctx.rootPinned ? [] : (ctx.roots || []);
            return Object.values(store).filter(it => {
                if (ctx.mode === 'single') {
                    if (it.dim === 'quality') return (ctx.qualities || []).map(qualityKey).includes(it.value);
                    if (it.dim === 'root') return roots.includes(it.value);
                } else if (ctx.mode === 'progression') {
                    if (it.dim === 'progression') return (ctx.progressions || []).includes(it.value);
                    if (it.dim === 'key') return roots.includes(it.value);
                } else if (ctx.mode === 'voice') {
                    if (it.dim === 'voice') return (ctx.voices || []).includes(it.value);
                }
                return false;
            });
        }

        _override(it) {
            if (it.dim === 'quality') return { forceQuality: qualityFromKey(it.value) };
            if (it.dim === 'progression') return { forceProgression: it.value };
            if (it.dim === 'voice') return { forceVoice: it.value.split(':')[1] };
            return { forceRoot: it.value };
        }

        // ============================================
        // Cloud mirror (teacher dashboard)
        // ============================================
        // Same dimension names the dashboard has always read; the values are
        // now the real ones (maj7 is "maj7", not "m").

        _mirrorToCloud(meta, answerGiven, isCorrect) {
            const db = window.dbClient;
            if (!db || !db.isReady || !meta) return;
            const userId = db.getUserId();
            if (!userId) return;
            const dims = [];
            if (meta.mode === 'single') {
                const q = qualityKey(meta.quality);
                dims.push({ dimension: 'quality', value: q }, { dimension: 'root', value: meta.root });
                if (!isCorrect && answerGiven) {
                    const m = String(answerGiven).match(/^[A-G][b#]?(.*)$/);
                    if (m) dims.push({ dimension: 'interval_confusion', value: q + '_vs_' + qualityKey(m[1]) });
                }
            } else if (meta.mode === 'progression') {
                dims.push({ dimension: 'progression', value: meta.progression }, { dimension: 'root', value: meta.root });
            }
            (async () => {
                for (const dim of dims) await this.upsertWeakSpot(userId, dim, isCorrect);
            })();
        }

        async upsertWeakSpot(userId, dim, isCorrect) {
            try {
                const supabase = window.dbClient.client;
                if (!supabase) return;

                // Grab existing directly from DB to calculate SM-2 factors
                let { data: existing, error } = await supabase.schema('cv')
                    .from('weak_spots')
                    .select('*')
                    .eq('user_id', userId)
                    .eq('dimension', dim.dimension)
                    .eq('value', dim.value)
                    .single();

                if (existing) {
                    const newAttempts = existing.total_attempts + 1;
                    const newCorrect = existing.correct_count + (isCorrect ? 1 : 0);
                    const newErrorRate = 1 - (newCorrect / newAttempts);
                    
                    let newInterval, newEase;
                    if (isCorrect) {
                        newEase = Math.min(existing.ease_factor + 0.1, 3.0);
                        newInterval = existing.interval_days * newEase;
                    } else {
                        newEase = Math.max(existing.ease_factor - 0.2, 1.3);
                        newInterval = 1; // reset a domani
                    }
                    
                    const nextReview = new Date();
                    nextReview.setDate(nextReview.getDate() + newInterval);
                    
                    await window.dbClient.safeWrite('weak_spots', 'upsert', {
                        id: existing.id,
                        user_id: userId,
                        dimension: dim.dimension,
                        value: dim.value,
                        total_attempts: newAttempts,
                        correct_count: newCorrect,
                        error_rate: newErrorRate,
                        ease_factor: newEase,
                        interval_days: newInterval,
                        next_review_at: nextReview.toISOString(),
                        last_seen_at: new Date().toISOString()
                    });
                } else {
                    const nextReview = new Date();
                    nextReview.setDate(nextReview.getDate() + 1);
                    
                    await window.dbClient.safeWrite('weak_spots', 'insert', {
                        user_id: userId,
                        dimension: dim.dimension,
                        value: dim.value,
                        total_attempts: 1,
                        correct_count: isCorrect ? 1 : 0,
                        error_rate: isCorrect ? 0 : 1,
                        next_review_at: nextReview.toISOString(),
                        last_seen_at: new Date().toISOString()
                    });
                }
            } catch (err) {
                console.warn("Failed syncing weak_spot live (will fall back offline mode context later)", err);
                // Can't effectively safely offline queue SM-2 calculation without holding states, so we swallow error gently.
            }
        }
    }

    window.adaptiveEngine = new AdaptiveEngine();
    window.AdaptiveEngine = AdaptiveEngine;
})();
