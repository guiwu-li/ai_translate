import { setupMessageRouter } from '../background/message-router';
import { CONTEXT_MENU_TRANSLATE_SELECTION } from '../shared/constants';

export default defineBackground(() => {
  setupMessageRouter();

  chrome.runtime.onInstalled.addListener(() => {
    chrome.contextMenus.create({
      id: CONTEXT_MENU_TRANSLATE_SELECTION,
      title: '翻译选中文本',
      contexts: ['selection'],
    });
  });

  chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId !== CONTEXT_MENU_TRANSLATE_SELECTION || !tab?.id) {
      return;
    }

    void chrome.tabs.sendMessage(tab.id, {
      type: 'BT_TRANSLATE_SELECTION_FROM_CONTEXT',
      payload: {
        text: info.selectionText ?? '',
      },
    });
  });
});

