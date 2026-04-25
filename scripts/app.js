/* ============================================
 * app.js —— 应用入口与路由（命名空间：window.App）
 *  负责：
 *    - 启动：seed 数据、绑定导航事件、渲染默认页
 *    - 路由：根据 page key 调用 Pages[xxx].render()
 *    - 全局事件：通知按钮、用户胶囊、store 变更刷新
 * ============================================ */
(function () {
  'use strict';

  const App = {
    currentPage: 'dashboard',

    init() {
      // 1) 首次访问填充示例数据
      Store.seedIfNeeded();

      // 1.5) 根据设置恢复适老化模式
      const s = Store.getSettings();
      if (s.largeFont) document.body.classList.add('large-font');

      // 2) 同步顶部用户信息
      this.refreshUserChip();

      // 3) 绑定导航
      this.bindNav();

      // 4) 通知按钮
      this.bindNotifyButton();

      // 5) 用户胶囊点击 -> 进入档案页
      const chip = document.getElementById('userChip');
      if (chip) chip.addEventListener('click', () => this.navigate('profile'));

      // 6) 监听数据变化，刷新当前页（部分页签依赖跨模块数据）
      window.addEventListener('store:change', U.debounce(() => {
        this.refreshUserChip();
        this.render(this.currentPage);
      }, 80));

      // 7) 启动提醒子系统（服药定时器 + 临近复诊推送 + 日切重调度）
      Notify.bootstrap();

      // 8) 默认渲染首页
      this.navigate('dashboard');
    },

    /** 刷新顶部用户信息 */
    refreshUserChip() {
      const p = Store.getProfile();
      const name = (p && p.name) ? p.name : '未设置';
      const avatar = (p && p.avatar) ? p.avatar : '👵';
      const elName = document.getElementById('userName');
      const elAv = document.getElementById('userAvatar');
      if (elName) elName.textContent = name;
      if (elAv) elAv.textContent = avatar;

      // 同步通知按钮状态
      const btn = document.getElementById('btnEnableNotify');
      if (btn) {
        if (Notify.isGranted()) btn.classList.add('notify-on');
        else btn.classList.remove('notify-on');
      }
    },

    bindNav() {
      U.$$('.nav-item').forEach(btn => {
        btn.addEventListener('click', () => this.navigate(btn.dataset.page));
      });
      U.$$('.tab-item').forEach(btn => {
        btn.addEventListener('click', () => this.navigate(btn.dataset.page));
      });
    },

    bindNotifyButton() {
      const btn = document.getElementById('btnEnableNotify');
      if (!btn) return;
      btn.addEventListener('click', async () => {
        if (!Notify.isSupported()) {
          UI.toast('当前浏览器不支持通知功能', 'warn');
          return;
        }
        const result = await Notify.requestPermission();
        if (result === 'granted') {
          btn.classList.add('notify-on');
          Store.saveSettings({ notifyEnabled: true });
          UI.toast('已开启提醒通知 ✅', 'success');
          Notify.scheduleTodayMedReminders();
          Notify.pushUpcomingRevisitsOnce();
        } else if (result === 'denied') {
          UI.toast('通知权限被拒绝，可在浏览器设置中重新开启', 'warn', 4000);
        } else {
          UI.toast('暂未授权通知', 'warn');
        }
      });
    },

    /** 切换页面 */
    navigate(page) {
      if (!page) page = 'dashboard';
      this.currentPage = page;

      // 更新导航高亮
      U.$$('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.page === page));
      U.$$('.tab-item').forEach(b => b.classList.toggle('active', b.dataset.page === page));

      this.render(page);
    },

    render(page) {
      const content = document.getElementById('content');
      if (!content) return;
      content.innerHTML = '';

      const Pages = window.Pages || {};
      const renderer = Pages[page];
      if (!renderer || typeof renderer.render !== 'function') {
        content.appendChild(UI.empty('🌱', '页面建设中', '该模块即将上线，敬请期待'));
        return;
      }
      try {
        renderer.render(content, this);
      } catch (e) {
        console.error('[render]', page, e);
        content.appendChild(UI.empty('😢', '页面加载失败', String(e && e.message || e)));
      }
    },
  };

  // Pages 命名空间，由各 page 脚本注册自身
  window.Pages = window.Pages || {};
  window.App = App;

  document.addEventListener('DOMContentLoaded', () => App.init());
})();
