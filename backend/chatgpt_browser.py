"""
chatgpt_browser.py — Server-side ChatGPT browser automation using undetected_chromedriver.

This module automates the full ChatGPT interaction from Python:
  1. Launches Chrome with the user's existing profile (already logged into ChatGPT)
  2. Navigates to chatgpt.com
  3. Waits for the prompt composer to appear
  4. Types the prompt using real native keyboard events (send_keys)
  5. Clicks the Send button
  6. Waits for the streaming response to complete
  7. Extracts the JSON response text
  8. Returns it for import into the local database

Uses undetected_chromedriver to avoid bot-detection flags.
Uses send_keys() which generates OS-level key events that ProseMirror always accepts.
"""

import os
import re
import json
import time
import shutil
import logging
import tempfile
import threading
import subprocess
from typing import Optional, Callable

import undetected_chromedriver as uc
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.common.action_chains import ActionChains
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC

logger = logging.getLogger("chatgpt_browser")
logger.setLevel(logging.INFO)
if not logger.handlers:
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter("[%(asctime)s] %(levelname)s: %(message)s", datefmt="%H:%M:%S"))
    logger.addHandler(handler)

# ─── Global state ────────────────────────────────────────────────────────────
_active_driver: Optional[uc.Chrome] = None
_driver_lock = threading.Lock()


def _get_chrome_profile_dir() -> str:
    """Copy user's Chrome profile to a temp dir so we don't fight the running Chrome instance."""
    src = os.path.join(os.environ.get("LOCALAPPDATA", ""), "Google", "Chrome", "User Data")
    if not os.path.isdir(src):
        raise FileNotFoundError(f"Chrome user data not found at {src}")

    tmp = os.path.join(tempfile.gettempdir(), "chatgpt_automation_profile")
    if os.path.isdir(tmp):
        # Reuse existing copy
        return tmp

    os.makedirs(tmp, exist_ok=True)

    # Copy only the Default profile's cookies, login data, and preferences
    default_src = os.path.join(src, "Default")
    default_dst = os.path.join(tmp, "Default")
    os.makedirs(default_dst, exist_ok=True)

    for fname in ["Cookies", "Login Data", "Preferences", "Secure Preferences",
                   "Web Data", "Local State"]:
        s = os.path.join(default_src, fname)
        d = os.path.join(default_dst, fname)
        if os.path.isfile(s) and not os.path.isfile(d):
            try:
                shutil.copy2(s, d)
            except Exception:
                pass

    # Copy Local State to profile root
    ls = os.path.join(src, "Local State")
    ld = os.path.join(tmp, "Local State")
    if os.path.isfile(ls) and not os.path.isfile(ld):
        try:
            shutil.copy2(ls, ld)
        except Exception:
            pass

    return tmp


def _get_installed_chrome_major_version() -> Optional[int]:
    """Find installed Chrome executable and extract its major version number."""
    candidates = [
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        os.path.expandvars(r"%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"),
    ]
    for exe in candidates:
        if os.path.isfile(exe):
            try:
                cmd = f'(Get-Item "{exe}").VersionInfo.ProductVersion'
                res = subprocess.run(["powershell", "-NoProfile", "-Command", cmd], capture_output=True, text=True, timeout=5)
                v = res.stdout.strip()
                m = re.match(r"^(\d+)", v)
                if m:
                    logger.info(f"Detected Chrome version {v} (major: {m.group(1)}) at {exe}")
                    return int(m.group(1))
            except Exception as e:
                logger.warning(f"Failed to read version from {exe}: {e}")
    return None


def _clear_uc_cache():
    """Clear stale undetected_chromedriver binaries to force fresh matching version download."""
    for base in [os.environ.get("APPDATA"), os.environ.get("LOCALAPPDATA")]:
        if not base:
            continue
        uc_dir = os.path.join(base, "undetected_chromedriver")
        if os.path.isdir(uc_dir):
            try:
                shutil.rmtree(uc_dir, ignore_errors=True)
                logger.info(f"Cleared undetected_chromedriver cache at: {uc_dir}")
            except Exception as e:
                logger.warning(f"Could not clear UC cache {uc_dir}: {e}")


