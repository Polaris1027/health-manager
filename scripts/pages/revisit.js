/* ============================================
 * revisit.js —— 复诊管理
 * ============================================ */
(function () {
  'use strict';

  function revisitModal(existing) {
    const isEdit = !!existing;
    const r = existing || { date: U.fmtDate(U.addDays(new Date(), 7)), status: 'pending' };
    UI.formModal({
      title: isEdit ? '编辑复诊安排' : '新增复诊安排',
      fields: [
        { name: 'date', label: '复诊日期', type: 'date', required: true, value: r.date },
        { name: 'hospital', label: '医院', required: true, value: r.hospital || '', placeholder: '如：市第一人民医院' },
        { name: 'department', label: '科室', value: r.department || '', placeholder: '如：心内科' },
        { name: 'doctor', label: '医生', value: r.doctor || '' },
        { name: 'note', label: '复诊目的', type: 'textarea', value: r.note || '', placeholder: '如：复查血压、心电图' },
      ],
      onSubmit(data) {
        if (!data.date || !data.hospital) { UI.toast('请补全必填项', 'warn'); return false; }
        if (isEdit) Store.updateRevisit(r.id, data);
        else Store.addRevisit({ id: U.uid('rv'), status: 'pending', ...data });
        UI.toast(isEdit ? '已更新' : '已添加', 'success');
      }
    });
  }

  function card(r) {
    const today = U.startOfToday();
    const days = U.diffDays(r.date, today);
    const done = r.status === 'done';
    const overdue = !done && days < 0;
    const upcoming = !done && days >= 0 && days <= 3;

    const cls = ['revisit-card'];
    if (done) cls.push('done');
    else if (overdue) cls.push('overdue');
    else if (upcoming) cls.push('upcoming');

    const el = U.h('article', { class: cls.join(' ') });

    // 左侧日期块
    const d = new Date(r.date);
    const dateBlock = U.h('div', { class: 'date-block' }, [
      U.h('div', { class: 'day' }, String(d.getDate())),
      U.h('div', { class: 'ym' }, `${d.getMonth() + 1}月 / ${U.weekdayCN(d)}`),
    ]);
    el.appendChild(dateBlock);

    // 主体
    const body = U.h('div', { class: 'rv-body' });
    body.appendChild(U.h('div', { class: 'rv-title' },
      `${r.hospital || ''}${r.department ? ' · ' + r.department : ''}${r.doctor ? ' · ' + r.doctor : ''}`));
    if (r.note) body.appendChild(U.h('div', { class: 'rv-desc' }, r.note));

    // 状态标识
    const tip = done
      ? U.h('span', { class: 'badge' }, '✓ 已复诊')
      : overdue
        ? U.h('span', { class: 'badge badge-danger' }, `已过期 ${Math.abs(days)} 天`)
        : days === 0
          ? U.h('span', { class: 'badge badge-warm' }, '就在今天')
          : U.h('span', { class: 'badge' + (upcoming ? ' badge-warm' : ' badge-muted') },
              days + ' 天后');
    body.appendChild(U.h('div', { style: { marginTop: '6px' } }, [tip]));

    el.appendChild(body);

    // 操作
    const actions = U.h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } });
    if (!done) {
      actions.appendChild(UI.btn('✓ 完成', {
        variant: 'primary', size: 'sm',
        onClick: () => {
          Store.updateRevisit(r.id, { status: 'done' });
          UI.toast('已标记完成 🎉', 'success');
        }
      }));
    } else {
      actions.appendChild(UI.btn('撤销', {
        variant: 'ghost', size: 'sm',
        onClick: () => {
          Store.updateRevisit(r.id, { status: 'pending' });
          UI.toast('已撤销', 'success');
        }
      }));
    }
    actions.appendChild(UI.btn('编辑', { variant: 'ghost', size: 'sm', onClick: () => revisitModal(r) }));
    actions.appendChild(UI.btn('删除', {
      variant: 'danger', size: 'sm',
      onClick: async () => {
        if (await UI.confirm('删除该复诊安排？', { danger: true })) {
          Store.removeRevisit(r.id);
          UI.toast('已删除', 'success');
        }
      }
    }));
    el.appendChild(actions);
    return el;
  }

  window.Pages = window.Pages || {};
  window.Pages.revisit = {
    render(root) {
      const page = U.h('section', { class: 'page' });
      page.appendChild(UI.sectionHeader('复诊管理', '安排复诊日期，临近自动提醒',
        UI.btn('+ 新增复诊', { onClick: () => revisitModal() })));

      const today = U.startOfToday();
      const all = Store.listRevisits();
      const overdue = all.filter(r => r.status !== 'done' && U.diffDays(r.date, today) < 0);
      const upcoming = all.filter(r => r.status !== 'done' && U.diffDays(r.date, today) >= 0);
      const done = all.filter(r => r.status === 'done');

      if (!all.length) {
        page.appendChild(UI.empty('📅', '还没有复诊安排', '安排下次复诊时间，避免遗漏随访',
          UI.btn('+ 新增复诊', { onClick: () => revisitModal() })));
        root.appendChild(page);
        return;
      }

      function section(title, emoji, items, empty) {
        const wrap = U.h('div', { style: { marginBottom: '20px' } });
        wrap.appendChild(U.h('div', {
          style: { display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px', fontWeight: '600' }
        }, [U.h('span', {}, emoji), U.h('span', {}, title), U.h('span', { class: 'badge badge-muted' }, String(items.length))]));
        if (!items.length) wrap.appendChild(U.h('p', { class: 'text-muted', style: { fontSize: '13px' } }, empty));
        else items.forEach(r => wrap.appendChild(card(r)));
        return wrap;
      }

      if (overdue.length) page.appendChild(section('已过期', '⏰', overdue, ''));
      page.appendChild(section('即将到来', '📅', upcoming, '暂无待复诊安排'));
      if (done.length) page.appendChild(section('已完成', '✅', done.slice(0, 10), ''));

      root.appendChild(page);
    }
  };
})();
