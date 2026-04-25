/* ============================================
 * store.js —— localStorage 数据访问层（命名空间：window.Store）
 *
 * 数据模型概览：
 *   profile:    { name, avatar, age, gender, allergy, emergencyContact }
 *   diseases:   [{ id, name, since, note }]
 *   consults:   [{ id, date, hospital, doctor, diseaseId, summary, prescription }]
 *   medicines:  [{ id, name, spec, stock, unit, lowStockAlert, source, note }]
 *   plans:      [{ id, medicineId, dose, times[HH:mm], frequency, startDate, endDate, note, active }]
 *   intakes:    [{ id, planId, dateStr, time, status:'taken'|'skipped', timestamp }]
 *   revisits:   [{ id, date, hospital, department, doctor, note, status:'pending'|'done'|'missed' }]
 *   notes:      [{ id, type:'bp'|'bs'|'weight'|'custom', date, valueA, valueB, note, customLabel? }]
 *   settings:   { notifyEnabled, theme }
 *
 * 触发事件：window 上 'store:change'（detail.key），'store:reset'
 * ============================================ */
(function () {
  'use strict';

  const NS = 'mh_';
  const KEYS = {
    PROFILE:   NS + 'profile',
    DISEASES:  NS + 'diseases',
    CONSULTS:  NS + 'consults',
    MEDS:      NS + 'medicines',
    PLANS:     NS + 'plans',
    INTAKES:   NS + 'intakes',
    REVISITS:  NS + 'revisits',
    NOTES:     NS + 'notes',
    SETTINGS:  NS + 'settings',
    SEEDED:    NS + 'seeded_v1',
  };

  function read(key, def) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : def;
    } catch (e) { return def; }
  }
  function write(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
      window.dispatchEvent(new CustomEvent('store:change', { detail: { key } }));
      return true;
    } catch (e) {
      console.warn('[Store] write fail', key, e);
      if (window.UI) UI.toast('数据保存失败：浏览器存储已满', 'error');
      return false;
    }
  }

  const Store = {
    KEYS,

    /* —— 通用 list CRUD —— */
    _list(key) { return read(key, []); },
    _save(key, list) { return write(key, list); },
    _add(key, item) {
      const list = read(key, []);
      list.push(item);
      write(key, list);
      return item;
    },
    _update(key, id, patch) {
      const list = read(key, []);
      const i = list.findIndex(x => x.id === id);
      if (i < 0) return null;
      list[i] = { ...list[i], ...patch };
      write(key, list);
      return list[i];
    },
    _remove(key, id) {
      const list = read(key, []).filter(x => x.id !== id);
      write(key, list);
    },

    /* —— Profile —— */
    getProfile() {
      return read(KEYS.PROFILE, {
        name: '', avatar: '👵', age: '', gender: '', allergy: '', emergencyContact: ''
      });
    },
    saveProfile(p) { write(KEYS.PROFILE, p); },

    /* —— Diseases —— */
    listDiseases()      { return this._list(KEYS.DISEASES); },
    addDisease(d)       { return this._add(KEYS.DISEASES, d); },
    updateDisease(id,p) { return this._update(KEYS.DISEASES, id, p); },
    removeDisease(id)   { this._remove(KEYS.DISEASES, id); },

    /* —— Consults —— */
    listConsults()      { return this._list(KEYS.CONSULTS).sort((a,b)=> (b.date||'').localeCompare(a.date||'')); },
    addConsult(c)       { return this._add(KEYS.CONSULTS, c); },
    updateConsult(id,p) { return this._update(KEYS.CONSULTS, id, p); },
    removeConsult(id)   { this._remove(KEYS.CONSULTS, id); },

    /* —— Medicines —— */
    listMedicines()      { return this._list(KEYS.MEDS); },
    getMedicine(id)      { return this.listMedicines().find(m => m.id === id); },
    addMedicine(m)       { return this._add(KEYS.MEDS, m); },
    updateMedicine(id,p) { return this._update(KEYS.MEDS, id, p); },
    removeMedicine(id) {
      this._remove(KEYS.MEDS, id);
      // 联动：删除相关计划
      const plans = this._list(KEYS.PLANS).filter(p => p.medicineId !== id);
      write(KEYS.PLANS, plans);
    },
    /** 库存增减（用于打卡扣库存 / 购药补库存） */
    adjustStock(medId, delta) {
      const med = this.getMedicine(medId);
      if (!med) return null;
      const newStock = Math.max(0, U.toNum(med.stock, 0) + delta);
      return this._update(KEYS.MEDS, medId, { stock: newStock });
    },

    /* —— Plans —— */
    listPlans(activeOnly = false) {
      const list = this._list(KEYS.PLANS);
      return activeOnly ? list.filter(p => p.active !== false) : list;
    },
    getPlan(id) { return this.listPlans().find(p => p.id === id); },
    addPlan(p)        { return this._add(KEYS.PLANS, p); },
    updatePlan(id,patch){ return this._update(KEYS.PLANS, id, patch); },
    removePlan(id)    { this._remove(KEYS.PLANS, id); },

    /* —— Intakes —— */
    listIntakes()       { return this._list(KEYS.INTAKES); },
    isTaken(planId, dateStr, hhmm) {
      return this.listIntakes().some(r =>
        r.planId === planId && r.dateStr === dateStr && r.time === hhmm && r.status === 'taken'
      );
    },
    /**
     * 标记一次服药记录。
     *  - 'taken'   首次标记成功会自动扣减药品库存
     *  - 'skipped' 仅记录，不扣库存；若之前是 taken 切换到 skipped 会回退库存
     *  - 重复点击同一状态视为撤销，回到未记录
     */
    toggleIntake(planId, dateStr, hhmm, nextStatus) {
      const list = this.listIntakes();
      const exist = list.find(r => r.planId === planId && r.dateStr === dateStr && r.time === hhmm);
      const plan = this.getPlan(planId);

      if (exist) {
        if (exist.status === nextStatus) {
          // 撤销
          if (exist.status === 'taken' && plan) this.adjustStock(plan.medicineId, +1);
          this._remove(KEYS.INTAKES, exist.id);
          return null;
        } else {
          // 切换状态
          if (exist.status === 'taken' && nextStatus === 'skipped' && plan) this.adjustStock(plan.medicineId, +1);
          if (exist.status === 'skipped' && nextStatus === 'taken'  && plan) this.adjustStock(plan.medicineId, -1);
          return this._update(KEYS.INTAKES, exist.id, { status: nextStatus, timestamp: Date.now() });
        }
      } else {
        if (nextStatus === 'taken' && plan) this.adjustStock(plan.medicineId, -1);
        return this._add(KEYS.INTAKES, {
          id: U.uid('intake'), planId, dateStr, time: hhmm, status: nextStatus, timestamp: Date.now()
        });
      }
    },
    getIntakeStatus(planId, dateStr, hhmm) {
      const r = this.listIntakes().find(x =>
        x.planId === planId && x.dateStr === dateStr && x.time === hhmm
      );
      return r ? r.status : null; // null | 'taken' | 'skipped'
    },

    /* —— Revisits —— */
    listRevisits() {
      return this._list(KEYS.REVISITS).sort((a,b)=> (a.date||'').localeCompare(b.date||''));
    },
    addRevisit(r)        { return this._add(KEYS.REVISITS, r); },
    updateRevisit(id,p)  { return this._update(KEYS.REVISITS, id, p); },
    removeRevisit(id)    { this._remove(KEYS.REVISITS, id); },

    /* —— Notes —— */
    listNotes()          { return this._list(KEYS.NOTES).sort((a,b)=> (b.date||'').localeCompare(a.date||'')); },
    listNotesByType(type, days = 30) {
      const start = U.fmtDate(U.addDays(new Date(), -(days - 1)));
      return this.listNotes()
        .filter(n => n.type === type && (n.date || '') >= start)
        .sort((a,b)=> (a.date||'').localeCompare(b.date||''));
    },
    addNote(n)           { return this._add(KEYS.NOTES, n); },
    updateNote(id,p)     { return this._update(KEYS.NOTES, id, p); },
    removeNote(id)       { this._remove(KEYS.NOTES, id); },

    /* —— Settings —— */
    getSettings() {
      return read(KEYS.SETTINGS, { notifyEnabled: false, theme: 'green' });
    },
    saveSettings(s) {
      write(KEYS.SETTINGS, { ...this.getSettings(), ...s });
    },

    /* ========== 业务聚合 ========== */

    /**
     * 今日服药时间线
     * @returns Array<{ planId, medicineId, medName, dose, time, status:null|'taken'|'skipped', past:boolean, note }>
     */
    todayTimeline() {
      const todayStr = U.fmtDate(new Date());
      const meds = this.listMedicines();
      const plans = this.listPlans(true);
      const out = [];
      plans.forEach(p => {
        // startDate / endDate 范围过滤
        if (p.startDate && todayStr < p.startDate) return;
        if (p.endDate && todayStr > p.endDate) return;
        const med = meds.find(m => m.id === p.medicineId);
        if (!med) return;
        (p.times || []).forEach(t => {
          out.push({
            planId: p.id,
            medicineId: med.id,
            medName: med.name,
            spec: med.spec,
            dose: p.dose,
            time: t,
            note: p.note || '',
            past: U.hhmmPast(t),
            status: this.getIntakeStatus(p.id, todayStr, t),
          });
        });
      });
      return out.sort((a, b) => a.time.localeCompare(b.time));
    },

    /** 今日服药完成进度 */
    todayProgress() {
      const tl = this.todayTimeline();
      const total = tl.length;
      const taken = tl.filter(x => x.status === 'taken').length;
      const skipped = tl.filter(x => x.status === 'skipped').length;
      const pending = total - taken - skipped;
      return { total, taken, skipped, pending, percent: U.pct(taken, total) };
    },

    /** 即将复诊（pending 中按日期升序，可指定天数窗口） */
    upcomingRevisits(daysWindow = 30) {
      const today = U.startOfToday();
      return this.listRevisits().filter(r => {
        if (r.status === 'done') return false;
        const d = U.diffDays(r.date, today);
        return d >= -3 && d <= daysWindow; // 包含轻微逾期 3 天
      });
    },

    /** 库存预警的药品 */
    lowStockMedicines() {
      return this.listMedicines().filter(m => {
        const stock = U.toNum(m.stock, 0);
        const low = U.toNum(m.lowStockAlert, 0) || 7;
        return stock <= low;
      });
    },

    /** 最近 N 天连续服药打卡天数 */
    streakDays() {
      const intakes = this.listIntakes();
      const set = new Set(intakes.filter(r => r.status === 'taken').map(r => r.dateStr));
      let streak = 0;
      for (let i = 0; i < 365; i++) {
        const d = U.fmtDate(U.addDays(new Date(), -i));
        if (set.has(d)) streak++;
        else if (i === 0) continue; // 今日还没打卡不打断
        else break;
      }
      return streak;
    },

    /* ========== 导入 / 导出 / 重置 ========== */

    exportAll() {
      const data = { _meta: { exportedAt: new Date().toISOString(), version: 1 } };
      Object.entries(KEYS).forEach(([name, k]) => { data[name] = read(k, null); });
      return data;
    },
    importAll(data) {
      if (!data || typeof data !== 'object') throw new Error('数据格式错误');
      Object.entries(KEYS).forEach(([name, k]) => {
        if (data[name] != null) write(k, data[name]);
      });
    },
    resetAll() {
      Object.values(KEYS).forEach(k => localStorage.removeItem(k));
      window.dispatchEvent(new CustomEvent('store:reset'));
    },

    /* ========== 首次访问示例数据 ========== */

    seedIfNeeded() {
      if (read(KEYS.SEEDED, false)) return;

      const today = U.fmtDate(new Date());
      const inDays = (n) => U.fmtDate(U.addDays(new Date(), n));

      write(KEYS.PROFILE, {
        name: '王奶奶', avatar: '👵', age: '68', gender: '女',
        allergy: '青霉素过敏', emergencyContact: '女儿：138****6688'
      });

      const dHTN = { id: U.uid('dis'), name: '高血压',     since: '2018-03', note: '原发性高血压 II 级' };
      const dDM  = { id: U.uid('dis'), name: '2型糖尿病', since: '2020-09', note: '空腹血糖偏高' };
      write(KEYS.DISEASES, [dHTN, dDM]);

      const m1 = { id: U.uid('med'), name: '苯磺酸氨氯地平片', spec: '5mg/片',  stock: 14, unit: '片', lowStockAlert: 7,  source: '社区医院',     note: '降压药' };
      const m2 = { id: U.uid('med'), name: '二甲双胍缓释片',   spec: '0.5g/片', stock: 22, unit: '片', lowStockAlert: 10, source: '互联网医院',   note: '降糖' };
      const m3 = { id: U.uid('med'), name: '阿司匹林肠溶片',   spec: '100mg/片',stock: 5,  unit: '片', lowStockAlert: 7,  source: '社区医院',     note: '抗凝' };
      write(KEYS.MEDS, [m1, m2, m3]);

      write(KEYS.PLANS, [
        { id: U.uid('plan'), medicineId: m1.id, dose: '1片', times: ['08:00'],         frequency: '每日1次', startDate: today, endDate: '', note: '早餐后服用', active: true },
        { id: U.uid('plan'), medicineId: m2.id, dose: '1片', times: ['08:00','20:00'], frequency: '每日2次', startDate: today, endDate: '', note: '随餐服用',   active: true },
        { id: U.uid('plan'), medicineId: m3.id, dose: '1片', times: ['21:00'],         frequency: '每日1次', startDate: today, endDate: '', note: '睡前服用',   active: true },
      ]);

      write(KEYS.CONSULTS, [
        { id: U.uid('con'), date: inDays(-30), hospital: '市第一人民医院',     doctor: '李医生', diseaseId: dHTN.id, summary: '血压控制平稳，建议继续当前方案',         prescription: '氨氯地平 5mg qd × 30 天' },
        { id: U.uid('con'), date: inDays(-14), hospital: '社区卫生服务中心', doctor: '张医生', diseaseId: dDM.id,  summary: 'HbA1c 6.8%，控制良好，关注空腹血糖',     prescription: '二甲双胍 0.5g bid × 30 天' },
      ]);

      write(KEYS.REVISITS, [
        { id: U.uid('rv'), date: inDays(3),  hospital: '市第一人民医院',     department: '心内科',   doctor: '李医生', note: '复查血压、心电图',     status: 'pending' },
        { id: U.uid('rv'), date: inDays(14), hospital: '社区卫生服务中心', department: '内分泌科', doctor: '张医生', note: '复查糖化血红蛋白',     status: 'pending' },
      ]);

      write(KEYS.NOTES, [
        { id: U.uid('n'), type: 'bp',     date: inDays(-4), valueA: 138, valueB: 88, note: '晨起测量' },
        { id: U.uid('n'), type: 'bp',     date: inDays(-3), valueA: 134, valueB: 86, note: '晨起测量' },
        { id: U.uid('n'), type: 'bp',     date: inDays(-2), valueA: 132, valueB: 84, note: '晨起测量' },
        { id: U.uid('n'), type: 'bp',     date: inDays(-1), valueA: 128, valueB: 82, note: '晨起测量' },
        { id: U.uid('n'), type: 'bp',     date: today,      valueA: 125, valueB: 80, note: '早餐前' },
        { id: U.uid('n'), type: 'bs',     date: inDays(-2), valueA: 6.7, valueB: '', note: '空腹' },
        { id: U.uid('n'), type: 'bs',     date: inDays(-1), valueA: 6.4, valueB: '', note: '空腹' },
        { id: U.uid('n'), type: 'bs',     date: today,      valueA: 6.1, valueB: '', note: '空腹' },
        { id: U.uid('n'), type: 'weight', date: inDays(-3), valueA: 62.4,valueB: '', note: '' },
        { id: U.uid('n'), type: 'weight', date: today,      valueA: 62.0,valueB: '', note: '' },
      ]);

      write(KEYS.SETTINGS, { notifyEnabled: false, theme: 'green' });
      write(KEYS.SEEDED, true);
    },
  };

  window.Store = Store;
})();
