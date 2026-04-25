/* ============================================
 * profile.js —— 我的档案
 *  - 基础信息（姓名/年龄/性别/过敏/紧急联系人）
 *  - 慢性病标签管理
 *  - 成就徽章墙
 *  - 偏好设置（适老化大字模式）
 *  - 数据导入 / 导出 / 重置
 * ============================================ */
(function () {
  'use strict';

  function editProfileModal() {
    const p = Store.getProfile();
    UI.formModal({
      title: '编辑基础信息',
      fields: [
        { name: 'avatar', label: '头像表情', value: p.avatar || '👵', placeholder: '如：👵 👴 🧓', help: '可直接粘贴一个 Emoji' },
        { name: 'name', label: '姓名', required: true, value: p.name || '' },
        { name: 'age', label: '年龄', type: 'number', value: p.age || '', min: 0, max: 120 },
        { name: 'gender', label: '性别', type: 'select', value: p.gender || '', options: [
          { value: '', label: '未填写' }, { value: '男', label: '男' }, { value: '女', label: '女' }
        ]},
        { name: 'allergy', label: '过敏史', type: 'textarea', value: p.allergy || '', placeholder: '如：青霉素过敏、海鲜过敏' },
        { name: 'emergencyContact', label: '紧急联系人', value: p.emergencyContact || '', placeholder: '姓名 + 电话' },
      ],
      onSubmit(data) {
        if (!data.name) { UI.toast('请填写姓名', 'warn'); return false; }
        Store.saveProfile(data);
        UI.toast('已保存 ✅', 'success');
      }
    });
  }

  function addDiseaseModal() {
    UI.formModal({
      title: '添加慢性病',
      fields: [
        { name: 'name', label: '疾病名称', required: true, placeholder: '如：高血压、糖尿病、冠心病' },
        { name: 'since', label: '确诊时间', type: 'month', value: U.fmtDate(new Date()).slice(0,7) },
        { name: 'note', label: '备注说明', type: 'textarea', placeholder: '如：分级、并发症' },
      ],
      onSubmit(data) {
        if (!data.name) { UI.toast('请填写疾病名称', 'warn'); return false; }
        Store.addDisease({ id: U.uid('dis'), ...data });
        UI.toast('已添加 ✅', 'success');
      }
    });
  }

  function renderProfileCard() {
    const p = Store.getProfile();
    const card = U.h('section', { class: 'card profile-info-card' });
    card.appendChild(U.h('div', { class: 'card-title' }, [
      U.h('h3', {}, [U.h('span', { class: 'title-icon' }, '👤'), '基础信息']),
      UI.btn('编辑', { variant: 'ghost', size: 'sm', onClick: editProfileModal }),
    ]));

    // 头像大展示
    const avatarRow = U.h('div', { class: 'profile-avatar-row' }, [
      U.h('div', { class: 'profile-avatar' }, p.avatar || '👵'),
      U.h('div', { class: 'profile-main' }, [
        U.h('div', { class: 'profile-name' }, p.name || '未设置'),
        U.h('div', { class: 'profile-sub' },
          `${p.age ? p.age + ' 岁' : ''}${p.age && p.gender ? ' · ' : ''}${p.gender || ''}` || '补充信息以获得更好体验'),
      ]),
    ]);
    card.appendChild(avatarRow);

    const rows = [
      ['过敏史', p.allergy || '无'],
      ['紧急联系人', p.emergencyContact || '未填写'],
    ];
    const grid = U.h('div', { style: { display: 'grid', gridTemplateColumns: '80px 1fr', rowGap: '10px', columnGap: '16px', fontSize: '14px' } });
    rows.forEach(([k, v]) => {
      grid.append(
        U.h('div', { class: 'text-muted' }, k),
        U.h('div', { class: 'text-secondary' }, v)
      );
    });
    card.appendChild(grid);

    // 紧急 SOS 按钮
    if (p.emergencyContact) {
      const match = String(p.emergencyContact).match(/(\+?\d[\d\- ]{6,})/);
      const tel = match ? match[1].replace(/[\- ]/g, '') : '';
      const sosBtn = U.h('a', {
        class: 'btn btn-danger btn-block sos-btn',
        href: tel ? 'tel:' + tel : 'javascript:void(0)',
        style: { marginTop: '12px', textDecoration: 'none' },
        onclick: () => {
          if (!tel) UI.toast('紧急联系人未填写电话号码', 'warn');
        }
      }, `🆘 一键联系 ${p.emergencyContact.split(/[：:]/)[0] || '紧急联系人'}`);
      card.appendChild(sosBtn);
    }
    return card;
  }

  function renderDiseasesCard() {
    const list = Store.listDiseases();
    const card = U.h('section', { class: 'card' });
    card.appendChild(U.h('div', { class: 'card-title' }, [
      U.h('h3', {}, [U.h('span', { class: 'title-icon' }, '🏷️'), '慢性病管理']),
      UI.btn('+ 添加', { variant: 'secondary', size: 'sm', onClick: addDiseaseModal }),
    ]));
    if (!list.length) {
      card.appendChild(UI.empty('📝', '还没有慢性病记录', '添加后可以更好地管理用药和复诊'));
      return card;
    }
    const tags = U.h('div', { class: 'disease-tags' });
    list.forEach(d => {
      const tag = U.h('span', { class: 'disease-tag' }, [
        `${d.name}${d.since ? ' · ' + d.since : ''}`,
        U.h('span', {
          class: 'x',
          title: '删除',
          onclick: async () => {
            if (await UI.confirm(`确认删除「${d.name}」？`, { danger: true })) {
              Store.removeDisease(d.id);
              UI.toast('已删除', 'success');
            }
          }
        }, '×'),
      ]);
      tags.appendChild(tag);
    });
    card.appendChild(tags);
    if (list.some(d => d.note)) {
      const notes = U.h('div', { style: { marginTop: '16px' } });
      list.filter(d => d.note).forEach(d => {
        notes.appendChild(U.h('div', {
          style: { fontSize: '13px', color: 'var(--color-text-secondary)', padding: '6px 0' }
        }, `· ${d.name}：${d.note}`));
      });
      card.appendChild(notes);
    }
    return card;
  }

  /** 成就徽章墙 */
  function renderBadgeWall() {
    const summary = Achievements.summary();
    const card = U.h('section', { class: 'card badge-wall' });
    card.appendChild(U.h('div', { class: 'card-title' }, [
      U.h('h3', {}, [U.h('span', { class: 'title-icon' }, '🏅'), '成就徽章']),
      U.h('span', { class: 'badge' }, `${summary.unlocked} / ${summary.total}`),
    ]));

    card.appendChild(U.h('p', { class: 'text-muted', style: { fontSize: '13px', marginBottom: '14px' } },
      '坚持每一次打卡，都是对健康的温柔以待 💚'));

    const grid = U.h('div', { class: 'badge-grid' });
    summary.list.forEach(b => {
      const pct = Math.min(100, b.target ? Math.round((b.progress / b.target) * 100) : 0);
      const tile = U.h('div', {
        class: 'badge-tile' + (b.unlocked ? ' unlocked' : ''),
        title: `${b.name} - ${b.desc}`
      }, [
        U.h('div', { class: 'bt-icon' }, b.icon),
        U.h('div', { class: 'bt-name' }, b.name),
        U.h('div', { class: 'bt-desc' }, b.desc),
        b.unlocked
          ? U.h('div', { class: 'bt-done' }, '✓ 已解锁')
          : U.h('div', { class: 'bt-prog' }, [
              U.h('div', { class: 'bt-prog-bar' }, [
                U.h('div', { class: 'bt-prog-fill', style: { width: pct + '%' } })
              ]),
              U.h('div', { class: 'bt-prog-text' }, `${b.progress}/${b.target}`),
            ])
      ]);
      grid.appendChild(tile);
    });
    card.appendChild(grid);
    return card;
  }

  /** 偏好设置（适老化 + 通知） */
  function renderPreferenceCard() {
    const s = Store.getSettings();
    const card = U.h('section', { class: 'card' });
    card.appendChild(U.h('div', { class: 'card-title' }, [
      U.h('h3', {}, [U.h('span', { class: 'title-icon' }, '⚙️'), '偏好设置']),
    ]));

    const rows = U.h('div', { class: 'pref-list' });

    // 适老化大字模式
    const largeOn = !!s.largeFont;
    const rowLarge = U.h('div', { class: 'pref-item' }, [
      U.h('div', { class: 'pi-body' }, [
        U.h('div', { class: 'pi-title' }, '👴 适老化大字模式'),
        U.h('div', { class: 'pi-desc' }, '字号放大、按钮加粗，让爸妈看得更清楚'),
      ]),
      (function () {
        const sw = U.h('label', { class: 'switch' });
        const inp = U.h('input', { type: 'checkbox' });
        if (largeOn) inp.checked = true;
        inp.addEventListener('change', () => {
          Store.saveSettings({ largeFont: inp.checked });
          document.body.classList.toggle('large-font', inp.checked);
          UI.toast(inp.checked ? '已开启大字模式' : '已关闭大字模式', 'success');
        });
        sw.append(inp, U.h('span', { class: 'switch-slider' }));
        return sw;
      })(),
    ]);
    rows.appendChild(rowLarge);

    // 通知开关
    const notifyOn = Notify.isGranted();
    const rowNotify = U.h('div', { class: 'pref-item' }, [
      U.h('div', { class: 'pi-body' }, [
        U.h('div', { class: 'pi-title' }, '🔔 服药与复诊提醒'),
        U.h('div', { class: 'pi-desc' }, notifyOn
          ? '浏览器通知权限已授权，将按计划推送提醒'
          : '点击开启浏览器通知权限，到点会弹出提醒'),
      ]),
      UI.btn(notifyOn ? '已开启 ✓' : '立即开启', {
        variant: notifyOn ? 'secondary' : 'primary',
        size: 'sm',
        onClick: async () => {
          if (notifyOn) { UI.toast('已经开启啦～', 'success'); return; }
          const res = await Notify.requestPermission();
          if (res === 'granted') {
            Store.saveSettings({ notifyEnabled: true });
            UI.toast('通知已开启 ✅', 'success');
            Notify.scheduleTodayMedReminders();
          } else {
            UI.toast('未授权通知，请在浏览器设置中开启', 'warn', 3500);
          }
        }
      }),
    ]);
    rows.appendChild(rowNotify);

    card.appendChild(rows);
    return card;
  }

  function renderDataCard() {
    const card = U.h('section', { class: 'card' });
    card.appendChild(U.h('div', { class: 'card-title' }, [
      U.h('h3', {}, [U.h('span', { class: 'title-icon' }, '🗂️'), '数据管理']),
    ]));
    const row = U.h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px' } });
    row.appendChild(UI.btn('导出数据', {
      variant: 'secondary',
      onClick: () => {
        U.downloadJSON(`慢病管家数据_${U.fmtDate(new Date())}.json`, Store.exportAll());
        UI.toast('导出成功 ✅', 'success');
      }
    }));

    const importBtn = UI.btn('导入数据', { variant: 'secondary', onClick: () => input.click() });
    const input = U.h('input', {
      type: 'file', accept: '.json', style: { display: 'none' },
      onchange: async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        try {
          const data = await U.readFileAsJSON(f);
          if (!await UI.confirm('导入将覆盖现有数据，是否继续？', { danger: true })) return;
          Store.importAll(data);
          UI.toast('导入成功 ✅', 'success');
        } catch (err) {
          UI.toast('导入失败：文件格式错误', 'error');
        }
      }
    });
    row.appendChild(importBtn);
    row.appendChild(input);

    row.appendChild(UI.btn('重置所有数据', {
      variant: 'danger',
      onClick: async () => {
        if (!await UI.confirm('重置后将清空所有数据并恢复示例，此操作不可撤销。', { danger: true, okText: '确认重置' })) return;
        Store.resetAll();
        Store.seedIfNeeded();
        UI.toast('已重置为示例数据', 'success');
      }
    }));
    card.appendChild(row);

    card.appendChild(U.h('p', { class: 'tip-card', style: { marginTop: '16px' } }, [
      U.h('strong', {}, '💡 温馨提示：'),
      '所有数据均保存在您的浏览器本地，不会上传到任何服务器。建议定期导出备份，以防清除浏览器数据造成丢失。'
    ]));
    return card;
  }

  window.Pages = window.Pages || {};
  window.Pages.profile = {
    render(root) {
      const page = U.h('section', { class: 'page' });
      page.appendChild(UI.sectionHeader('我的档案', '管理个人信息、偏好设置与成就'));

      const grid = U.h('div', { class: 'profile-grid' });
      grid.append(renderProfileCard(), renderDiseasesCard());
      page.appendChild(grid);

      // 徽章墙
      page.appendChild(U.h('div', { style: { marginTop: '16px' } }, [renderBadgeWall()]));

      // 偏好 + 数据
      const grid2 = U.h('div', { class: 'profile-grid', style: { marginTop: '16px' } });
      grid2.append(renderPreferenceCard(), renderDataCard());
      page.appendChild(grid2);

      root.appendChild(page);
    }
  };
})();
