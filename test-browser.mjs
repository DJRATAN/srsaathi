import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  
  page.on('console', msg => {
    if (msg.type() === 'error') {
      console.log(`[Browser Error] ${msg.text()}`);
    } else {
      console.log(`[Browser Log] ${msg.text()}`);
    }
  });
  
  page.on('pageerror', error => {
    console.log(`[Page Error] ${error.message}`);
  });
  
  page.on('requestfailed', request => {
    console.log(`[Request Failed] ${request.url()} - ${request.failure()?.errorText}`);
  });

  try {
    console.log('Navigating to http://localhost:8080...');
    await page.goto('http://localhost:8080', { waitUntil: 'networkidle', timeout: 15000 });
    console.log('Page loaded. Waiting for any async errors...');
    await page.waitForTimeout(3000);
  } catch (err) {
    console.error(`[Navigation Error] ${err.message}`);
  } finally {
    await browser.close();
  }
})();
