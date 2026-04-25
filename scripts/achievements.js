/* ============================================
 * achievements.js —— 成就 / 依从性（命名空间：window.Achievements）
 *
 * 不存额外状态，所有计算都从 Store 现有数据推导，保证数据单一来源。
 * ============================================ */
(function () {
  'use strict';

  /* ---------- 依从性 ---------- */

  /**
   * 统计指定天数窗口内的服药依从性
   * @param {number} days 天数（含今天），默认 7
   * @returns { total, taken, skipped, missed, pending, rate, perDay[], worstMed{medName, missedCount} }
   */
  function adherenceStats(days = 7) {
    const medsById = new Map(Store.listMedicines().map(m => [m.id, m]));
    const plans = Store.listPlans(); // 全量（含暂停）
    const intakes = Store.listIntakes();

    const todayStr = U.fmtDate(new Date());
    const recentDays = [];
    for (let i = days - 1; i >= 0; i--) recentDays.push(U.fmtDate(U.addDays(new Date(), -i)));

    let total = 0, taken = 0, skipped = 0;
    const perDay = recentDays.map(d => ({ date: d, due: 0, taken: 0 }));
    const missedPerMed = new Map();

    recentDays.forEach((d, idx) => {
      plans.forEach(p => {
        if (p.active === false) return;
        if (p.startDate && d < p.startDate) return;
        if (p.endDate && d > p.endDate) return;
        (p.times || []).forEach(t => {
          // 当天未到点不计入分母（避免今日还没到服药时间被算进依从性）
          if (d === todayStr && !U.hhmmPast(t)) return;
          total++;
          perDay[idx].due++;
          const rec = intakes.find(r => r.planId === p.id && r.dateStr === d && r.time === t);
          if (rec && rec.status === 'taken') {
            taken++;
            perDay[idx].taken++;
          } else if (rec && rec.status === 'skipped') {
            skipped++;
            const med = medsById.get(p.medicineId);
            if (med) missedPerMed.set(med.name, (missedPerMed.get(med.name) || 0) + 1);
          } else {
            // 未记录视为漏服
            const med = medsById.get(p.medicineId);
            if (med) missedPerMed.set(med.name, (missedPerMed.get(med.name) || 0) + 1);
          }
        });
      });
    });

    const missed = total - taken - skipped; // 未标记但已到点 = 漏
    // 把 skipped 也并入 missed 行为（对依从性不利）
    const worstName = [...missedPerMed.entries()].sort((a, b) => b[1] - a[1])[0];
    return {
      total,
      taken,
      skipped,
      missed: Math.max(0, missed + skipped),
      rate: total ? Math.round((taken / total) * 100) : 0,
      perDay,
      worstMed: worstName ? { medName: worstName[0], missedCount: worstName[1] } : null,
    };
  }

  /* ---------- 成就 ---------- */

  /** 成就定义（静态） */
  const BADGES = [
    // 连续打卡类
    { id: 'streak_3',   icon: '🌱', name: '初心萌芽',       desc: '连续按时服药 3 天',  type: 'streak', threshold: 3 },
    { id: 'streak_7',   icon: '🌿', name: '一周如一',       desc: '连续按时服药 7 天',  type: 'streak', threshold: 7 },
    { id: 'streak_14',  icon: '🌳', name: '两周坚持',       desc: '连续按时服药 14 天', type: 'streak', threshold: 14 },
    { id: 'streak_30',  icon: '🏆', name: '月度守护',       desc: '连续按时服药 30 天', type: 'streak', threshold: 30 },
    { id: 'streak_100', icon: '💎', name: '百日金刚',       desc: '连续按时服药 100 天',type: 'streak', threshold: 100 },
    // 次数类
    { id: 'take_10',    icon: '⭐', name: '稳步启程',       desc: '累计按时服药 10 次',  type: 'takeCount', threshold: 10 },
    { id: 'take_50',    icon: '🌟', name: '稳中求进',       desc: '累计按时服药 50 次',  type: 'takeCount', threshold: 50 },
    { id: 'take_200',   icon: '✨', name: '习惯养成',       desc: '累计按时服药 200 次', type: 'takeCount', threshold: 200 },
    // 血压达标类
    { id: 'bp_ok_7',    icon: '🫀', name: '血压稳稳',       desc: '近 7 天血压全部达标（<140/90）', type: 'bpOk', threshold: 7 },
    { id: 'bp_ok_14',   icon: '💗', name: '血压达人',       desc: '近 14 天血压全部达标',          type: 'bpOk', threshold: 14 },
    // 记录类
    { id: 'notes_10',   icon: '📝', name: '细致记录',       desc: '累计录入 10 条健康记录', type: 'noteCount', threshold: 10 },
    // 行为类
    { id: 'first_step', icon: '🚀', name: '出发',           desc: '首次完成一次服药打卡', type: 'takeCount', threshold: 1 },
  ];

  function bpAllOkInDays(days) {
    const start = U.fmtDate(U.addDays(new Date(), -(days - 1)));
    const list = Store.listNotes().filter(n => n.type === 'bp' && (n.date || '') >= start);
    if (list.length < Math.min(3, days)) return false; // 至少要 3 条或 days 条
    return list.every(r => {
      const sys = U.toNum(r.valueA, NaN);
      const dia = U.toNum(r.valueB, NaN);
      return !isNaN(sys) && !isNaN(dia) && sys < 140 && dia < 90;
    });
  }

  /** 返回所有徽章 + unlocked 状态 + 进度 */
  function listBadges() {
    const streak = Store.streakDays();
    const takeCount = Store.listIntakes().filter(r => r.status === 'taken').length;
    const noteCount = Store.listNotes().length;

    return BADGES.map(b => {
      let progress = 0, target = b.threshold, unlocked = false;
      if (b.type === 'streak') {
        progress = streak; unlocked = streak >= b.threshold;
      } else if (b.type === 'takeCount') {
        progress = takeCount; unlocked = takeCount >= b.threshold;
      } else if (b.type === 'noteCount') {
        progress = noteCount; unlocked = noteCount >= b.threshold;
      } else if (b.type === 'bpOk') {
        unlocked = bpAllOkInDays(b.threshold);
        progress = unlocked ? b.threshold : 0;
      }
      return { ...b, progress, target, unlocked };
    });
  }

  function summary() {
    const all = listBadges();
    const unlocked = all.filter(b => b.unlocked).length;
    return { total: all.length, unlocked, list: all };
  }

  window.Achievements = {
    adherenceStats,
    listBadges,
    summary,
  };
})();