def _launch_driver() -> uc.Chrome:
    """Launch undetected Chrome with the user's profile and matching ChromeDriver version."""
    global _active_driver

    profile_dir = _get_chrome_profile_dir()
    logger.info(f"Using Chrome profile: {profile_dir}")

    options = uc.ChromeOptions()
    options.add_argument(f"--user-data-dir={profile_dir}")
    options.add_argument("--no-first-run")
    options.add_argument("--no-default-browser-check")
    options.add_argument("--disable-popup-blocking")
    options.add_argument("--disable-extensions")
    options.add_argument("--start-maximized")

    chrome_major = _get_installed_chrome_major_version()
    logger.info(f"Using version_main={chrome_major} for undetected_chromedriver")

    try:
        driver = uc.Chrome(options=options, use_subprocess=True, version_main=chrome_major)
    except Exception as e:
        err_msg = str(e)
        logger.warning(f"Initial undetected Chrome launch failed: {err_msg}")

        # If version mismatch detected (e.g. 'Current browser version is 156...'), recover automatically
        match = re.search(r"Current browser version is\s*(\d+)", err_msg)
        target_version = int(match.group(1)) if match else chrome_major

        logger.info(f"Clearing stale ChromeDriver cache and re-patching for version {target_version}...")
        _clear_uc_cache()
        if target_version:
            try:
                uc.Patcher(version_main=target_version).auto()
            except Exception as pe:
                logger.warning(f"Patcher auto-repatch warning: {pe}")

        driver = uc.Chrome(options=options, use_subprocess=True, version_main=target_version)

    _active_driver = driver
    return driver


def _quit_driver():
    """Safely close the browser."""
    global _active_driver
    if _active_driver:
        try:
            _active_driver.quit()
        except Exception:
            pass
        _active_driver = None


def _find_composer(driver, timeout=30):
    """Wait for ChatGPT's prompt composer element."""
    selectors = [
        (By.ID, "prompt-textarea"),
        (By.CSS_SELECTOR, "div[contenteditable='true'][role='textbox']"),
        (By.CSS_SELECTOR, "div[contenteditable='true']"),
        (By.CSS_SELECTOR, "textarea"),
    ]

    deadline = time.time() + timeout
    while time.time() < deadline:
        for by, sel in selectors:
            try:
                el = driver.find_element(by, sel)
                if el.is_displayed():
                    return el
            except Exception:
                pass
        time.sleep(0.5)

    raise TimeoutError("Could not find ChatGPT prompt composer within timeout.")


def _type_prompt(driver, composer, text: str):
    """Inject the entire prompt in 1 single atomic step instantly."""
    composer.click()
    time.sleep(0.1)

    # 1-Step Instant Atomic Injection (Uses String.fromCharCode(10) to avoid all escaping issues)
    js_code = """
        var el = arguments[0];
        var text = arguments[1];
        el.focus();

        var isTextarea = el.tagName.toLowerCase() === 'textarea';
        if (isTextarea) {
            el.select();
            var tracker = el._valueTracker;
            if (tracker) {
                tracker.setValue('');
            }
            var nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value');
            if (nativeSetter && nativeSetter.set) {
                nativeSetter.set.call(el, text);
            } else {
                el.value = text;
            }

            el.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, composed: true, inputType: 'insertText', data: text }));
            el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText', data: text }));
            el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
            el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
        } else {
            var nl = String.fromCharCode(10);
            el.innerHTML = '<p>' + text.split(nl).join('<br>') + '</p>';
            el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText', data: text }));
            el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
            el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
        }
    """
    driver.execute_script(js_code, composer, text)

    time.sleep(0.2)
    logger.info(f"Injected all {len(text)} chars in 1 single step.")


def _click_send(driver, composer, timeout=10):
    """Find and click the Send button, or press Enter as fallback."""
    send_selectors = [
        "button[data-testid='send-button']",
        "button[data-testid='fruitjuice-send-button']",
        "button[aria-label*='Send']",
        "button[aria-label*='Submit']",
    ]

    deadline = time.time() + timeout
    while time.time() < deadline:
        for sel in send_selectors:
            try:
                btn = driver.find_element(By.CSS_SELECTOR, sel)
                if btn.is_displayed() and btn.is_enabled():
                    btn.click()
                    logger.info("Clicked Send button.")
                    return True
            except Exception:
                pass
        time.sleep(0.3)

    # Fallback: press Enter
    logger.warning("Send button not found, pressing Enter as fallback.")
    composer.send_keys(Keys.RETURN)
    return True


