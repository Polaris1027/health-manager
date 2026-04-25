/* ============================================
 * notify.js —— 通知与提醒（命名空间：window.Notify）
 *  - Web Notification 权限管理
 *  - 服药提醒：启动时调度当日剩余时间点
 *  - 复诊提醒：启动时推送临近复诊（≤1 天）
 *  - 日切自动重调度
 * ============================================ */
(function () {
  'use strict';

  const Notify = {
    medTimers: [],
    midnightTimer: null,

    /* —— 权限 —— */
    isSupported() { return typeof window !== 'undefined' && 'Notification' in window; },
    isGranted()   { return this.isSupported() && Notification.permission === 'granted'; },

    async requestPermission() {
      if (!this.isSupported()) return 'unsupported';
      if (Notification.permission === 'granted') return 'granted';
      try { return await Notification.requestPermission(); }
      catch (e) { return 'denied'; }
    },

    /** 推送一条系统通知；若不可用降级到页面 Toast */
    push(title, body, options = {}) {
      if (this.isGranted()) {
        try {
          const n = new Notification(title, {
            body,
            tag: options.tag || 'med-helper',
            renotify: !!options.renotify,
          });
          if (options.onclick) n.onclick = options.onclick;
          // 自动关闭
          setTimeout(() => { try { n.close(); } catch (e) {} }, options.duration || 8000);
          return n;
        } catch (e) {}
      }
      if (window.UI && UI.toast) UI.toast(`${title}：${body}`, 'warn', 5000);
      return null;
    },

    /* —— 调度 —— */

    clearMedTimers() {
      this.medTimers.forEach(t => clearTimeout(t));
      this.medTimers = [];
    },

    /** 注册今日剩余的服药提醒 */
    scheduleTodayMedReminders() {
      this.clearMedTimers();
      const plans = Store.listPlans(true);
      const meds = Store.listMedicines();
      const todayStr = U.fmtDate(new Date());
      const now = Date.now();

      plans.forEach(plan => {
        // 范围检查
        if (plan.startDate && todayStr < plan.startDate) return;
        if (plan.endDate && todayStr > plan.endDate) return;

        const med = meds.find(m => m.id === plan.medicineId);
        if (!med) return;

        (plan.times || []).forEach(hhmm => {
          const t = U.combineDateTime(new Date(), hhmm).getTime();
          if (t <= now) return;
          if (Store.getIntakeStatus(plan.id, todayStr, hhmm)) return;

          const delay = t - now;
          const timer = setTimeout(() => {
            this.push(`💊 该服药啦：${med.name}`, `请按医嘱服用 ${plan.dose || ''}（${hhmm}）`, {
              tag: `med_${plan.id}_${hhmm}`,
              renotify: true,
            });
            if (window.UI) UI.toast(`💊 ${med.name} 该服药啦（${plan.dose || ''}）`, 'warn', 6000);
            // 触发刷新（仪表盘等会重新渲染状态）
            window.dispatchEvent(new CustomEvent('store:change', { detail: { key: '__virtual_tick' } }));
          }, delay);
          this.medTimers.push(timer);
        });
      });
    },

    /** 检查是否有今天 / 明天的复诊，启动时推送一条提醒（每天最多一次） */
    pushUpcomingRevisitsOnce() {
      try {
        const today = U.startOfToday();
        const todayKey = U.fmtDate(today);
        const settings = Store.getSettings();
        if (settings.lastRevisitNotifyDate === todayKey) return;

        const list = Store.listRevisits().filter(r => r.status !== 'done');
        const due = list.filter(r => {
          const days = U.diffDays(r.date, today);
          return days >= 0 && days <= 1;
        });
        if (due.length && this.isGranted()) {
          const r = due[0];
          const days = U.diffDays(r.date, today);
          this.push(
            days === 0 ? '📅 今天有复诊安排' : '📅 明天有复诊安排',
            `${r.hospital || ''} ${r.department || ''} ${r.doctor || ''}${r.note ? ' · ' + r.note : ''}`,
            { tag: `revisit_${r.id}` }
          );
        }
        Store.saveSettings({ lastRevisitNotifyDate: todayKey });
      } catch (e) { /* ignore */ }
    },

    /** 跨日重调度：每天凌晨 0:00:30 重新装载提醒 */
    setupDailyRefresh() {
      if (this.midnightTimer) clearTimeout(this.midnightTimer);
      const now = new Date();
      const next = new Date(now); next.setDate(now.getDate() + 1); next.setHours(0, 0, 30, 0);
      const delay = next.getTime() - now.getTime();
      this.midnightTimer = setTimeout(() => {
        this.scheduleTodayMedReminders();
        this.pushUpcomingRevisitsOnce();
        this.setupDailyRefresh();
        window.dispatchEvent(new CustomEvent('store:change', { detail: { key: '__day_change' } }));
      }, delay);
    },

    /** 收集库存与复诊预警（仪表盘使用） */
    collectAlerts() {
      const alerts = [];

      Store.listMedicines().forEach(m => {
        const stock = U.toNum(m.stock, 0);
        const low = U.toNum(m.lowStockAlert, 0) || 7;
        if (stock <= 0) {
          alerts.push({ level: 'danger', icon: '🚨', title: `${m.name} 已用完`, desc: '请尽快补充药品，避免漏服', target: 'medicine', refId: m.id });
        } else if (stock <= low) {
          alerts.push({ level: 'warn', icon: '⚠️', title: `${m.name} 仅剩 ${stock}${m.unit || '片'}`, desc: '建议提前购药或预约续方', target: 'medicine', refId: m.id });
        }
      });

      const today = U.startOfToday();
      Store.listRevisits().forEach(r => {
        if (r.status === 'done') return;
        const days = U.diffDays(r.date, today);
        if (days < 0 && r.status !== 'missed') {
          alerts.push({ level: 'danger', icon: '⏰', title: `${r.hospital || '复诊'} 已过期`, desc: `原计划：${r.date} ${r.department || ''} ${r.doctor || ''}`, target: 'revisit', refId: r.id });
        } else if (days >= 0 && days <= 3) {
          alerts.push({ level: 'warn', icon: '📅', title: `${r.hospital || '复诊'} ${days === 0 ? '就在今天' : days + ' 天后'}`, desc: `${r.department || ''} ${r.doctor || ''}${r.note ? ' · ' + r.note : ''}`, target: 'revisit', refId: r.id });
        }
      });

      return alerts;
    },

    /** 启动入口：一键完成所有提醒装载 */
    bootstrap() {
      this.scheduleTodayMedReminders();
      this.pushUpcomingRevisitsOnce();
      this.setupDailyRefresh();

      // 数据变更时重新装载服药定时器（避免新增/修改计划后提醒不生效）
      const reload = U.debounce(() => this.scheduleTodayMedReminders(), 250);
      window.addEventListener('store:change', (e) => {
        const k = e.detail && e.detail.key;
        if (!k) return;
        // 与提醒相关的 key 才重装
        if ([Store.KEYS.PLANS, Store.KEYS.INTAKES, Store.KEYS.MEDS].includes(k)) reload();
      });
    },
  };

  window.Notify = Notify;
})();
