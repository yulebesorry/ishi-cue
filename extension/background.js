/**
 * Background service worker.
 *
 * 1. On install/update/reload, inject the content scripts into every
 *    already-open tab. Chrome only auto-injects into pages loaded after
 *    installation, which otherwise makes a fresh install look broken.
 * 2. Name a color: start the picker from the keyboard shortcut, and take the
 *    screenshot the picker reads (content scripts can't capture the tab).
 */

'use strict';

const SCRIPTS = ['colornames.js', 'content.js', 'picker.js'];

chrome.runtime.onInstalled.addListener(async () => {
  const tabs = await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] });
  for (const tab of tabs) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id, allFrames: true },
        files: SCRIPTS,
      });
    } catch {
      // Restricted pages (Web Store, chrome://, discarded tabs): skip quietly.
    }
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'name-a-color') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) startPicker(tab.id);
});

async function startPicker(tabId) {
  try {
    await chrome.tabs.sendMessage(tabId, { type: 'icue-pick' });
  } catch {
    // Content script missing (tab opened before install): inject, then retry.
    await chrome.scripting.executeScript({ target: { tabId }, files: SCRIPTS });
    await chrome.tabs.sendMessage(tabId, { type: 'icue-pick' });
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === 'icue-start-picker') {
    startPicker(msg.tabId).then(() => sendResponse({ ok: true }), (e) => sendResponse({ ok: false, error: String(e) }));
    return true;
  }
  if (msg && msg.type === 'icue-capture' && sender.tab) {
    chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: 'png' })
      .then((dataUrl) => sendResponse({ dataUrl }), (e) => sendResponse({ error: String(e) }));
    return true; // async response
  }
});
