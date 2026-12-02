// dev/ai/browser.js
// Phase 7: Browser Automation & Visual Verification
const path = require('path');
const fs = require('fs-extra');

async function captureWebsite(projectPath, url, options = {}) {
  let browser = null;
  try {
    // Dynamic import for ESM compatibility
    const puppeteerModule = await import('puppeteer');
    const puppeteer = puppeteerModule.default || puppeteerModule;

    browser = await puppeteer.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });
    
    const page = await browser.newPage();
    const consoleLogs = [];
    
    // Capture console errors and page crashes
    page.on('console', msg => {
      if (msg.type() === 'error' || msg.type() === 'warning') {
        consoleLogs.push(`[${msg.type()}] ${msg.text()}`);
      }
    });
    page.on('pageerror', error => {
      consoleLogs.push(`[PageError] ${error.message}`);
    });

    // Navigate
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 15000 });
    
    // Wait a little for React/Vue to render
    await new Promise(r => setTimeout(r, 2000));

    // Take screenshot
    const screenshotDir = path.join(projectPath, '.devmode', 'screenshots');
    fs.ensureDirSync(screenshotDir);
    const screenshotName = 'snap-' + Date.now() + '.png';
    const screenshotPath = path.join(screenshotDir, screenshotName);
    
    await page.screenshot({ path: screenshotPath, fullPage: true });

    // Get HTML snippet for context
    const htmlContent = await page.content();
    const htmlSnippet = htmlContent.substring(0, 3000); // First 3000 chars

    await browser.close();

    return {
      success: true,
      screenshotPath: screenshotPath,
      htmlSnippet: htmlSnippet,
      consoleLogs: consoleLogs
    };
  } catch (err) {
    if (browser) await browser.close();
    return { success: false, error: err.message };
  }
}

module.exports = { captureWebsite };