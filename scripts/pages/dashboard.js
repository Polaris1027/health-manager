/* ============================================
 * dashboard.js —— 首页仪表盘
 *  - 顶部问候 + 统计胶囊
 *  - 紧急提醒气泡（库存 / 复诊 / 冲突 / 过期）
 *  - 今日服药时间线（可打卡）
 *  - 用药依从性环形图（7 天）
 *  - 健康趋势小图
 *  - 周期性检查建议
 *  - 快捷入口
 * ============================================ */
(function () {
  'use strict';

  function statCard(num, label) {
    return U.h('div', { class: 'stat' }, [
      U.h('div', { class: 'num' }, String(num)),
      U.h('div', { class: 'label' }, label),
    ]);
  }

  function renderGreeting() {
    const profile = Store.getProfile();
    const greet = U.greeting();
    const name = profile.name || '朋友';
    const progress = Store.todayProgress();
    const streak = Store.streakDays();
    const adh = Achievements.adherenceStats(7);
    const upcoming = Store.upcomingRevisits(30).length;

    const card = U.h('section', { class: 'greeting-card' });
    card.appendChild(U.h('h2', {}, `${greet}，${name} 👋`));
    card.appendChild(U.h('p', {}, `今天是 ${U.fmtDate(new Date())} ${U.weekdayCN(new Date())}，` +
      (progress.total ? `今日还有 ${progress.pending} 次服药安排` : '今日暂无服药安排，照顾好自己～')));

    const stats = U.h('div', { class: 'greeting-stats' }, [
      statCard(`${progress.percent}%`, '今日完成'),
      statCard(streak, '连续打卡(天)'),
      statCard(`${adh.rate}%`, '7日依从性'),
      statCard(upcoming, '临近复诊'),
    ]);
    card.appendChild(stats);
    return card;
  }

  /** 紧急提醒气泡：置顶浮层提示今天最重要的事 */
  function renderUrgentBubble(app) {
    const urgent = [];

    // 1. 已到点未打卡
    const tl = Store.todayTimeline();
    const due = tl.filter(x => x.past && !x.status);
    if (due.length) {
      urgent.push({
        icon: '⏰',
        title: `有 ${due.length} 次服药已到点未打卡`,
        desc: due.slice(0, 2).map(x => `${x.time} ${x.medName}`).join('、') + (due.length > 2 ? ' 等' : ''),
        action: '去打卡',
        go: 'plan',
      });
    }

    // 2. 库存告急（<=3）
    const critical = Store.listMedicines().filter(m => U.toNum(m.stock, 0) <= 3);
    if (critical.length) {
      urgent.push({
        icon: '💊',
        title: `${critical.length} 种药品即将用完`,
        desc: critical.map(m => `${m.name}（剩 ${m.stock}${m.unit || '片'}）`).join('、'),
        action: '去补药',
        go: 'medicine',
      });
    }

    // 3. 3 天内复诊
    const near = Store.upcomingRevisits(3);
    if (near.length) {
      urgent.push({
        icon: '📅',
        title: `${near.length} 个复诊即将到来`,
        desc: near.map(r => `${U.fmtDateCN(r.date)} ${r.hospital || ''}`).join('、'),
        action: '查看',
        go: 'revisit',
      });
    }

    // 4. 药物相互作用（高危）
    const ints = Knowledge.detectInteractions(Store.listMedicines()).filter(a => a.level === 'danger');
    if (ints.length) {
      urgent.push({
        icon: '🚨',
        title: `检测到 ${ints.length} 组高风险药物联用`,
        desc: ints[0].title,
        action: '查看详情',
        go: 'medicine',
      });
    }

    if (!urgent.length) return null;

    const bubble = U.h('section', { class: 'urgent-bubble' });
    bubble.appendChild(U.h('div', { class: 'ub-head' }, [
      U.h('span', { class: 'ub-emoji' }, '🔔'),
      U.h('span', {}, '重要提醒'),
      U.h('span', { class: 'ub-count' }, `${urgent.length} 项待处理`),
    ]));
    const list = U.h('div', { class: 'ub-list' });
    urgent.forEach(u => {
      list.appendChild(U.h('div', { class: 'ub-item' }, [
        U.h('div', { class: 'ub-icon' }, u.icon),
        U.h('div', { class: 'ub-body' }, [
          U.h('div', { class: 'ub-title' }, u.title),
          U.h('div', { class: 'ub-desc' }, u.desc),
        ]),
        U.h('button', {
          class: 'btn btn-warm btn-sm',
          onclick: () => app.navigate(u.go),
        }, u.action + ' →'),
      ]));
    });
    bubble.appendChild(list);
    return bubble;
  }

  function renderTimelineCard(app) {
    const list = Store.todayTimeline();
    const card = U.h('section', { class: 'card' });
    const head = U.h('div', { class: 'card-title' }, [
      U.h('h3', {}, [U.h('span', { class: 'title-icon' }, '⏰'), '今日服药时间线']),
      UI.btn('查看全部', { variant: 'ghost', size: 'sm', onClick: () => app.navigate('plan') }),
    ]);
    card.appendChild(head);

    const prog = Store.todayProgress();
    const progRow = U.h('div', { style: { marginBottom: '12px' } }, [
      U.h('div', { class: 'flex items-center justify-between', style: { fontSize: '13px', marginBottom: '6px' } }, [
        U.h('span', { class: 'text-secondary' }, `已完成 ${prog.taken} / ${prog.total}`),
        U.h('span', { class: 'text-primary', style: { fontWeight: '600' } }, `${prog.percent}%`),
      ]),
      U.h('div', { class: 'progress' }, [
        U.h('div', {
          class: 'progress-bar' + (prog.percent < 30 ? ' warn' : ''),
          style: { width: prog.percent + '%' }
        })
      ])
    ]);
    card.appendChild(progRow);

    if (!list.length) {
      card.appendChild(UI.empty('🌿', '今日暂无服药安排', '可前往「用药计划」添加',
        UI.btn('去添加', { onClick: () => app.navigate('plan') })));
      return card;
    }

    const tl = U.h('div', { class: 'timeline' });
    list.forEach(item => {
      const isDue = !item.status && item.past;
      const isDone = item.status === 'taken';
      const isSkip = item.status === 'skipped';

      const cls = ['timeline-item'];
      if (isDue) cls.push('due');
      if (isDone) cls.push('done');

      const actions = U.h('div', { style: { display: 'flex', gap: '6px' } });
      const btnTake = U.h('button', {
        class: 'btn ' + (isDone ? 'btn-secondary' : 'btn-primary') + ' btn-sm',
        onclick: () => {
          Store.toggleIntake(item.planId, U.fmtDate(new Date()), item.time, 'taken');
          UI.toast(isDone ? '已撤销打卡' : '✅ 已记录服药', 'success');
        }
      }, isDone ? '✓ 已服' : '已服用');
      const btnSkip = U.h('button', {
        class: 'btn btn-ghost btn-sm',
        onclick: () => {
          Store.toggleIntake(item.planId, U.fmtDate(new Date()), item.time, 'skipped');
          UI.toast(isSkip ? '已撤销' : '已标记漏服', 'warn');
        }
      }, isSkip ? '已跳过' : '跳过');
      actions.append(btnTake, btnSkip);

      const ti = U.h('div', { class: cls.join(' ') }, [
        U.h('div', { class: 'ti-time' }, item.time),
        U.h('div', { class: 'ti-body' }, [
          U.h('div', { class: 'ti-name' }, `${item.medName} · ${item.dose}`),
          U.h('div', { class: 'ti-meta' }, [
            item.spec ? `${item.spec}` : '',
            item.note ? ` · ${item.note}` : '',
            isDue ? ' · ⚠ 已到点' : '',
            isSkip ? ' · 已跳过' : '',
          ].join('')),
        ]),
        actions,
      ]);
      tl.appendChild(ti);
    });
    card.appendChild(tl);
    return card;
  }

  /** 依从性环形图 + 7 天柱状 */
  function renderAdherenceCard(app) {
    const adh = Achievements.adherenceStats(7);
    const card = U.h('section', { class: 'card' });
    card.appendChild(U.h('div', { class: 'card-title' }, [
      U.h('h3', {}, [U.h('span', { class: 'title-icon' }, '📊'), '用药依从性（近7天）']),
      UI.btn('打卡记录', { variant: 'ghost', size: 'sm', onClick: () => app.navigate('plan') }),
    ]));

    if (!adh.total) {
      card.appendChild(UI.empty('📋', '暂无打卡数据', '按时打卡即可看到依从性统计'));
      return card;
    }

    // 环形图
    const size = 120, stroke = 14, r = (size - stroke) / 2, c = 2 * Math.PI * r;
    const offset = c * (1 - adh.rate / 100);
    const color = adh.rate >= 80 ? '#5BA888' : adh.rate >= 60 ? '#FFB877' : '#FF8B7B';
    const ringSvg = U.h('svg', { viewBox: `0 0 ${size} ${size}`, width: size, height: size });
    ringSvg.innerHTML = `
      <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="#EFF3F0" stroke-width="${stroke}" />
      <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}"
        stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${offset}"
        transform="rotate(-90 ${size/2} ${size/2})" style="transition: stroke-dashoffset .6s" />
      <text x="50%" y="47%" text-anchor="middle" font-size="22" font-weight="700" fill="${color}">${adh.rate}%</text>
      <text x="50%" y="62%" text-anchor="middle" font-size="11" fill="#9AA8A1">依从率</text>
    `;

    // 数据行
    const grade = adh.rate >= 80 ? '优秀 👍' : adh.rate >= 60 ? '良好 💪' : '需加油 🌿';
    const info = U.h('div', { class: 'adh-info' }, [
      U.h('div', { class: 'adh-grade', style: { color } }, grade),
      U.h('div', { class: 'adh-stat' }, [
        U.h('div', {}, [
          U.h('span', { class: 'text-muted', style: { fontSize: '12px' } }, '按时 '),
          U.h('span', { style: { fontWeight: '600', color: '#5BA888' } }, `${adh.taken}`),
          U.h('span', { class: 'text-muted' }, ` / ${adh.total}`),
        ]),
        U.h('div', {}, [
          U.h('span', { class: 'text-muted', style: { fontSize: '12px' } }, '漏服 '),
          U.h('span', { style: { fontWeight: '600', color: '#FF8B7B' } }, `${adh.missed}`),
        ]),
      ]),
      adh.worstMed
        ? U.h('div', { class: 'adh-worst' }, [
            '🔍 最容易漏服：', U.h('strong', {}, adh.worstMed.medName), `（${adh.worstMed.missedCount} 次）`
          ])
        : U.h('div', { class: 'text-muted', style: { fontSize: '12px', marginTop: '8px' } }, '各药品服用情况良好 ✨'),
    ]);

    card.appendChild(U.h('div', { class: 'adh-top' }, [
      U.h('div', { class: 'adh-ring' }, [ringSvg]),
      info,
    ]));

    // 7 天柱状
    const bars = U.h('div', { class: 'adh-bars' });
    adh.perDay.forEach(d => {
      const rate = d.due ? Math.round((d.taken / d.due) * 100) : -1;
      const day = d.date.slice(5).replace('-', '/');
      const barH = rate < 0 ? 4 : Math.max(4, rate * 0.6); // 最高 60px
      const barColor = rate < 0 ? '#EFF3F0' : rate >= 80 ? '#5BA888' : rate >= 60 ? '#FFB877' : '#FF8B7B';
      bars.appendChild(U.h('div', { class: 'adh-bar-col', title: rate < 0 ? '无计划' : `${rate}%（${d.taken}/${d.due}）` }, [
        U.h('div', { class: 'adh-bar-wrap' }, [
          U.h('div', { class: 'adh-bar', style: { height: barH + 'px', background: barColor } }),
        ]),
        U.h('div', { class: 'adh-bar-label' }, day),
      ]));
    });
    card.appendChild(bars);

    return card;
  }

  function renderAlertsCard(app) {
    const alerts = Notify.collectAlerts();
    const card = U.h('section', { class: 'card' });
    card.appendChild(U.h('div', { class: 'card-title' }, [
      U.h('h3', {}, [U.h('span', { class: 'title-icon' }, '🔔'), '提醒事项']),
      U.h('span', { class: 'badge' + (alerts.length ? '' : ' badge-muted') },
        alerts.length ? `共 ${alerts.length} 项` : '暂无'),
    ]));

    if (!alerts.length) {
      card.appendChild(U.h('div', { style: { padding: '12px 0', color: 'var(--color-text-muted)', fontSize: '13px' } },
        '一切都好 ✨ 库存充足、复诊安排正常'));
      return card;
    }

    const list = U.h('div', { class: 'alert-list' });
    alerts.slice(0, 5).forEach(a => {
      const item = U.h('div', {
        class: 'list-item ' + a.level,
        onclick: () => app.navigate(a.target),
        style: { cursor: 'pointer' }
      }, [
        U.h('div', { class: 'li-icon' }, a.icon),
        U.h('div', { class: 'li-body' }, [
          U.h('div', { class: 'li-title' }, a.title),
          U.h('div', { class: 'li-desc' }, a.desc),
        ]),
        U.h('span', { class: 'badge ' + (a.level === 'danger' ? 'badge-danger' : 'badge-warm') }, '前往处理 →'),
      ]);
      list.appendChild(item);
    });
    card.appendChild(list);
    return card;
  }

  function renderTrendCard(app) {
    const card = U.h('section', { class: 'card' });
    card.appendChild(U.h('div', { class: 'card-title' }, [
      U.h('h3', {}, [U.h('span', { class: 'title-icon' }, '📈'), '近 14 天血压趋势']),
      UI.btn('全部记录', { variant: 'ghost', size: 'sm', onClick: () => app.navigate('notes') }),
    ]));

    const days = U.recentDays(14);
    const records = Store.listNotesByType('bp', 14);
    if (!records.length) {
      card.appendChild(UI.empty('📊', '暂无血压记录', '记录后可看到趋势变化',
        UI.btn('去记录', { onClick: () => app.navigate('notes') })));
      return card;
    }

    const map = new Map();
    records.forEach(r => { map.set(r.date, r); });
    const sys = days.map(d => map.has(d) ? U.toNum(map.get(d).valueA, NaN) : NaN);
    const dia = days.map(d => map.has(d) ? U.toNum(map.get(d).valueB, NaN) : NaN);
    const labels = days.map(d => U.fmtDateCN(d));

    const chart = U.lineChart({
      labels,
      series: [
        { name: '收缩压', data: sys, color: '#5BA888' },
        { name: '舒张压', data: dia, color: '#FFB877' },
      ],
      height: 220,
      unit: ' mmHg',
    });
    const wrap = U.h('div', { class: 'chart-container', style: { height: '220px' } }, [chart]);
    card.appendChild(wrap);
    return card;
  }

  /** 周期性检查建议（基于慢性病） */
  function renderPeriodicCard(app) {
    const diseases = Store.listDiseases();
    if (!diseases.length) return null;
    const checks = Knowledge.periodicChecks(diseases);
    if (!checks.length) return null;

    const card = U.h('section', { class: 'card' });
    card.appendChild(U.h('div', { class: 'card-title' }, [
      U.h('h3', {}, [U.h('span', { class: 'title-icon' }, '🏥'), '建议的周期性检查']),
      U.h('span', { class: 'badge badge-info' }, `${checks.length} 项`),
    ]));

    const list = U.h('div', { class: 'periodic-list' });
    checks.slice(0, 6).forEach(c => {
      list.appendChild(U.h('div', { class: 'periodic-item' }, [
        U.h('div', { class: 'pi-left' }, [
          U.h('div', { class: 'pi-name' }, c.name),
          U.h('div', { class: 'pi-note' }, c.note),
        ]),
        U.h('div', { class: 'pi-right' }, [
          U.h('span', { class: 'badge badge-info' }, c.cycle),
          U.h('div', { class: 'pi-dis' }, c.disease),
        ]),
      ]));
    });
    card.appendChild(list);
    card.appendChild(U.h('p', { class: 'text-muted', style: { fontSize: '12px', marginTop: '10px' } },
      '💡 具体检查时间请以医生建议为准。'));
    return card;
  }

  function renderQuickActions(app) {
    const card = U.h('section', { class: 'card' });
    card.appendChild(U.h('div', { class: 'card-title' }, [
      U.h('h3', {}, [U.h('span', { class: 'title-icon' }, '✨'), '快捷操作']),
    ]));
    const grid = U.h('div', {
      style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: '10px' }
    });
    const items = [
      { icon: '💊', label: '添加药品', go: 'medicine' },
      { icon: '⏰', label: '新建计划', go: 'plan' },
      { icon: '🩺', label: '记录问诊', go: 'consult' },
      { icon: '📅', label: '安排复诊', go: 'revisit' },
      { icon: '📈', label: '记录血压', go: 'notes' },
      { icon: '🏅', label: '成就徽章', go: 'profile' },
    ];
    items.forEach(it => {
      const btn = U.h('button', {
        class: 'quick-btn',
        onclick: () => app.navigate(it.go)
      }, [
        U.h('div', { style: { fontSize: '24px', marginBottom: '4px' } }, it.icon),
        U.h('div', { style: { fontSize: '13px', color: 'var(--color-text-secondary)' } }, it.label),
      ]);
      grid.appendChild(btn);
    });
    card.appendChild(grid);
    return card;
  }

  window.Pages = window.Pages || {};
  window.Pages.dashboard = {
    render(root, app) {
      const page = U.h('section', { class: 'page' });
      page.appendChild(renderGreeting());

      const urgent = renderUrgentBubble(app);
      if (urgent) page.appendChild(urgent);

      const grid = U.h('div', { class: 'dash-grid' });
      const left = U.h('div', { class: 'flex-col gap-4' });
      const right = U.h('div', { class: 'flex-col gap-4' });
      left.appendChild(renderTimelineCard(app));
      left.appendChild(renderAdherenceCard(app));
      left.appendChild(renderTrendCard(app));
      right.appendChild(renderAlertsCard(app));
      const periodic = renderPeriodicCard(app);
      if (periodic) right.appendChild(periodic);
      right.appendChild(renderQuickActions(app));
      grid.append(left, right);
      page.appendChild(grid);
      root.appendChild(page);
    }
  };
})();