def _wait_for_response(driver, timeout=180, on_progress: Optional[Callable] = None):
    """Wait for ChatGPT to finish generating its response."""
    start = time.time()
    streaming_started = False

    stop_selectors = [
        "button[data-testid='stop-button']",
        "button[aria-label*='Stop streaming']",
        "button[aria-label*='Stop generating']",
    ]

    while time.time() - start < timeout:
        time.sleep(1.0)

        # Check for stop button (means streaming is active)
        stop_visible = False
        for sel in stop_selectors:
            try:
                btn = driver.find_element(By.CSS_SELECTOR, sel)
                if btn.is_displayed():
                    stop_visible = True
                    break
            except Exception:
                pass

        if stop_visible:
            if not streaming_started:
                streaming_started = True
                logger.info("Streaming response detected...")
                if on_progress:
                    on_progress("streaming", "ChatGPT is generating the threat intelligence brief...")
            continue

        # If streaming started and stop button disappeared => done
        if streaming_started and not stop_visible:
            time.sleep(2.5)  # Allow final DOM render
            logger.info("Response generation completed.")
            if on_progress:
                on_progress("extracting", "Extracting JSON response...")
            return True

        # Check if assistant already has a long-enough message
        try:
            msgs = driver.find_elements(By.CSS_SELECTOR, "[data-message-author-role='assistant']")
            if msgs:
                last = msgs[-1]
                txt = last.text
                if len(txt) > 300 and not stop_visible:
                    streaming_started = True
                    time.sleep(2.0)
                    logger.info(f"Found assistant message with {len(txt)} chars.")
                    return True
        except Exception:
            pass

    raise TimeoutError("Timed out waiting for ChatGPT response.")


def _extract_response(driver) -> str:
    """Extract the completed assistant response using a multi-layer JavaScript & DOM pipeline.
    Retries for up to 15 seconds to ensure React has completed final DOM rendering.
    """
    deadline = time.time() + 15
    last_err = None

    js_extractor = r"""
        return (function() {
            // 1. Look for code blocks containing JSON
            var codes = document.querySelectorAll("pre code, code");
            for (var i = codes.length - 1; i >= 0; i--) {
                var text = codes[i].innerText || codes[i].textContent || "";
                text = text.trim();
                if (text.startsWith("{") && text.endsWith("}")) {
                    return text;
                }
                var f = text.indexOf("{");
                var l = text.lastIndexOf("}");
                if (f !== -1 && l > f && text.includes("incident_title")) {
                    return text.substring(f, l + 1);
                }
            }

            // 2. Look for assistant turns, articles, and prose containers
            var targets = document.querySelectorAll("[data-message-author-role='assistant'], article, .agent-turn, [data-testid*='conversation-turn'], div[class*='prose'], div[class*='markdown']");
            for (var j = targets.length - 1; j >= 0; j--) {
                var t = targets[j].innerText || targets[j].textContent || "";
                t = t.trim();
                
                // Check if markdown code block is in text
                var match = t.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
                if (match && match[1]) {
                    var inner = match[1].trim();
                    if (inner.startsWith("{")) return inner;
                }

                // Check direct JSON block
                var firstB = t.indexOf("{");
                var lastB = t.lastIndexOf("}");
                if (firstB !== -1 && lastB > firstB && t.includes("incident_title")) {
                    return t.substring(firstB, lastB + 1);
                }
            }

            // 3. Fallback: Search the entire <main> or <body> text
            var main = document.querySelector("main") || document.body;
            var bodyText = (main ? (main.innerText || main.textContent) : "") || "";
            var bodyMatch = bodyText.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
            if (bodyMatch && bodyMatch[1]) {
                var bInner = bodyMatch[1].trim();
                if (bInner.startsWith("{")) return bInner;
            }

            var bFirst = bodyText.indexOf('{"incident_title"');
            if (bFirst === -1) bFirst = bodyText.indexOf('{ "incident_title"');
            if (bFirst === -1) bFirst = bodyText.indexOf('{\n  "incident_title"');
            if (bFirst !== -1) {
                var bLast = bodyText.lastIndexOf("}");
                if (bLast > bFirst) {
                    return bodyText.substring(bFirst, bLast + 1);
                }
            }

            // 4. Last turn text fallback
            if (targets.length > 0) {
                var lastTurn = targets[targets.length - 1];
                var lastTurnText = (lastTurn.innerText || lastTurn.textContent || "").trim();
                if (lastTurnText.length > 100) {
                    return lastTurnText;
                }
            }

            return null;
        })();
    """

    while time.time() < deadline:
        try:
            # Try JavaScript extraction across the whole document
            result = driver.execute_script(js_extractor)
            if result and len(str(result).strip()) > 50:
                clean_res = str(result).strip()
                logger.info(f"Successfully extracted {len(clean_res)} characters of response.")
                return clean_res
        except Exception as e:
            last_err = e

        time.sleep(1.0)

    # Diagnostic dump if extraction fails
    try:
        os.makedirs("scratch", exist_ok=True)
        driver.save_screenshot("scratch/extract_failed.png")
        with open("scratch/extract_failed.html", "w", encoding="utf-8") as f:
            f.write(driver.page_source)
        logger.warning("Saved diagnostic screenshot and HTML to scratch/extract_failed.*")
    except Exception:
        pass

    raise RuntimeError(f"Could not extract assistant response from page: {last_err or 'No response elements found'}")


