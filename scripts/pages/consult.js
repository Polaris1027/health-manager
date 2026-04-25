/* ============================================
 * consult.js —— 问诊记录
 * ============================================ */
(function () {
  'use strict';

  function diseaseOptions() {
    const list = Store.listDiseases();
    return [{ value: '', label: '（不关联）' }].concat(list.map(d => ({ value: d.id, label: d.name })));
  }

  function consultModal(existing) {
    const isEdit = !!existing;
    const c = existing || { date: U.fmtDate(new Date()) };
    UI.formModal({
      title: isEdit ? '编辑问诊记录' : '新增问诊记录',
      fields: [
        { name: 'date', label: '问诊日期', type: 'date', required: true, value: c.date },
        { name: 'hospital', label: '医院', required: true, value: c.hospital || '', placeholder: '如：市第一人民医院' },
        { name: 'doctor', label: '医生', value: c.doctor || '' },
        { name: 'diseaseId', label: '关联慢病', type: 'select', value: c.diseaseId || '', options: diseaseOptions() },
        { name: 'summary', label: '诊断结果', type: 'textarea', value: c.summary || '', placeholder: '医生的诊断结论 / 医嘱' },
        { name: 'prescription', label: '处方信息', type: 'textarea', value: c.prescription || '', placeholder: '如：氨氯地平 5mg qd × 30 天' },
      ],
      onSubmit(data) {
        if (!data.date || !data.hospital) { UI.toast('请补全必填项', 'warn'); return false; }
        if (isEdit) Store.updateConsult(c.id, data);
        else Store.addConsult({ id: U.uid('con'), ...data });
        UI.toast(isEdit ? '已更新' : '已添加', 'success');
      }
    });
  }

  function card(c, diseaseMap) {
    const el = U.h('article', { class: 'consult-card' });
    el.appendChild(U.h('div', { class: 'ck-head' }, [
      U.h('div', { class: 'ck-doctor' }, [
        U.h('span', {}, '🏥'),
        U.h('strong', {}, c.hospital || '未填写医院'),
        c.doctor ? U.h('span', { class: 'text-muted', style: { marginLeft: '4px' } }, `· ${c.doctor}`) : null,
      ]),
      U.h('span', { class: 'badge badge-muted' }, c.date || ''),
    ]));
    if (c.diseaseId && diseaseMap[c.diseaseId]) {
      el.appendChild(U.h('span', { class: 'badge badge-dot' }, diseaseMap[c.diseaseId]));
    }
    if (c.summary) el.appendChild(U.h('div', { class: 'ck-disease', style: { marginTop: '8px' } }, c.summary));
    if (c.prescription) {
      el.appendChild(U.h('div', {
        style: { marginTop: '8px', padding: '10px 12px', background: 'var(--color-bg)', borderRadius: 'var(--radius-md)', fontSize: '13px', color: 'var(--color-text-secondary)' }
      }, [U.h('strong', {}, '💊 处方：'), ' ', c.prescription]));
    }
    el.appendChild(U.h('div', { class: 'ck-meta' }, [
      UI.btn('编辑', { variant: 'ghost', size: 'sm', onClick: () => consultModal(c) }),
      UI.btn('删除', {
        variant: 'danger', size: 'sm',
        onClick: async () => {
          if (await UI.confirm('确认删除该问诊记录？', { danger: true })) {
            Store.removeConsult(c.id);
            UI.toast('已删除', 'success');
          }
        }
      }),
    ]));
    return el;
  }

  window.Pages = window.Pages || {};
  window.Pages.consult = {
    render(root) {
      const page = U.h('section', { class: 'page' });
      page.appendChild(UI.sectionHeader('问诊记录', '记录每一次就诊的医生建议与处方',
        UI.btn('+ 新增问诊', { onClick: () => consultModal() })));

      const list = Store.listConsults();
      const diseaseMap = {};
      Store.listDiseases().forEach(d => diseaseMap[d.id] = d.name);

      if (!list.length) {
        page.appendChild(UI.empty('🩺', '还没有问诊记录', '把每一次就诊记录下来，方便后续回顾与对比',
          UI.btn('+ 记录第一次问诊', { onClick: () => consultModal() })));
      } else {
        const wrap = U.h('div');
        list.forEach(c => wrap.appendChild(card(c, diseaseMap)));
        page.appendChild(wrap);
      }
      root.appendChild(page);
    }
  };
})();
