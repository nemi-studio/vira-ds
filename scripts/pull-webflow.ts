// scripts/pull-webflow.ts
import fs from 'fs';
import path from 'path';

// Note: Replace this with your actual published Webflow staging URL
const WEBFLOW_URL = 'https://vira-ds.webflow.io'; 

async function pullWebflowStyles() {
  console.log(`🚀 Vira: Scanning ${WEBFLOW_URL} for Brand Tokens...`);
  
  try {
    // 1. Fetch the live HTML
    const htmlRes = await fetch(WEBFLOW_URL);
    if (!htmlRes.ok) throw new Error("Failed to reach Webflow staging URL.");
    const html = await htmlRes.text();

    // 2. Find the Webflow-generated CSS file
    const cssMatch = html.match(/<link[^>]*href="([^"]+webflow[^"]*\.css)"/);
    if (!cssMatch) throw new Error("Could not find Webflow CSS file in the HTML. Did you publish the site?");

    // Ensure the URL is absolute
    let cssUrl = cssMatch[1];
    if (cssUrl.startsWith('/')) cssUrl = new URL(cssUrl, WEBFLOW_URL).href;

    console.log(`📡 Found Webflow CSS file. Downloading...`);

    // 3. Download the CSS
    const cssRes = await fetch(cssUrl);
    const cssText = await cssRes.text();

    // 4. Extract only the :root { ... } variables
    const rootMatch = cssText.match(/:root\s*{([^}]+)}/);
    if (!rootMatch) throw new Error("No :root variables found. Ensure you created variables in Webflow.");

    // 5. Clean up and format the CSS
    const cleanVariables = rootMatch[1]
      .split(';')
      .map(line => line.trim())
      .filter(line => line.length > 0)
      .map(line => `  ${line};`)
      .join('\n');

    const finalCss = `/* 🤖 VIRA SYNCED BRAND TOKENS */\n/* Pulled automatically from Webflow Staging */\n\n:root {\n${cleanVariables}\n}\n`;
    
    // 6. Write it to your brand.css file
    const outputPath = path.resolve(process.cwd(), 'styles/brand.css');
    fs.writeFileSync(outputPath, finalCss);
    
    console.log("✅ Success! Webflow variables successfully hijacked and saved to styles/brand.css");

  } catch (err) {
    console.error("❌ Sync Failed:", err);
  }
}

pullWebflowStyles();