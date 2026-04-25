/* ============================================
 * ui.js —— 通用 UI 组件（命名空间：window.UI）
 *  - Toast / Modal / confirm
 *  - 表单工具：formRow / serializeForm / mountFormModal
 *  - 通用模板：empty / sectionHeader / btnRow
 * ============================================ */
(function () {
  'use strict';

  const UI = {};
  const toastRoot = () => document.getElementById('toastRoot');
  const modalRoot = () => document.getElementById('modalRoot');

  /* —— Toast —— */
  UI.toast = function (msg, type = '', duration = 2500) {
    const root = toastRoot();
    if (!root) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => {
      el.style.transition = 'opacity .3s, transform .3s';
      el.style.opacity = '0';
      el.style.transform = 'translateY(-8px)';
      setTimeout(() => el.remove(), 300);
    }, duration);
  };

  /* —— 基础 Modal —— */
  UI.modal = function (cfg = {}) {
    const root = modalRoot();
    if (!root) return { close() {} };
    root.innerHTML = '';
    root.setAttribute('aria-hidden', 'false');

    const mask = U.h('div', { class: 'modal-mask' });
    const modal = U.h('div', { class: 'modal' });

    const header = U.h('div', { class: 'modal-header' }, [
      U.h('h3', {}, cfg.title || ''),
    ]);
    const closeBtn = U.h('button', { class: 'modal-close', 'aria-label': '关闭' }, '×');
    header.appendChild(closeBtn);

    const body = U.h('div', { class: 'modal-body' });
    if (cfg.body instanceof Node) body.appendChild(cfg.body);
    else if (typeof cfg.body === 'string') body.innerHTML = cfg.body;

    modal.appendChild(header);
    modal.appendChild(body);

    if (cfg.footer) {
      const footer = U.h('div', { class: 'modal-footer' });
      if (cfg.footer instanceof Node) footer.appendChild(cfg.footer);
      else footer.innerHTML = cfg.footer;
      modal.appendChild(footer);
    }

    root.appendChild(mask);
    root.appendChild(modal);

    function close() {
      root.innerHTML = '';
      root.setAttribute('aria-hidden', 'true');
      if (typeof cfg.onClose === 'function') cfg.onClose();
    }
    closeBtn.addEventListener('click', close);
    mask.addEventListener('click', close);
    // ESC 关闭
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey, { once: true });

    return { close, modal, body };
  };

  /* —— 确认框 —— */
  UI.confirm = function (message, opts = {}) {
    const { title = '请确认', okText = '确定', cancelText = '取消', danger = false } = opts;
    return new Promise((resolve) => {
      const body = U.h('p', { style: { lineHeight: '1.6' } }, message);
      const footer = U.h('div', { style: { display: 'flex', gap: '12px' } });
      const btnCancel = U.h('button', { class: 'btn btn-ghost' }, cancelText);
      const btnOk = U.h('button', { class: 'btn ' + (danger ? 'btn-danger' : 'btn-primary') }, okText);
      footer.append(btnCancel, btnOk);

      const m = UI.modal({ title, body, footer });
      btnCancel.onclick = () => { m.close(); resolve(false); };
      btnOk.onclick = () => { m.close(); resolve(true); };
    });
  };

  /* —— 表单工具 —— */

  /**
   * 创建一个表单字段行
   * @param {Object} cfg
   *   - label   / name / type ('text'|'number'|'date'|'time'|'textarea'|'select')
   *   - value   默认值
   *   - required / placeholder / min / max / step
   *   - options Array<{value,label}>  (type=select)
   */
  UI.formRow = function (cfg) {
    const id = U.uid('f');
    const row = U.h('div', { class: 'form-row' });
    if (cfg.label) {
      row.appendChild(U.h('label', { for: id }, [
        cfg.label, cfg.required ? U.h('span', { class: 'req' }, '*') : null,
      ]));
    }
    let input;
    const common = {
      id, name: cfg.name, class: cfg.type === 'textarea' ? 'textarea' : (cfg.type === 'select' ? 'select' : 'input'),
      placeholder: cfg.placeholder || '',
    };
    if (cfg.required) common.required = true;
    if (cfg.min != null) common.min = cfg.min;
    if (cfg.max != null) common.max = cfg.max;
    if (cfg.step != null) common.step = cfg.step;

    if (cfg.type === 'textarea') {
      input = U.h('textarea', common, cfg.value != null ? String(cfg.value) : '');
    } else if (cfg.type === 'select') {
      input = U.h('select', common, (cfg.options || []).map(opt =>
        U.h('option', { value: opt.value, selected: String(opt.value) === String(cfg.value || '') ? true : false }, opt.label)
      ));
    } else {
      input = U.h('input', { type: cfg.type || 'text', value: cfg.value != null ? cfg.value : '', ...common });
    }
    row.appendChild(input);
    if (cfg.help) row.appendChild(U.h('small', { class: 'text-muted', style: { fontSize: '12px' } }, cfg.help));
    return row;
  };

  /** 把 form 序列化为对象 */
  UI.serializeForm = function (form) {
    const fd = new FormData(form);
    const obj = {};
    for (const [k, v] of fd.entries()) {
      if (k.endsWith('[]')) {
        const key = k.slice(0, -2);
        (obj[key] = obj[key] || []).push(v);
      } else if (obj[k] !== undefined) {
        obj[k] = [].concat(obj[k], v);
      } else {
        obj[k] = v;
      }
    }
    return obj;
  };

  /**
   * 一键创建带提交按钮的表单 Modal
   * @param {Object} cfg
   *   - title:     模态标题
   *   - fields:    Array  formRow 配置
   *   - extra:     可选：额外内容（HTMLElement），插在字段下方
   *   - onSubmit:  function(data, helpers) 返回 false 阻止关闭
   *   - okText / cancelText
   */
  UI.formModal = function (cfg) {
    const form = U.h('form', { class: 'form-stack' });
    (cfg.fields || []).forEach(f => form.appendChild(UI.formRow(f)));
    if (cfg.extra instanceof Node) form.appendChild(cfg.extra);

    const btnCancel = U.h('button', { type: 'button', class: 'btn btn-ghost' }, cfg.cancelText || '取消');
    const btnOk = U.h('button', { type: 'submit', class: 'btn btn-primary' }, cfg.okText || '保存');
    const footer = U.h('div', { style: { display: 'flex', gap: '12px' } }, [btnCancel, btnOk]);

    const m = UI.modal({ title: cfg.title, body: form, footer });
    btnCancel.onclick = () => m.close();

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const data = UI.serializeForm(form);
      try {
        const ret = await cfg.onSubmit(data, { close: m.close, form });
        if (ret !== false) m.close();
      } catch (err) {
        console.error(err);
        UI.toast(err && err.message ? err.message : '保存失败', 'error');
      }
    });

    // 自动聚焦第一个输入
    setTimeout(() => {
      const first = form.querySelector('input, textarea, select');
      if (first) first.focus();
    }, 50);

    return m;
  };

  /* —— 模板片段 —— */
  UI.empty = function (emoji, title, desc, action) {
    const wrap = U.h('div', { class: 'empty-state' }, [
      U.h('span', { class: 'emoji' }, emoji),
      U.h('h4', {}, title),
      desc ? U.h('p', {}, desc) : null,
    ]);
    if (action instanceof Node) wrap.appendChild(action);
    return wrap;
  };

  UI.sectionHeader = function (title, desc, actions) {
    const head = U.h('div', { class: 'page-header' }, [
      U.h('div', { class: 'page-title' }, [
        U.h('h2', {}, title),
        desc ? U.h('p', {}, desc) : null,
      ]),
    ]);
    if (actions) {
      const wrap = U.h('div', { class: 'page-actions' });
      (Array.isArray(actions) ? actions : [actions]).forEach(a => a && wrap.appendChild(a));
      head.appendChild(wrap);
    }
    return head;
  };

  UI.btn = function (text, opts = {}) {
    const { variant = 'primary', size, onClick, icon } = opts;
    const cls = ['btn', `btn-${variant}`];
    if (size) cls.push(`btn-${size}`);
    const el = U.h('button', { class: cls.join(' '), type: opts.type || 'button' });
    if (icon) el.appendChild(U.h('span', {}, icon));
    el.appendChild(document.createTextNode(text));
    if (onClick) el.addEventListener('click', onClick);
    return el;
  };

  /** 简易 tabs：返回 { el, panel(name), select(name) } */
  UI.tabs = function (items, defaultKey) {
    const head = U.h('div', { class: 'tabs-head', style: {
      display: 'flex', gap: '6px', padding: '4px',
      background: 'var(--color-bg)', borderRadius: 'var(--radius-pill)',
      width: 'fit-content', marginBottom: '16px'
    }});
    const panels = {};
    const buttons = {};
    items.forEach(it => {
      const btn = U.h('button', { class: 'btn btn-sm', style: {
        borderRadius: 'var(--radius-pill)', background: 'transparent', color: 'var(--color-text-secondary)'
      }}, it.label);
      btn.addEventListener('click', () => select(it.key));
      buttons[it.key] = btn;
      head.appendChild(btn);
      const panel = U.h('div', { class: 'tabs-panel hidden' });
      panels[it.key] = panel;
    });

    const wrap = U.h('div');
    wrap.appendChild(head);
    Object.values(panels).forEach(p => wrap.appendChild(p));

    function select(key) {
      Object.entries(panels).forEach(([k, p]) => p.classList.toggle('hidden', k !== key));
      Object.entries(buttons).forEach(([k, b]) => {
        if (k === key) {
          b.style.background = 'var(--color-primary)';
          b.style.color = '#fff';
        } else {
          b.style.background = 'transparent';
          b.style.color = 'var(--color-text-secondary)';
        }
      });
    }
    select(defaultKey || items[0].key);

    return { el: wrap, panel: (k) => panels[k], select };
  };

  window.UI = UI;
})();
