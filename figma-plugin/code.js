// Figma plugin — main thread (vanilla JS, no build step required)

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
  if (n.includes("radius") || n.includes("border") || n.includes("shadow") || n.includes("breakpoint") || n.includes("grid")) return "Layout";
  return "Other";
}

function collectTokens() {
  var tokens = [];

  // ── Local Variables (Design Token API) ─────────────────────────────────
  try {
    var variables = figma.variables.getLocalVariables();
    for (var i = 0; i < variables.length; i++) {
      var variable = variables[i];
      var modes = Object.keys(variable.valuesByMode);
      if (modes.length === 0) continue;
      var raw = variable.valuesByMode[modes[0]];

      // Skip variable aliases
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

      var name = variable.name.replace(/\//g, "-").replace(/\s+/g, "-").toLowerCase();
      tokens.push({ name: name, value: value, category: inferCategory(name, resolvedType), type: resolvedType });
    }
  } catch (e) {
    // Variables API may not be available on all plans — continue gracefully
  }

  // ── Local Paint Styles ──────────────────────────────────────────────────
  var paintStyles = figma.getLocalPaintStyles();
  for (var i = 0; i < paintStyles.length; i++) {
    var style = paintStyles[i];
    var solid = null;
    for (var j = 0; j < style.paints.length; j++) {
      if (style.paints[j].type === "SOLID") { solid = style.paints[j]; break; }
    }
    if (!solid) continue;
    var r = solid.color.r, g = solid.color.g, b = solid.color.b;
    var a = solid.opacity !== undefined ? solid.opacity : 1;
    var name = style.name.replace(/\//g, "-").replace(/\s+/g, "-").toLowerCase();
    tokens.push({ name: name, value: rgbaToHex(r, g, b, a), category: "Colors", type: "PAINT_STYLE" });
  }

  // ── Local Text Styles ───────────────────────────────────────────────────
  var textStyles = figma.getLocalTextStyles();
  for (var i = 0; i < textStyles.length; i++) {
    var style = textStyles[i];
    var name = style.name.replace(/\//g, "-").replace(/\s+/g, "-").toLowerCase();
    if (style.fontSize) {
      tokens.push({ name: name + "-size", value: style.fontSize + "px", category: "Typography", type: "TEXT_STYLE" });
    }
    if (style.fontName) {
      tokens.push({ name: name + "-family", value: style.fontName.family, category: "Typography", type: "TEXT_STYLE" });
    }
  }

  return tokens;
}

figma.showUI(__html__, { width: 340, height: 480 });

setTimeout(function() {
  try {
    var tokens = collectTokens();
    figma.ui.postMessage({ type: "tokens", tokens: tokens, fileName: figma.root.name });
  } catch(e) {
    figma.ui.postMessage({ type: "tokens", tokens: [], fileName: figma.root.name, error: e.message });
  }
}, 100);

figma.ui.onmessage = function(msg) {
  if (msg.type === "close") figma.closePlugin();
};
