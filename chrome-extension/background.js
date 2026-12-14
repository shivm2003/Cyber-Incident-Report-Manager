/**
 * Cyber Incident AI Threat Brief Bridge - Background Service Worker
 * Acts as a secure, CSP-unrestricted network proxy between ChatGPT and localhost:8000.
 */

console.log("[CyberIncidentBridge:Worker] Background service worker initialized");

// Handle messages from content script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "api_fetch") {
    const { url, options = {} } = request;
    
    // Ensure timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    fetch(url, { ...options, signal: controller.signal })
      .then(async (response) => {
        clearTimeout(timeoutId);
        const text = await response.text();
        let json = null;
        try {
          json = JSON.parse(text);
        } catch (e) {
          // not JSON
        }
        sendResponse({
          ok: response.ok,
          status: response.status,
          statusText: response.statusText,
          data: json !== null ? json : text
        });
      })
      .catch((err) => {
        clearTimeout(timeoutId);
        console.error("[CyberIncidentBridge:Worker] Fetch failed:", url, err);
        sendResponse({
          ok: false,
          status: 0,
          error: err.name === "AbortError" ? "Request timed out" : (err.message || "Network request failed")
        });
      });

    return true; // Keep message port open for async response
  }

  if (request.action === "save_active_session") {
    chrome.storage.local.set({ activeIncidentId: request.incidentId, timestamp: Date.now() }, () => {
      sendResponse({ ok: true });
    });
    return true;
  }

  if (request.action === "get_active_session") {
    chrome.storage.local.get(["activeIncidentId", "timestamp"], (res) => {
      // Valid for 20 minutes
      if (res.activeIncidentId && res.timestamp && (Date.now() - res.timestamp < 20 * 60 * 1000)) {
        sendResponse({ ok: true, incidentId: res.activeIncidentId });
      } else {
        sendResponse({ ok: false, incidentId: null });
      }
    });
    return true;
  }
});