# ─── Public API ──────────────────────────────────────────────────────────────

def run_chatgpt_automation(
    prompt: str,
    on_progress: Optional[Callable[[str, str], None]] = None,
    timeout: int = 180,
    close_browser: bool = True,
) -> str:
    """
    Full end-to-end ChatGPT automation:
      1. Launch Chrome (with user profile for login persistence)
      2. Navigate to chatgpt.com
      3. Type prompt with real keyboard events
      4. Click Send
      5. Wait for response
      6. Extract and return the response text

    Args:
        prompt: The full prompt text to send to ChatGPT.
        on_progress: Optional callback(step_name, detail_message) for real-time UI updates.
        timeout: Max seconds to wait for response generation.
        close_browser: Whether to close Chrome after extraction.

    Returns:
        The raw response text from ChatGPT (should contain JSON).
    """
    driver = None
    try:
        # Step 1: Launch
        if on_progress:
            on_progress("launching", "Starting Chrome browser with your profile...")
        driver = _launch_driver()

        # Step 2: Navigate
        if on_progress:
            on_progress("navigating", "Opening chatgpt.com...")
        driver.get("https://chatgpt.com/")
        time.sleep(4)
        logger.info(f"Page loaded: {driver.title}")
        os.makedirs("scratch", exist_ok=True)
        try: driver.save_screenshot("scratch/step1_navigated.png")
        except Exception: pass

        # Step 3: Find composer
        if on_progress:
            on_progress("finding_composer", "Locating prompt input area...")
        composer = _find_composer(driver, timeout=30)
        logger.info("Composer element found.")

        # Step 4: Type prompt
        if on_progress:
            on_progress("typing", "Typing threat intelligence prompt...")
        _type_prompt(driver, composer, prompt)
        time.sleep(1)
        try: driver.save_screenshot("scratch/step2_typed.png")
        except Exception: pass

        # Step 5: Send
        if on_progress:
            on_progress("sending", "Submitting prompt to ChatGPT...")
        _click_send(driver, composer)
        time.sleep(3)
        try: driver.save_screenshot("scratch/step3_after_send.png")
        except Exception: pass

        # Step 6: Wait for response
        if on_progress:
            on_progress("waiting", "Waiting for ChatGPT to generate response...")
        _wait_for_response(driver, timeout=timeout, on_progress=on_progress)

        # Step 7: Extract
        if on_progress:
            on_progress("extracting", "Reading completed response...")
        response_text = _extract_response(driver)

        if on_progress:
            on_progress("done", f"Extracted {len(response_text)} characters of response.")

        return response_text

    finally:
        if close_browser and driver:
            try:
                driver.quit()
            except Exception:
                pass
            with _driver_lock:
                global _active_driver
                _active_driver = None


def run_chatgpt_for_incident(
    incident_id: int,
    prompt: str,
    title: str,
    api_base: str = "http://localhost:8000/api",
    on_progress: Optional[Callable[[str, str], None]] = None,
) -> dict:
    """
    High-level wrapper: runs ChatGPT automation and imports the result into the local database.

    Returns the import response dict (the created report).
    """
    import requests

    def progress(step, detail):
        """Update both callback and backend session."""
        if on_progress:
            on_progress(step, detail)
        try:
            requests.post(
                f"{api_base}/incidents/{incident_id}/online-brief/session-status",
                json={"step": detail, "status": "processing"},
                timeout=3
            )
        except Exception:
            pass

    try:
        progress("starting", f"Starting automated ChatGPT analysis for: {title}")

        response_text = run_chatgpt_automation(
            prompt=prompt,
            on_progress=progress,
            timeout=180,
            close_browser=True
        )

        progress("importing", "Saving ChatGPT response to local database...")

        # Import into database
        resp = requests.post(
            f"{api_base}/incidents/{incident_id}/online-brief/import",
            json={"raw_response": response_text},
            timeout=30
        )

        if resp.status_code != 200:
            error_detail = resp.json().get("detail", resp.text) if resp.headers.get("content-type", "").startswith("application/json") else resp.text
            raise RuntimeError(f"Import failed: {error_detail}")

        report = resp.json()
        progress("completed", f"Report #{report['id']} saved! Word & PDF ready for download.")
        return report

    except Exception as e:
        logger.error(f"Automation failed: {e}")
        try:
            requests.post(
                f"{api_base}/incidents/{incident_id}/online-brief/session-status",
                json={"step": f"Error: {str(e)}", "status": "failed", "error": str(e)},
                timeout=3
            )
        except Exception:
            pass
        raise

