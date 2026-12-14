/**
 * Cyber Incident AI Threat Brief Bridge - Content Script
 * Runs at document_start to capture URL parameters before Next.js hydration.
 * Provides resilient DOM injection, active session fallback, and 100% automated DB export.
 */

(function () {
  console.log("[CyberIncidentBridge] Script loaded on ChatGPT at:", window.location.href);

  const DEFAULT_API_BASE = "http://localhost:8000/api";
  let activeIncidentId = null;
  let cachedPrompt = null;
  let cachedTitle = null;
  let isAutomating = false;

  // 1. Immediately capture incident parameters from URL before Next.js clears them
  function extractIncidentFromUrl() {
    try {
      const hash = window.location.hash.substring(1);
      const hashParams = new URLSearchParams(hash);
      if (hashParams.get("incident_id")) {
        const id = hashParams.get("incident_id");
        sessionStorage.setItem("cyber_bridge_incident_id", id);
        return id;
      }

      const searchParams = new URLSearchParams(window.location.search);
      if (searchParams.get("incident_id")) {
        const id = searchParams.get("incident_id");
        sessionStorage.setItem("cyber_bridge_incident_id", id);
        return id;
      }

      // Check session storage from previous page transition
      const stored = sessionStorage.getItem("cyber_bridge_incident_id");
      if (stored) return stored;
    } catch (e) {
      console.warn("[CyberIncidentBridge] URL parse error:", e);
    }
    return null;
  }

  activeIncidentId = extractIncidentFromUrl();
  console.log("[CyberIncidentBridge] Initial incident ID detected:", activeIncidentId);

  // 2. Network Relay via Background Service Worker (Bypasses page CSP and Mixed-Content blocks)
  function bgFetch(url, options = {}) {
    return new Promise((resolve, reject) => {
      if (chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({ action: "api_fetch", url, options }, (response) => {
          if (chrome.runtime.lastError) {
            return reject(new Error(chrome.runtime.lastError.message));
          }
          if (!response) {
            return reject(new Error("No response from extension background worker"));
          }
          if (!response.ok) {
            const err = response.data?.detail || response.error || `HTTP ${response.status}`;
            return reject(new Error(err));
          }
          resolve(response.data);
        });
      } else {
        // Direct fetch fallback
        fetch(url, options)
          .then(async (r) => {
            const t = await r.text();
            let d;
            try { d = JSON.parse(t); } catch (e) { d = t; }
            if (!r.ok) reject(new Error(d?.detail || `HTTP ${r.status}`));
            else resolve(d);
          })
          .catch(reject);
      }
    });
  }

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  // 3. Floating Neon HUD UI
  let hud = null;
  function ensureHud() {
    if (document.getElementById("cyber-incident-hud")) {
      hud = document.getElementById("cyber-incident-hud");
      return;
    }

    hud = document.createElement("div");
    hud.id = "cyber-incident-hud";
    hud.style.cssText = `
      position: fixed;
      top: 16px;
      right: 16px;
      z-index: 2147483647;
      background: rgba(10, 15, 29, 0.95);
      border: 1px solid #00f2ff;
      border-radius: 14px;
      box-shadow: 0 10px 40px rgba(0, 242, 255, 0.35);
      padding: 16px 20px;
      color: #ffffff;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 13px;
      width: 360px;
      backdrop-filter: blur(16px);
      box-sizing: border-box;
      transition: all 0.3s ease;
    `;

    hud.innerHTML = `
      <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
        <div style="display: flex; align-items: center; gap: 8px;">
          <span style="display: inline-block; width: 10px; height: 10px; border-radius: 50%; background: #00f2ff; box-shadow: 0 0 10px #00f2ff;" id="hud-pulse"></span>
          <strong style="color: #00f2ff; text-transform: uppercase; font-size: 11px; letter-spacing: 1px;">Threat Intel Auto-Pilot</strong>
        </div>
        <span style="font-size: 11px; color: #94a3b8; font-weight: 600;" id="hud-badge">Incident #${activeIncidentId || "..."}</span>
      </div>

      <div id="hud-status" style="font-weight: 700; color: #f8fafc; font-size: 13.5px; margin-bottom: 4px;">Connecting to backend...</div>
      <div id="hud-detail" style="font-size: 11.5px; color: #94a3b8; line-height: 1.4; min-height: 18px;">Locating incident session...</div>
      
      <div style="margin-top: 10px; width: 100%; height: 5px; background: rgba(255,255,255,0.12); border-radius: 3px; overflow: hidden;">
        <div id="hud-progress-bar" style="width: 15%; height: 100%; background: #00f2ff; transition: width 0.3s ease;"></div>
      </div>

      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 14px;">
        <button id="hud-inject-btn" style="background: #00f2ff; color: #020617; border: none; border-radius: 6px; padding: 7px 10px; font-weight: 800; font-size: 11.5px; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 4px;">
          ⚡ Inject & Send
        </button>
        <button id="hud-copy-btn" style="background: rgba(255,255,255,0.08); color: #cbd5e1; border: 1px solid rgba(255,255,255,0.15); border-radius: 6px; padding: 7px 10px; font-weight: 600; font-size: 11.5px; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 4px;">
          📋 Copy Prompt
        </button>
      </div>

      <div style="margin-top: 8px;">
        <button id="hud-export-btn" style="width: 100%; background: rgba(16, 185, 129, 0.15); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.3); border-radius: 6px; padding: 6px 10px; font-weight: 700; font-size: 11px; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 6px;">
          📥 Export Output to Database Now
        </button>
      </div>
    `;

    document.body.appendChild(hud);

    // Event listeners
    document.getElementById("hud-inject-btn").addEventListener("click", () => {
      runFullAutomation(true);
    });

    document.getElementById("hud-copy-btn").addEventListener("click", () => {
      if (cachedPrompt) {
        navigator.clipboard.writeText(cachedPrompt).then(() => {
          updateHudStatus("Copied to Clipboard!", "You can paste directly with Ctrl+V", 50);
        });
      } else {
        fetchPromptAndSetup().then(() => {
          if (cachedPrompt) {
            navigator.clipboard.writeText(cachedPrompt);
            updateHudStatus("Copied to Clipboard!", "You can paste directly with Ctrl+V", 50);
          }
        });
      }
    });

    document.getElementById("hud-export-btn").addEventListener("click", async () => {
      try {
        updateHudStatus("Exporting Current Output...", "Reading assistant message...", 90);
        const text = extractAssistantResponse();
        await exportToDatabase(text);
      } catch (err) {
        updateHudStatus("Export Error", err.message, 100, "#ef4444");
      }
    });
  }

  function updateHudStatus(status, detail, progressPercent, color = null) {
    ensureHud();
    const stEl = document.getElementById("hud-status");
    const detEl = document.getElementById("hud-detail");
    const barEl = document.getElementById("hud-progress-bar");
    const pulseEl = document.getElementById("hud-pulse");
    const badgeEl = document.getElementById("hud-badge");

    if (stEl) stEl.textContent = status;
    if (detEl) detEl.textContent = detail;
    if (barEl && progressPercent !== undefined) barEl.style.width = `${progressPercent}%`;
    if (badgeEl && activeIncidentId) badgeEl.textContent = `Incident #${activeIncidentId}`;

    if (color) {
      if (hud) hud.style.borderColor = color;
      if (barEl) barEl.style.background = color;
      if (pulseEl) {
        pulseEl.style.background = color;
        pulseEl.style.boxShadow = `0 0 10px ${color}`;
      }
    }

    // Sync status back to local backend
    if (activeIncidentId) {
      bgFetch(`${DEFAULT_API_BASE}/incidents/${activeIncidentId}/online-brief/session-status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: status, status: "processing" })
      }).catch(() => {});
    }
  }

  // 4. Find ChatGPT input element (Works with fixed and sticky containers!)
  async function waitForComposer(maxWaitMs = 35000) {
    const startTime = Date.now();
    while (Date.now() - startTime < maxWaitMs) {
      const candidates = [
        document.querySelector("#prompt-textarea"),
        document.querySelector("#mobile-composer-prompt"),
        document.querySelector("textarea#prompt-textarea"),
        document.querySelector("textarea#mobile-composer-prompt"),
        document.querySelector("div[contenteditable='true'][role='textbox']"),
        document.querySelector("div[contenteditable='true']"),
        document.querySelector("textarea[placeholder*='Message']"),
        document.querySelector("textarea[data-id='root']"),
        document.querySelector("textarea")
      ];

      for (const el of candidates) {
        if (el) {
          // Check true visibility via bounding rectangle (DO NOT use offsetParent, which is null on fixed containers!)
          const rect = el.getBoundingClientRect();
          const style = window.getComputedStyle(el);
          if (rect.width > 30 && rect.height > 10 && style.display !== "none" && style.visibility !== "hidden") {
            return el;
          }
        }
      }
      await sleep(350);
    }
    throw new Error("Could not find ChatGPT input box. Please verify you are logged in.");
  }

  // 5. ProseMirror and Textarea 1-Step Instant All-Prompt Injection
  async function injectIntoComposer(inputEl, text) {
    inputEl.focus();

    const isTextarea = inputEl.tagName.toLowerCase() === "textarea";

    if (isTextarea) {
      inputEl.select();

      // Set entire prompt in 1 atomic step via React native property setter
      try {
        const tracker = inputEl._valueTracker;
        if (tracker) tracker.setValue("");
      } catch (e) {}

      const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")?.set;
      if (nativeSetter) {
        nativeSetter.call(inputEl, text);
      } else {
        inputEl.value = text;
      }

      // Fire 1 unified event dispatch sequence to inform React & ProseMirror instantly
      inputEl.dispatchEvent(new InputEvent("beforeinput", { bubbles: true, composed: true, inputType: "insertText", data: text }));
      inputEl.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true, inputType: "insertText", data: text }));
      inputEl.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
      inputEl.dispatchEvent(new Event("change", { bubbles: true, composed: true }));

      console.log(`[CyberIncidentBridge] Injected all ${text.length} characters in 1 atomic step!`);
      return true;
    }

    // ProseMirror / ContentEditable 1-Step Atomic Injection
    inputEl.innerHTML = `<p>${text.split('\n').join('<br>')}</p>`;
    inputEl.dispatchEvent(new InputEvent("beforeinput", { bubbles: true, composed: true, inputType: "insertText", data: text }));
    inputEl.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true, inputType: "insertText", data: text }));
    inputEl.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    inputEl.dispatchEvent(new Event("change", { bubbles: true, composed: true }));

    console.log(`[CyberIncidentBridge] Injected all ${text.length} characters in 1 atomic step into contenteditable!`);
    return true;
  }

  // 6. Find and Click Send Button
  async function clickSendButton(inputEl) {
    await sleep(400);

    const buttonSelectors = [
      "button[data-testid='send-button']",
      "button[data-testid='fruitjuice-send-button']",
      "button[aria-label*='Send prompt']",
      "button[aria-label*='Send message']",
      "button[aria-label*='Submit']",
      "button[aria-label*='Send']",
      "form button[type='submit']"
    ];

    // Wait up to 3 seconds for React to enable the button after input
    let sendBtn = null;
    for (let attempt = 0; attempt < 15; attempt++) {
      for (const sel of buttonSelectors) {
        const btn = document.querySelector(sel);
        if (btn && !btn.disabled && btn.getAttribute("aria-disabled") !== "true") {
          sendBtn = btn;
          break;
        }
      }
      if (sendBtn) break;
      await sleep(200);
    }

    if (sendBtn) {
      sendBtn.click();
      return true;
    }

    // Fallback: Dispatch Enter key
    console.log("[CyberIncidentBridge] Dispatching Enter key fallback");
    const enterDown = new KeyboardEvent("keydown", {
      key: "Enter",
      code: "Enter",
      keyCode: 13,
      which: 13,
      bubbles: true,
      cancelable: true,
      composed: true
    });
    inputEl.dispatchEvent(enterDown);

    const enterUp = new KeyboardEvent("keyup", {
      key: "Enter",
      code: "Enter",
      keyCode: 13,
      which: 13,
      bubbles: true,
      cancelable: true,
      composed: true
    });
    inputEl.dispatchEvent(enterUp);

    return true;
  }

  // 7. Streaming Response Observer
  async function monitorStreaming(maxWaitMs = 180000) {
    const startTime = Date.now();
    let hasStarted = false;

    while (Date.now() - startTime < maxWaitMs) {
      await sleep(1000);

      // Stop button check
      const stopBtn = 
        document.querySelector("button[data-testid='stop-button']") ||
        document.querySelector("button[aria-label*='Stop streaming']") ||
        document.querySelector("button[aria-label*='Stop generating']");

      if (stopBtn) {
        hasStarted = true;
        updateHudStatus("Streaming Threat Intel Brief...", "ChatGPT is writing executive analysis...", 70);
        continue;
      }

      // Check assistant message
      const assistantMessages = document.querySelectorAll("[data-message-author-role='assistant'], .markdown");
      if (hasStarted && !stopBtn) {
        // Generation finished!
        await sleep(2500);
        return true;
      }

      if (assistantMessages.length > 0 && !stopBtn) {
        const lastMsg = assistantMessages[assistantMessages.length - 1];
        if (lastMsg && lastMsg.textContent.length > 300) {
          hasStarted = true;
          await sleep(2000);
          return true;
        }
      }
    }
    throw new Error("Timed out waiting for ChatGPT response.");
  }

  // 8. Extract JSON Response
  function extractAssistantResponse() {
    // 1. Look for code blocks containing JSON
    const codes = document.querySelectorAll("pre code, code");
    for (let i = codes.length - 1; i >= 0; i--) {
      let text = (codes[i].innerText || codes[i].textContent || "").trim();
      if (text.startsWith("{") && text.endsWith("}")) {
        return text;
      }
      const f = text.indexOf("{");
      const l = text.lastIndexOf("}");
      if (f !== -1 && l > f && text.includes("incident_title")) {
        return text.substring(f, l + 1);
      }
    }

    // 2. Look for assistant turns, articles, and prose containers
    const targets = document.querySelectorAll("[data-message-author-role='assistant'], article, .agent-turn, [data-testid*='conversation-turn'], div[class*='prose'], div[class*='markdown']");
    for (let j = targets.length - 1; j >= 0; j--) {
      const t = (targets[j].innerText || targets[j].textContent || "").trim();
      const match = t.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
      if (match && match[1]) {
        const inner = match[1].trim();
        if (inner.startsWith("{")) return inner;
      }
      const firstB = t.indexOf("{");
      const lastB = t.lastIndexOf("}");
      if (firstB !== -1 && lastB > firstB && t.includes("incident_title")) {
        return t.substring(firstB, lastB + 1);
      }
    }

    // 3. Fallback: Search the entire main or body text
    const main = document.querySelector("main") || document.body;
    const bodyText = (main ? (main.innerText || main.textContent) : "") || "";
    const bodyMatch = bodyText.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (bodyMatch && bodyMatch[1]) {
      const bInner = bodyMatch[1].trim();
      if (bInner.startsWith("{")) return bInner;
    }

    let bFirst = bodyText.indexOf('{"incident_title"');
    if (bFirst === -1) bFirst = bodyText.indexOf('{ "incident_title"');
    if (bFirst === -1) bFirst = bodyText.indexOf('{\n  "incident_title"');
    if (bFirst !== -1) {
      const bLast = bodyText.lastIndexOf("}");
      if (bLast > bFirst) {
        return bodyText.substring(bFirst, bLast + 1);
      }
    }

    if (targets.length > 0) {
      const lastTurnText = (targets[targets.length - 1].innerText || targets[targets.length - 1].textContent || "").trim();
      if (lastTurnText.length > 100) return lastTurnText;
    }

    throw new Error("No assistant response found on page.");
  }

  // 9. Export to Local Database
  async function exportToDatabase(outputText) {
    updateHudStatus("Exporting to Local Database...", "Saving report & generating Word/PDF...", 95);

    const importRes = await bgFetch(`${DEFAULT_API_BASE}/incidents/${activeIncidentId}/online-brief/import`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ raw_response: outputText })
    });

    updateHudStatus(
      "✅ Brief Saved Successfully!",
      `Report #${importRes.id} created! Word and PDF ready in App.`,
      100,
      "#10b981"
    );
    sessionStorage.removeItem("cyber_bridge_incident_id");
    return importRes;
  }

  // 10. Fetch Prompt & Setup
  async function fetchPromptAndSetup() {
    if (!activeIncidentId) {
      // Query backend for active session
      try {
        const active = await bgFetch(`${DEFAULT_API_BASE}/online-brief/active-session`);
        if (active && active.active && active.incident_id) {
          activeIncidentId = String(active.incident_id);
          cachedPrompt = active.prompt;
          cachedTitle = active.title;
        }
      } catch (e) {}
    }

    if (!activeIncidentId) {
      return false;
    }

    if (!cachedPrompt) {
      const session = await bgFetch(`${DEFAULT_API_BASE}/incidents/${activeIncidentId}/online-brief/session`);
      cachedPrompt = session.prompt;
      cachedTitle = session.title;
    }

    return true;
  }

  // 11. Full Automation Execution
  async function runFullAutomation(force = false) {
    if (isAutomating && !force) return;
    isAutomating = true;

    try {
      ensureHud();
      updateHudStatus("Initializing Auto-Pilot...", "Locating incident session...", 20, "#00f2ff");

      const ready = await fetchPromptAndSetup();
      if (!ready) {
        updateHudStatus("Standby", "No active incident. Click 'Online LLM' in App first.", 10);
        isAutomating = false;
        return;
      }

      updateHudStatus("Incident Found", `"${cachedTitle || 'Incident #' + activeIncidentId}"`, 35);
      await sleep(600);

      // Locate composer
      updateHudStatus("Waiting for ChatGPT Composer...", "Checking page ready state...", 45);
      const composer = await waitForComposer();

      // Inject
      updateHudStatus("Injecting Master Brief Prompt...", "Applying incident crawl & concise schema...", 55);
      await injectIntoComposer(composer, cachedPrompt);
      await sleep(600);

      // Submit
      updateHudStatus("Submitting Prompt...", "Triggering ChatGPT generation...", 65);
      await clickSendButton(composer);
      await sleep(1500);

      // Monitor
      updateHudStatus("Generating Threat Intel Brief...", "Observing streaming response...", 75);
      await monitorStreaming();

      // Extract & Export
      updateHudStatus("Extracting Intelligence...", "Parsing JSON brief...", 85);
      const outputText = extractAssistantResponse();
      await exportToDatabase(outputText);

    } catch (err) {
      console.error("[CyberIncidentBridge] Automation failed:", err);
      updateHudStatus("❌ Automation Notice", err.message, 100, "#ef4444");

      if (activeIncidentId) {
        bgFetch(`${DEFAULT_API_BASE}/incidents/${activeIncidentId}/online-brief/session-status`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ step: "Error", status: "failed", error: err.message })
        }).catch(() => {});
      }
    } finally {
      isAutomating = false;
    }
  }

  // Auto-run on page load
  async function onPageReady() {
    await sleep(800);
    // If we have an incident or backend has an active session, engage HUD
    const hasActive = await fetchPromptAndSetup();
    if (hasActive) {
      ensureHud();
      updateHudStatus("Threat Intel Ready", `Incident #${activeIncidentId} detected. Starting...`, 25);
      setTimeout(() => runFullAutomation(), 1000);
    }
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    onPageReady();
  } else {
    window.addEventListener("DOMContentLoaded", onPageReady);
  }

  // Listen to popstate and hashchange
  window.addEventListener("hashchange", () => {
    const newId = extractIncidentFromUrl();
    if (newId && newId !== activeIncidentId) {
      activeIncidentId = newId;
      onPageReady();
    }
  });

  window.addEventListener("popstate", () => {
    const newId = extractIncidentFromUrl();
    if (newId && newId !== activeIncidentId) {
      activeIncidentId = newId;
      onPageReady();
    }
  });
})();
