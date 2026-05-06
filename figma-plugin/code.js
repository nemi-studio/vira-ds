function rgbaToHex(r, g, b, a) {
  var toHex = function(v) { return Math.round(v * 255).toString(16).padStart(2, "0"); };
  var hex = "#" + toHex(r) + toHex(g) + toHex(b);
  if (a !== undefined && Math.round(a * 255) < 255) return hex + toHex(a);
  return hex;
}

function inferCategory(name, resolvedType) {
  if (resolvedType === "COLOR") return "Colors";
  var n = name.toLowerCase();
  if (n.includes("font") || n.includes("text") || n.includes("type") || n.includes("heading") || n.includes("size")) return "Typography";
  if (n.includes("space") || n.includes("gap") || n.includes("padding") || n.includes("margin")) return "Spacing";
  if (n.includes("radius") || n.includes("border") || n.includes("shadow")) return "Layout";
  return "Other";
}

figma.showUI(__html__, { width: 340, height: 480 });

async function collectAndSend() {
  console.log("collectAndSend started");
  var tokens = [];
  var variableCount = 0;
  var paintStyleCount = 0;
  var textStyleCount = 0;

  try {
    console.log("trying getLocalVariablesAsync...");
    var variables = await figma.variables.getLocalVariablesAsync();
    console.log("variables found:", variables.length);
    for (var i = 0; i < variables.length; i++) {
      var variable = variables[i];
      var modes = Object.keys(variable.valuesByMode);
      if (modes.length === 0) continue;
      var raw = variable.valuesByMode[modes[0]];
      if (raw && typeof raw === "object" && raw.type === "VARIABLE_ALIAS") continue;

      var value = "";
      var resolvedType = variable.resolvedType;

      if (resolvedType === "COLOR") {
        value = rgbaToHex(raw.r, raw.g, raw.b, raw.a);
      } else if (resolvedType === "FLOAT") {
        value = raw + "px";
      } else if (resolvedType === "STRING" || resolvedType === "BOOLEAN") {
        value = String(raw);
      } else {
        continue;
      }

      var name = variable.name.replace(/\//g, "-").replace(/,/g, "-").replace(/\s+/g, "-").toLowerCase();
      tokens.push({ name: name, value: value, category: inferCategory(name, resolvedType), type: resolvedType });
      variableCount++;
    }
  } catch(e) {
    console.log("getLocalVariablesAsync failed:", e.message);
    try {
      console.log("trying sync getLocalVariables...");
      var variables = figma.variables.getLocalVariables();
      console.log("sync variables found:", variables.length);
      for (var i = 0; i < variables.length; i++) {
        var variable = variables[i];
        var modes = Object.keys(variable.valuesByMode);
        if (modes.length === 0) continue;
        var raw = variable.valuesByMode[modes[0]];
        if (raw && typeof raw === "object" && raw.type === "VARIABLE_ALIAS") continue;

        var value = "";
        var resolvedType = variable.resolvedType;

        if (resolvedType === "COLOR") {
          value = rgbaToHex(raw.r, raw.g, raw.b, raw.a);
        } else if (resolvedType === "FLOAT") {
          value = raw + "px";
        } else if (resolvedType === "STRING" || resolvedType === "BOOLEAN") {
          value = String(raw);
        } else {
          continue;
        }

        var name = variable.name.replace(/\//g, "-").replace(/,/g, "-").replace(/\s+/g, "-").toLowerCase();
        tokens.push({ name: name, value: value, category: inferCategory(name, resolvedType), type: resolvedType });
        variableCount++;
      }
    } catch(e2) {
      console.log("sync also failed:", e2.message);
    }
  }

  // Paint styles
  console.log("collecting paint styles...");
  var paintStyles = figma.getLocalPaintStyles();
  console.log("paint styles found:", paintStyles.length);
  for (var i = 0; i < paintStyles.length; i++) {
    var style = paintStyles[i];
    var solid = null;
    for (var j = 0; j < style.paints.length; j++) {
      if (style.paints[j].type === "SOLID") { solid = style.paints[j]; break; }
    }
    if (!solid) continue;
    var name = style.name.replace(/\//g, "-").replace(/\s+/g, "-").toLowerCase();
    var a = solid.opacity !== undefined ? solid.opacity : 1;
    tokens.push({ name: name, value: rgbaToHex(solid.color.r, solid.color.g, solid.color.b, a), category: "Colors", type: "PAINT_STYLE" });
    paintStyleCount++;
  }

  // Text styles
  console.log("collecting text styles...");
  var textStyles = figma.getLocalTextStyles();
  console.log("text styles found:", textStyles.length);
  for (var i = 0; i < textStyles.length; i++) {
    var style = textStyles[i];
    var name = style.name.replace(/\//g, "-").replace(/\s+/g, "-").toLowerCase();
    if (style.fontSize) tokens.push({ name: name + "-size", value: style.fontSize + "px", category: "Typography", type: "TEXT_STYLE" });
    if (style.fontName) tokens.push({ name: name + "-family", value: style.fontName.family, category: "Typography", type: "TEXT_STYLE" });
    if (style.fontSize || style.fontName) textStyleCount++;
  }

  console.log("total tokens collected:", tokens.length);
  figma.ui.postMessage({
    type: "tokens",
    tokens: tokens,
    fileName: figma.root.name,
    counts: { variables: variableCount, paintStyles: paintStyleCount, textStyles: textStyleCount }
  });
}

figma.ui.onmessage = function(msg) {
  if (msg.type === "getStorage") {
    Promise.all([
      figma.clientStorage.getAsync("apiKey"),
      figma.clientStorage.getAsync("projectId")
    ]).then(function(values) {
      figma.ui.postMessage({ type: "storage", apiKey: values[0] || "", projectId: values[1] || "" });
    });
  }
  if (msg.type === "setStorage") {
    figma.clientStorage.setAsync("apiKey", msg.apiKey);
    figma.clientStorage.setAsync("projectId", msg.projectId);
  }
  if (msg.type === "collect") collectAndSend();
  if (msg.type === "close") figma.closePlugin();
};
