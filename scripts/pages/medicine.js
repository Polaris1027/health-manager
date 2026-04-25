/* ============================================
 * medicine.js —— 我的药箱
 *  - CRUD + 库存管理
 *  - 药物相互作用检测（Knowledge）
 *  - 饮食禁忌卡片
 * ============================================ */
(function () {
  'use strict';

  function medModal(existing) {
    const isEdit = !!existing;
    const m = existing || {};
    UI.formModal({
      title: isEdit ? '编辑药品' : '添加药品',
      fields: [
        { name: 'name', label: '药品名称', required: true, value: m.name || '', placeholder: '如：苯磺酸氨氯地平片' },
        { name: 'spec', label: '规格', value: m.spec || '', placeholder: '如：5mg/片' },
        { name: 'unit', label: '单位', value: m.unit || '片', placeholder: '片 / 粒 / 袋 / ml' },
        { name: 'stock', label: '当前库存', type: 'number', min: 0, value: m.stock != null ? m.stock : 0 },
        { name: 'lowStockAlert', label: '库存预警值', type: 'number', min: 0, value: m.lowStockAlert != null ? m.lowStockAlert : 7, help: '低于此值提醒购药' },
        { name: 'expiry', label: '有效期', type: 'month', value: m.expiry || '', help: '可选，填写后会在到期前提醒' },
        { name: 'source', label: '购药渠道', value: m.source || '', placeholder: '社区医院 / 药店 / 互联网医院' },
        { name: 'note', label: '备注', type: 'textarea', value: m.note || '', placeholder: '如：降压药 / 餐后服用' },
      ],
      onSubmit(data) {
        if (!data.name) { UI.toast('请填写药品名称', 'warn'); return false; }
        data.stock = U.toNum(data.stock, 0);
        data.lowStockAlert = U.toNum(data.lowStockAlert, 7);
        if (isEdit) Store.updateMedicine(m.id, data);
        else Store.addMedicine({ id: U.uid('med'), ...data });
        UI.toast(isEdit ? '已更新' : '已添加', 'success');
      }
    });
  }

  function restockModal(med) {
    UI.formModal({
      title: `购药补库存：${med.name}`,
      okText: '入库',
      fields: [
        { name: 'delta', label: `购入数量（${med.unit || '片'}）`, type: 'number', min: 1, value: 30, required: true },
      ],
      onSubmit(data) {
        const d = U.toNum(data.delta, 0);
        if (d <= 0) { UI.toast('数量需大于 0', 'warn'); return false; }
        Store.adjustStock(med.id, d);
        UI.toast(`已入库 +${d} ${med.unit || '片'}`, 'success');
      }
    });
  }

  function stockBadge(m) {
    const stock = U.toNum(m.stock, 0);
    const low = U.toNum(m.lowStockAlert, 0) || 7;
    if (stock <= 0) return U.h('span', { class: 'badge badge-danger' }, '已用完');
    if (stock <= low) return U.h('span', { class: 'badge badge-warm' }, '库存不足');
    return U.h('span', { class: 'badge' }, '库存充足');
  }

  /** 有效期徽章：快过期 / 已过期 */
  function expiryBadge(m) {
    if (!m.expiry) return null;
    // m.expiry 是 "YYYY-MM"，换算成月末
    const [y, mo] = m.expiry.split('-').map(Number);
    if (!y || !mo) return null;
    const expDate = new Date(y, mo, 0); // 本月最后一天
    const today = new Date();
    const daysLeft = Math.ceil((expDate - today) / 86400000);
    if (daysLeft < 0) return U.h('span', { class: 'badge badge-danger' }, '⚠ 已过期');
    if (daysLeft <= 30) return U.h('span', { class: 'badge badge-warm' }, `${daysLeft}天后到期`);
    return null;
  }

  function card(m) {
    const el = U.h('article', { class: 'med-card' });
    el.appendChild(U.h('div', { class: 'pill-icon' }, '💊'));
    el.appendChild(U.h('div', { class: 'med-name' }, m.name));
    el.appendChild(U.h('div', { class: 'med-desc' },
      `${m.spec || '—'} · ${m.source || '未记录渠道'}${m.note ? ' · ' + m.note : ''}`));
    el.appendChild(U.h('div', { class: 'med-stock' }, [
      U.h('span', {}, `库存 ${U.toNum(m.stock, 0)} ${m.unit || '片'}`),
      U.h('div', { style: { display: 'flex', gap: '4px', flexWrap: 'wrap', justifyContent: 'flex-end' } }, [
        stockBadge(m),
        expiryBadge(m),
      ].filter(Boolean)),
    ]));

    // 饮食禁忌简要提示（只显示第一条）
    const dietTips = Knowledge.detectDietTips(m);
    if (dietTips.length) {
      el.appendChild(U.h('div', { class: 'med-diet' }, [
        U.h('span', { class: 'diet-icon' }, '🍽️'),
        U.h('span', {}, dietTips[0]),
      ]));
    }

    el.appendChild(U.h('div', { class: 'med-actions' }, [
      UI.btn('+ 入库', { variant: 'warm', size: 'sm', onClick: () => restockModal(m) }),
      UI.btn('详情', { variant: 'ghost', size: 'sm', onClick: () => detailModal(m) }),
      UI.btn('编辑', { variant: 'ghost', size: 'sm', onClick: () => medModal(m) }),
      UI.btn('删除', {
        variant: 'danger', size: 'sm',
        onClick: async () => {
          if (await UI.confirm(`删除「${m.name}」将同时清除相关用药计划，确认？`, { danger: true })) {
            Store.removeMedicine(m.id);
            UI.toast('已删除', 'success');
          }
        }
      }),
    ]));
    return el;
  }

  function detailModal(m) {
    const body = U.h('div');
    body.appendChild(U.h('div', { style: { marginBottom: '12px' } }, [
      U.h('div', { style: { fontSize: '18px', fontWeight: '600', marginBottom: '4px' } }, m.name),
      U.h('div', { class: 'text-muted', style: { fontSize: '13px' } },
        `${m.spec || '—'}  ·  库存 ${U.toNum(m.stock, 0)} ${m.unit || '片'}`),
    ]));

    const dietTips = Knowledge.detectDietTips(m);
    if (dietTips.length) {
      const tipBox = U.h('div', { class: 'diet-box' }, [
        U.h('h4', {}, [U.h('span', {}, '🍽️ '), '饮食与用药注意']),
        U.h('ul', {}, dietTips.map(t => U.h('li', {}, t))),
      ]);
      body.appendChild(tipBox);
    } else {
      body.appendChild(U.h('div', { class: 'text-muted', style: { padding: '8px 0' } },
        '暂无该药品的特别饮食禁忌提示，遵医嘱服用即可。'));
    }

    if (m.note) {
      body.appendChild(U.h('div', { class: 'tip-card', style: { marginTop: '12px' } }, [
        U.h('strong', {}, '📝 备注：'), m.note
      ]));
    }

    UI.modal({ title: '药品详情', body });
  }

  /** 冲突警示卡片 */
  function renderInteractionCard() {
    const alerts = Knowledge.detectInteractions(Store.listMedicines());
    if (!alerts.length) return null;
    const wrap = U.h('section', { class: 'card interaction-card' });
    wrap.appendChild(U.h('div', { class: 'card-title' }, [
      U.h('h3', {}, [U.h('span', { class: 'title-icon' }, '⚠️'), `药物相互作用提示（${alerts.length} 项）`]),
      U.h('span', { class: 'badge badge-warm' }, '请咨询医生'),
    ]));
    const list = U.h('div', { class: 'interaction-list' });
    alerts.forEach(a => {
      list.appendChild(U.h('div', { class: 'interaction-item ' + (a.level === 'danger' ? 'danger' : 'warn') }, [
        U.h('div', { class: 'int-icon' }, a.level === 'danger' ? '🚨' : '⚠️'),
        U.h('div', { class: 'int-body' }, [
          U.h('div', { class: 'int-title' }, a.title),
          U.h('div', { class: 'int-desc' }, a.desc),
          U.h('div', { class: 'int-drugs' }, `涉及药品：${a.medA}、${a.medB}`),
        ]),
      ]));
    });
    wrap.appendChild(list);
    wrap.appendChild(U.h('p', { class: 'text-muted', style: { fontSize: '12px', marginTop: '10px' } },
      '💡 本提示基于通用药物相互作用知识，具体用药方案请以医生处方为准。'));
    return wrap;
  }

  window.Pages = window.Pages || {};
  window.Pages.medicine = {
    render(root) {
      const page = U.h('section', { class: 'page' });
      page.appendChild(UI.sectionHeader('我的药箱', '管理药品信息、库存与用药安全',
        UI.btn('+ 添加药品', { onClick: () => medModal() })));

      const list = Store.listMedicines();

      // 库存预警统计
      const low = Store.lowStockMedicines();
      if (low.length) {
        page.appendChild(U.h('div', { class: 'tip-card' }, [
          U.h('strong', {}, `⚠️ 有 ${low.length} 种药品库存不足：`),
          low.map(m => `${m.name}（剩 ${m.stock}${m.unit || '片'}）`).join('、')
        ]));
      }

      // 药物相互作用提醒
      const intCard = renderInteractionCard();
      if (intCard) page.appendChild(intCard);

      if (!list.length) {
        page.appendChild(UI.empty('💊', '药箱空空如也', '添加常用药品，轻松管理库存',
          UI.btn('+ 添加第一个药品', { onClick: () => medModal() })));
      } else {
        const grid = U.h('div', { class: 'med-grid' });
        list.forEach(m => grid.appendChild(card(m)));
        page.appendChild(grid);
      }
      root.appendChild(page);
    }
  };
})();
