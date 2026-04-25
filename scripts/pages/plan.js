/* ============================================
 * plan.js —— 用药计划
 *  - 计划列表（药品/剂量/时间/频率/起止）
 *  - 新建 / 编辑计划（支持多时间点）
 *  - 今日计划回顾（带打卡按钮）
 * ============================================ */
(function () {
  'use strict';

  function medOptions() {
    const meds = Store.listMedicines();
    return meds.map(m => ({ value: m.id, label: `${m.name}${m.spec ? '（' + m.spec + '）' : ''}` }));
  }

  const FREQ_PRESETS = {
    '每日1次': ['08:00'],
    '每日2次': ['08:00', '20:00'],
    '每日3次': ['08:00', '13:00', '20:00'],
    '每日4次': ['07:00', '12:00', '17:00', '22:00'],
    '睡前': ['21:00'],
    '自定义': [],
  };

  function timesEditor(initTimes) {
    const wrap = U.h('div', { class: 'form-row' });
    wrap.appendChild(U.h('label', {}, ['服药时间', U.h('span', { class: 'req' }, '*')]));
    const grid = U.h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' } });

    function addTime(val = '08:00') {
      const chip = U.h('span', {
        style: {
          display: 'inline-flex', alignItems: 'center', gap: '6px',
          background: 'var(--color-primary-soft)', color: 'var(--color-primary-dark)',
          padding: '4px 6px 4px 10px', borderRadius: 'var(--radius-pill)'
        }
      });
      const input = U.h('input', {
        type: 'time', value: val,
        style: { border: 'none', background: 'transparent', fontWeight: '600', width: '90px', outline: 'none' }
      });
      const del = U.h('button', {
        type: 'button',
        style: { background: 'rgba(255,255,255,.7)', borderRadius: '50%', width: '20px', height: '20px', fontSize: '13px', color: '#8B9C94' },
        onclick: () => chip.remove()
      }, '×');
      chip.append(input, del);
      grid.insertBefore(chip, addBtn);
    }

    const addBtn = U.h('button', {
      type: 'button', class: 'btn btn-ghost btn-sm',
      onclick: () => addTime('08:00')
    }, '+ 时间点');

    grid.appendChild(addBtn);
    (initTimes || ['08:00']).forEach(t => addTime(t));
    wrap.appendChild(grid);

    return {
      el: wrap,
      getTimes() {
        return Array.from(grid.querySelectorAll('input[type="time"]'))
          .map(i => i.value).filter(Boolean)
          .sort();
      },
      setTimes(arr) {
        Array.from(grid.querySelectorAll('span')).forEach(s => s.remove());
        (arr || []).forEach(t => addTime(t));
      }
    };
  }

  function planModal(existing) {
    const isEdit = !!existing;
    const p = existing || { frequency: '每日1次', startDate: U.fmtDate(new Date()), active: true };
    const meds = medOptions();
    if (!meds.length) {
      UI.toast('请先到「我的药箱」添加药品', 'warn');
      return;
    }

    const timesUI = timesEditor(p.times || ['08:00']);

    UI.formModal({
      title: isEdit ? '编辑用药计划' : '新建用药计划',
      fields: [
        { name: 'medicineId', label: '药品', type: 'select', required: true, value: p.medicineId, options: meds },
        { name: 'dose', label: '每次剂量', required: true, value: p.dose || '1片', placeholder: '如：1片 / 5ml' },
        { name: 'frequency', label: '频率', type: 'select', value: p.frequency || '每日1次',
          options: Object.keys(FREQ_PRESETS).map(k => ({ value: k, label: k })) },
        { name: 'startDate', label: '开始日期', type: 'date', value: p.startDate || U.fmtDate(new Date()) },
        { name: 'endDate', label: '结束日期（可选）', type: 'date', value: p.endDate || '' },
        { name: 'note', label: '服用备注', value: p.note || '', placeholder: '如：餐后服用、空腹服用' },
      ],
      extra: timesUI.el,
      onSubmit(data) {
        const times = timesUI.getTimes();
        if (!data.medicineId) { UI.toast('请选择药品', 'warn'); return false; }
        if (!times.length) { UI.toast('请至少添加一个服药时间', 'warn'); return false; }

        const payload = { ...data, times, active: p.active !== false };
        if (isEdit) Store.updatePlan(p.id, payload);
        else Store.addPlan({ id: U.uid('plan'), ...payload });
        UI.toast(isEdit ? '已更新' : '已添加', 'success');
      }
    });

    // 频率预设联动
    setTimeout(() => {
      const freqSel = document.querySelector('select[name="frequency"]');
      if (!freqSel) return;
      freqSel.addEventListener('change', () => {
        const preset = FREQ_PRESETS[freqSel.value];
        if (preset && preset.length) timesUI.setTimes(preset);
      });
    }, 80);
  }

  function renderTodayRecap() {
    const list = Store.todayTimeline();
    const prog = Store.todayProgress();
    const card = U.h('section', { class: 'card' });
    card.appendChild(U.h('div', { class: 'card-title' }, [
      U.h('h3', {}, [U.h('span', { class: 'title-icon' }, '📆'), `今日服药（${prog.taken}/${prog.total}）`]),
      U.h('span', { class: 'badge' + (prog.pending ? ' badge-warm' : '') },
        prog.pending ? `剩 ${prog.pending} 次` : '已全部完成 🎉'),
    ]));
    if (!list.length) {
      card.appendChild(UI.empty('🌿', '今日暂无服药安排', '新建计划后会自动进入'));
      return card;
    }

    const tl = U.h('div', { class: 'timeline' });
    list.forEach(item => {
      const isDone = item.status === 'taken';
      const isSkip = item.status === 'skipped';
      const cls = ['timeline-item'];
      if (!item.status && item.past) cls.push('due');
      if (isDone) cls.push('done');

      tl.appendChild(U.h('div', { class: cls.join(' ') }, [
        U.h('div', { class: 'ti-time' }, item.time),
        U.h('div', { class: 'ti-body' }, [
          U.h('div', { class: 'ti-name' }, `${item.medName} · ${item.dose}`),
          U.h('div', { class: 'ti-meta' }, item.note || item.spec || ''),
        ]),
        U.h('div', { style: { display: 'flex', gap: '6px' } }, [
          U.h('button', {
            class: 'btn ' + (isDone ? 'btn-secondary' : 'btn-primary') + ' btn-sm',
            onclick: () => {
              Store.toggleIntake(item.planId, U.fmtDate(new Date()), item.time, 'taken');
              UI.toast(isDone ? '已撤销' : '✅ 已服用', 'success');
            }
          }, isDone ? '✓ 已服' : '服用'),
          U.h('button', {
            class: 'btn btn-ghost btn-sm',
            onclick: () => {
              Store.toggleIntake(item.planId, U.fmtDate(new Date()), item.time, 'skipped');
              UI.toast(isSkip ? '已撤销' : '已标记漏服', 'warn');
            }
          }, isSkip ? '已跳过' : '跳过'),
        ])
      ]));
    });
    card.appendChild(tl);
    return card;
  }

  function renderPlansTable() {
    const card = U.h('section', { class: 'card' });
    card.appendChild(U.h('div', { class: 'card-title' }, [
      U.h('h3', {}, [U.h('span', { class: 'title-icon' }, '⏰'), '全部用药计划']),
      UI.btn('+ 新建计划', { variant: 'primary', size: 'sm', onClick: () => planModal() }),
    ]));

    const plans = Store.listPlans();
    if (!plans.length) {
      card.appendChild(UI.empty('⏱️', '还没有用药计划', '新建计划后，将自动在仪表盘提醒',
        UI.btn('+ 新建计划', { onClick: () => planModal() })));
      return card;
    }

    const meds = Store.listMedicines();
    const medMap = Object.fromEntries(meds.map(m => [m.id, m]));

    const wrap = U.h('div', { style: { overflowX: 'auto' } });
    const table = U.h('table', { class: 'plan-table' });
    table.appendChild(U.h('thead', {}, U.h('tr', {}, [
      U.h('th', {}, '药品'),
      U.h('th', {}, '剂量'),
      U.h('th', {}, '频率'),
      U.h('th', {}, '服药时间'),
      U.h('th', {}, '起止日期'),
      U.h('th', {}, '状态'),
      U.h('th', { style: { textAlign: 'right' } }, '操作'),
    ])));

    const tbody = U.h('tbody');
    plans.forEach(p => {
      const med = medMap[p.medicineId];
      const timeChips = U.h('td', {},
        (p.times || []).map(t => U.h('span', { class: 'time-chip' }, t))
      );
      tbody.appendChild(U.h('tr', {}, [
        U.h('td', {}, med ? med.name : '（药品已删除）'),
        U.h('td', {}, p.dose || '—'),
        U.h('td', {}, p.frequency || '—'),
        timeChips,
        U.h('td', {}, `${p.startDate || '—'} ~ ${p.endDate || '长期'}`),
        U.h('td', {}, U.h('span', { class: 'badge' + (p.active === false ? ' badge-muted' : '') },
          p.active === false ? '已暂停' : '进行中')),
        U.h('td', { style: { textAlign: 'right', whiteSpace: 'nowrap' } }, [
          UI.btn(p.active === false ? '启用' : '暂停', {
            variant: 'ghost', size: 'sm',
            onClick: () => {
              Store.updatePlan(p.id, { active: !(p.active !== false) });
              UI.toast('已更新状态', 'success');
            }
          }),
          UI.btn('编辑', { variant: 'ghost', size: 'sm', onClick: () => planModal(p) }),
          UI.btn('删除', {
            variant: 'danger', size: 'sm',
            onClick: async () => {
              if (await UI.confirm('删除该用药计划？', { danger: true })) {
                Store.removePlan(p.id);
                UI.toast('已删除', 'success');
              }
            }
          }),
        ]),
      ]));
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
    card.appendChild(wrap);
    return card;
  }

  window.Pages = window.Pages || {};
  window.Pages.plan = {
    render(root) {
      const page = U.h('section', { class: 'page' });
      page.appendChild(UI.sectionHeader('用药计划', '安排用药时间，自动触发提醒',
        UI.btn('+ 新建计划', { onClick: () => planModal() })));
      page.appendChild(renderTodayRecap());
      page.appendChild(U.h('div', { style: { marginTop: '16px' } }, [renderPlansTable()]));
      root.appendChild(page);
    }
  };
})();
