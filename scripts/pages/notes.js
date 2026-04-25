/* ============================================
 * notes.js —— 健康笔记（血压 / 血糖 / 体重 / 自定义）
 * ============================================ */
(function () {
  'use strict';

  const TYPES = [
    { key: 'bp',     label: '血压',   emoji: '🫀', unit: 'mmHg', twoValues: true,  labelA: '收缩压', labelB: '舒张压' },
    { key: 'bs',     label: '血糖',   emoji: '🩸', unit: 'mmol/L', twoValues: false, labelA: '血糖值' },
    { key: 'weight', label: '体重',   emoji: '⚖️', unit: 'kg', twoValues: false, labelA: '体重' },
    { key: 'custom', label: '自定义', emoji: '📝', unit: '',   twoValues: false, labelA: '数值' },
  ];
  const typeMap = Object.fromEntries(TYPES.map(t => [t.key, t]));

  function noteModal(type, existing) {
    const t = typeMap[type];
    const isEdit = !!existing;
    const n = existing || { date: U.fmtDate(new Date()) };
    const fields = [
      { name: 'date', label: '日期', type: 'date', required: true, value: n.date },
    ];
    if (type === 'custom') {
      fields.push({ name: 'customLabel', label: '指标名称', required: true, value: n.customLabel || '', placeholder: '如：心率、血氧' });
    }
    fields.push({ name: 'valueA', label: t.labelA + (t.unit ? `（${t.unit}）` : ''), type: 'number', step: '0.1', required: true, value: n.valueA != null ? n.valueA : '' });
    if (t.twoValues) {
      fields.push({ name: 'valueB', label: t.labelB + (t.unit ? `（${t.unit}）` : ''), type: 'number', step: '0.1', required: true, value: n.valueB != null ? n.valueB : '' });
    }
    fields.push({ name: 'note', label: '备注', value: n.note || '', placeholder: '如：晨起测量 / 空腹' });

    UI.formModal({
      title: (isEdit ? '编辑' : '新增') + t.label + '记录',
      fields,
      onSubmit(data) {
        data.type = type;
        if (isEdit) Store.updateNote(n.id, data);
        else Store.addNote({ id: U.uid('n'), ...data });
        UI.toast(isEdit ? '已更新' : '已添加', 'success');
      }
    });
  }

  function latestMetricCard(type) {
    const t = typeMap[type];
    const records = Store.listNotesByType(type, 365);
    const latest = records[records.length - 1];
    const prev = records[records.length - 2];

    const card = U.h('div', { class: 'metric-card' });
    card.appendChild(U.h('div', { class: 'm-label' }, `${t.emoji} ${t.label}${t.unit ? '（' + t.unit + '）' : ''}`));
    if (!latest) {
      card.appendChild(U.h('div', { class: 'm-value text-muted', style: { fontSize: '16px' } }, '暂无记录'));
      card.appendChild(U.h('button', {
        class: 'btn btn-secondary btn-sm', style: { marginTop: '6px' },
        onclick: () => noteModal(type)
      }, '+ 记录一次'));
      return card;
    }
    const valText = t.twoValues ? `${latest.valueA} / ${latest.valueB}` : String(latest.valueA);
    card.appendChild(U.h('div', { class: 'm-value' }, valText));
    const trend = prev ? (
      t.twoValues
        ? `上次：${prev.valueA}/${prev.valueB}`
        : `上次：${prev.valueA}${t.unit ? ' ' + t.unit : ''}`
    ) : '首次记录';
    card.appendChild(U.h('div', { class: 'm-trend text-muted' }, `${latest.date} · ${trend}`));
    return card;
  }

  function chartCard(type) {
    const t = typeMap[type];
    if (type === 'custom') return null;

    const days = U.recentDays(30);
    const records = Store.listNotesByType(type, 30);
    const mapA = new Map();
    const mapB = new Map();
    records.forEach(r => {
      mapA.set(r.date, U.toNum(r.valueA, NaN));
      if (t.twoValues) mapB.set(r.date, U.toNum(r.valueB, NaN));
    });
    const labels = days.map(d => U.fmtDateCN(d));
    const series = [{ name: t.labelA, data: days.map(d => mapA.has(d) ? mapA.get(d) : NaN) }];
    if (t.twoValues) series.push({ name: t.labelB, data: days.map(d => mapB.has(d) ? mapB.get(d) : NaN), color: '#FFB877' });

    const card = U.h('section', { class: 'card' });
    card.appendChild(U.h('div', { class: 'card-title' }, [
      U.h('h3', {}, [U.h('span', { class: 'title-icon' }, t.emoji), `近 30 天 ${t.label}趋势`]),
      UI.btn(`+ 记录${t.label}`, { variant: 'primary', size: 'sm', onClick: () => noteModal(type) }),
    ]));

    if (!records.length) {
      card.appendChild(UI.empty(t.emoji, `暂无${t.label}记录`, `记录后这里会出现趋势图`));
      return card;
    }

    card.appendChild(U.h('div', { class: 'chart-container', style: { height: '240px' } }, [
      U.lineChart({ labels, series, height: 220, unit: t.unit ? ' ' + t.unit : '' })
    ]));
    return card;
  }

  function listCard(type) {
    const t = typeMap[type];
    const records = Store.listNotes().filter(r => r.type === type).slice(0, 50);
    const card = U.h('section', { class: 'card' });
    card.appendChild(U.h('div', { class: 'card-title' }, [
      U.h('h3', {}, [U.h('span', { class: 'title-icon' }, t.emoji), `${t.label}历史记录`]),
      UI.btn(`+ 新增`, { variant: 'secondary', size: 'sm', onClick: () => noteModal(type) }),
    ]));

    if (!records.length) {
      card.appendChild(UI.empty(t.emoji, `还没有${t.label}记录`, ''));
      return card;
    }

    records.forEach(r => {
      const valText = t.twoValues
        ? `${r.valueA} / ${r.valueB}${t.unit ? ' ' + t.unit : ''}`
        : `${r.valueA}${t.unit ? ' ' + t.unit : ''}`;
      card.appendChild(U.h('div', { class: 'list-item' }, [
        U.h('div', { class: 'li-icon' }, t.emoji),
        U.h('div', { class: 'li-body' }, [
          U.h('div', { class: 'li-title' }, (type === 'custom' && r.customLabel ? `${r.customLabel}：` : '') + valText),
          U.h('div', { class: 'li-desc' }, `${r.date}${r.note ? ' · ' + r.note : ''}`),
        ]),
        U.h('div', { class: 'li-actions' }, [
          UI.btn('编辑', { variant: 'ghost', size: 'sm', onClick: () => noteModal(type, r) }),
          UI.btn('删除', {
            variant: 'danger', size: 'sm',
            onClick: async () => {
              if (await UI.confirm('删除该记录？', { danger: true })) {
                Store.removeNote(r.id);
                UI.toast('已删除', 'success');
              }
            }
          }),
        ]),
      ]));
    });

    return card;
  }

  window.Pages = window.Pages || {};
  window.Pages.notes = {
    render(root) {
      const page = U.h('section', { class: 'page' });
      page.appendChild(UI.sectionHeader('健康笔记', '记录日常健康指标，追踪长期变化'));

      // 最新指标卡片
      const metrics = U.h('div', { class: 'metric-cards' });
      TYPES.forEach(t => metrics.appendChild(latestMetricCard(t.key)));
      page.appendChild(metrics);

      // Tabs 切换
      const tabs = UI.tabs(TYPES.map(t => ({ key: t.key, label: `${t.emoji} ${t.label}` })), 'bp');
      TYPES.forEach(t => {
        const panel = tabs.panel(t.key);
        const chart = chartCard(t.key);
        if (chart) panel.appendChild(chart);
        panel.appendChild(U.h('div', { style: { marginTop: '16px' } }, [listCard(t.key)]));
      });
      page.appendChild(tabs.el);

      root.appendChild(page);
    }
  };
})();
