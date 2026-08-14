// ReadPos — Background Service Worker
// Handles messaging between popup and content scripts

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({ readpos_enabled: true, readpos_positions: {} });
});

// Listen for messages from popup
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === 'getStats') {
    chrome.storage.local.get(['readpos_positions', 'readpos_enabled'], (data) => {
      const positions = data.readpos_positions || {};
      sendResponse({
        enabled: data.readpos_enabled !== false,
        totalSaved: Object.keys(positions).length,
        positions: positions
      });
    });
    return true;
  }

  if (msg.action === 'toggleEnabled') {
    chrome.storage.local.get(['readpos_enabled'], (data) => {
      const newState = !data.readpos_enabled;
      chrome.storage.local.set({ readpos_enabled: newState }, () => {
        sendResponse({ enabled: newState });
      });
    });
    return true;
  }

  if (msg.action === 'clearAll') {
    chrome.storage.local.set({ readpos_positions: {} }, () => {
      sendResponse({ success: true });
    });
    return true;
  }

  if (msg.action === 'clearSingle') {
    chrome.storage.local.get(['readpos_positions'], (data) => {
      const positions = data.readpos_positions || {};
      delete positions[msg.url];
      chrome.storage.local.set({ readpos_positions: positions }, () => {
        sendResponse({ success: true });
      });
    });
    return true;
  }
});
