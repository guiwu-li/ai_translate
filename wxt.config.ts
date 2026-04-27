import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  extensionApi: 'chrome',
  manifest: {
    name: '语桥AI轻译',
    short_name: '语桥AI轻译',
    description: '一个简约风的多语言浏览器翻译插件。',
    permissions: ['storage', 'activeTab', 'scripting', 'contextMenus', 'tabs'],
    host_permissions: ['<all_urls>'],
    action: {
      default_title: '语桥AI轻译',
      default_icon: {
        16: 'icons/icon-16.png',
        32: 'icons/icon-32.png',
      },
    },
    icons: {
      16: 'icons/icon-16.png',
      32: 'icons/icon-32.png',
      48: 'icons/icon-48.png',
      128: 'icons/icon-128.png',
    },
    options_ui: {
      page: 'options.html',
      open_in_tab: true,
    },
  },
});
