# Cyber Incident ChatGPT Automation Bridge

This lightweight Chrome Extension automates the entire **Online LLM (Threat Intelligence Brief)** workflow with **zero manual intervention**.

## 1-Minute Setup (One-Time)
1. Open Google Chrome and navigate to:
   ```
   chrome://extensions/
   ```
2. Enable **Developer mode** toggle in the top-right corner.
3. Click **Load unpacked** (top-left button).
4. Select this directory:
   ```
   d:\Threat Intelligence\Development\NVD and Crawl\Cyber-Incident-Report-Manager\chrome-extension
   ```

## How It Works Completely Automatically
1. In your Cyber Incident Monitor dashboard, click **"AI Impact Analysis"** on any breach.
2. Select **"Online LLM (Automated)"**.
3. Chrome automatically opens ChatGPT (`https://chatgpt.com/`), the bridge automatically:
   - Fetches the crawled breach heading and comprehensive 11-section prompt.
   - Types/injects the prompt into ChatGPT.
   - Submits the prompt.
   - Monitors streaming until completion.
   - Extracts the intelligence output.
   - Exports the report to your local PostgreSQL database.
   - Generates the matching Word (`.docx`) and PDF documents.
4. Your Cyber Incident Monitor dashboard automatically detects completion and opens the report for viewing and downloading!

