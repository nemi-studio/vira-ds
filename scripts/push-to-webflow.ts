// scripts/push-to-webflow.ts
import * as dotenv from 'dotenv'; // Fix: Using * as dotenv is safer for TS scripts
import path from 'path';

// Fix: Point explicitly to the root .env.local
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const API_KEY = process.env.WEBFLOW_API_KEY; 
const SITE_ID = process.env.WEBFLOW_SITE_ID;

// 1. Your "Source of Truth"
const LOCAL_TOKENS = {
  "Brand Primary": "#74C69D",
  "Brand Secondary": "#2D3436",
  "Surface 1": "#FFFFFF",
  "Spacing Large": "32px"
};

async function pushToWebflow() {
  // Security Check: Don't run if keys are missing
  if (!API_KEY || !SITE_ID) {
    console.error("❌ Missing API_KEY or SITE_ID in .env.local");
    return;
  }

  console.log("🚀 Vira: Commencing style injection to Webflow...");

  try {
    const getRes = await fetch(`https://api.webflow.com/v2/sites/${SITE_ID}/variables`, {
      headers: { 
        'Authorization': `Bearer ${API_KEY}`,
        'accept': 'application/json' 
      }
    });

    const data = await getRes.json();
    const variables = data.variables || [];

    for (const [name, value] of Object.entries(LOCAL_TOKENS)) {
      const remoteVar = variables.find((v: any) => v.displayName === name);

      if (remoteVar) {
        console.log(`Updating ${name} -> ${value}`);
        await fetch(`https://api.webflow.com/v2/variables/${remoteVar.id}`, {
          method: 'PATCH',
          headers: {
            'Authorization': `Bearer ${API_KEY}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ value })
        });
      } else {
        console.log(`⚠️ Token "${name}" not found in Webflow. Create it manually first!`);
      }
    }

    console.log("✅ Webflow is now in sync with Next.js.");

  } catch (err) {
    console.error("❌ Push failed:", err);
  }
}

pushToWebflow();