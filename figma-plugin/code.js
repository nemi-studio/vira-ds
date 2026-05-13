function rgbaToHex(r, g, b, a) {
  var toHex = function(v) {
    var h = Math.round(v * 255).toString(16);
    return h.length === 1 ? "0" + h : h;
  };
  var hex = "#" + toHex(r) + toHex(g) + toHex(b);
  if (a !== undefined && a < 1) hex += toHex(a);
  return hex;
}

// FIX 1 — numeric rounding helpers
function roundVal(value, decimals) {
  decimals = decimals || 2;
  return parseFloat(parseFloat(value).toFixed(decimals));
}
function cleanNum(val) {
  var n = roundVal(val);
  return (n % 1 === 0) ? Math.round(n) + "" : n + "";
}

function inferCategory(name, resolvedType) {
  if (resolvedType === "COLOR") return "Colors";
  var n = name.toLowerCase();
  if (/color|colour|bg|background|fill|brand|primary|secondary|neutral|danger|success|warning|palette|hue|tint|shade|stroke|surface|foreground/.test(n)) return "Colors";
  if (/font-family|-family|typeface/.test(n)) return "Typography";
  if (/font-size|line-height|letter-spacing|text-size|-size|-scale|-leading|-tracking/.test(n)) return "Size";
  if (/spacing|space|gap|padding|margin|indent|inset|offset/.test(n)) return "Spacing";
  if (/radius|rounded|corner/.test(n)) return "Radius";
  if (/duration|easing|transition|animation|motion|delay|timing/.test(n)) return "Motion";
  return "Other";
}

function inferPropertyKey(name) {
  var n = name.toLowerCase();
  if (n.includes("font-size")      || n.includes("-size"))     return "font-size";
  if (n.includes("font-family")    || n.includes("-family"))   return "font-family";
  if (n.includes("font-weight")    || n.includes("-weight"))   return "font-weight";
  if (n.includes("line-height")    || n.includes("-leading"))  return "line-height";
  if (n.includes("letter-spacing") || n.includes("-tracking")) return "letter-spacing";
  if (n.includes("border-radius")  || n.includes("radius"))    return "border-radius";
  if (n.includes("gap") || n.includes("spacing") || n.includes("space")) return "gap";
  if (n.includes("padding"))  return "padding";
  if (n.includes("margin"))   return "margin";
  if (n.includes("duration")) return "animation-duration";
  if (n.includes("easing"))   return "animation-timing-function";
  return "value";
}

function resolveValue(raw, resolvedType) {
  if (!raw || raw.type === "VARIABLE_ALIAS") return "";
  if (resolvedType === "COLOR") return rgbaToHex(raw.r, raw.g, raw.b, raw.a);
  if (resolvedType === "FLOAT") return cleanNum(raw) + "px"; // FIX 1
  return String(raw);
}

// FIX 2 — follow a single-level alias to its referenced variable's primary value
async function resolveAlias(raw) {
  if (!raw || raw.type !== "VARIABLE_ALIAS") return raw;
  var ref = await figma.variables.getVariableByIdAsync(raw.id);
  if (!ref) return null;
  var refModeIds = Object.keys(ref.valuesByMode);
  if (refModeIds.length === 0) return null;
  return ref.valuesByMode[refModeIds[0]];
}

async function collectTokens() {
  var tokens = [];
  var seen = {};

  // ── Local Variables ────────────────────────────────────────────────────────
  try {
    var variables = await figma.variables.getLocalVariablesAsync();

    for (var i = 0; i < variables.length; i++) {
      var variable = variables[i];
      if (!variable.valuesByMode) continue;

      var modeIds = Object.keys(variable.valuesByMode);
      if (modeIds.length === 0) continue;

      // FIX 2 — resolve primary alias
      var primaryRaw = variable.valuesByMode[modeIds[0]];
      var resolvedRaw = primaryRaw;
      if (primaryRaw && primaryRaw.type === "VARIABLE_ALIAS") {
        resolvedRaw = await resolveAlias(primaryRaw);
        // Skip chained aliases we can't resolve
        if (!resolvedRaw || resolvedRaw.type === "VARIABLE_ALIAS") continue;
      }
      if (!resolvedRaw) continue;

      var primaryValue = resolveValue(resolvedRaw, variable.resolvedType);
      if (!primaryValue) continue;

      var name = variable.name
        .replace(/\//g, "-")
        .replace(/\s+/g, "-")
        .toLowerCase();

      // FIX 3 — get collection early for category fallback
      var collection = await figma.variables.getVariableCollectionByIdAsync(variable.variableCollectionId);
      var collectionName = collection ? collection.name.toLowerCase() : "";

      var category = inferCategory(name, variable.resolvedType);

      // FIX 3 — collection-name fallback when name alone gives "Other"
      if (category === "Other") {
        if (
          collectionName.includes("sizing") ||
          collectionName.includes("size")   ||
          collectionName.includes("spacing") ||
          collectionName.includes("primitives")
        ) {
          if (
            variable.name.toLowerCase().includes("radius") ||
            collectionName.includes("radius")
          ) {
            category = "Radius";
          } else if (
            variable.name.toLowerCase().includes("padding") ||
            variable.name.toLowerCase().includes("font")    ||
            collectionName.includes("font")
          ) {
            category = "Spacing";
          } else {
            category = "Spacing"; // default: numeric sizing tokens
          }
        }
        if (collectionName.includes("radius")) {
          category = "Radius";
        }
      }
      if (collectionName.includes("ui")) {
        if (variable.name.toLowerCase().includes("radius")) {
          category = "Radius";
        } else if (variable.name.toLowerCase().includes("padding")) {
          category = "Spacing";
        }
      }

      var properties = [];

      if (modeIds.length === 1) {
        var propKey = inferPropertyKey(name);
        if (propKey !== "value") {
          properties = [{ key: propKey, value: primaryValue }];
        }
      } else {
        // FIX 2 — resolve aliases in each mode; reuse already-fetched collection
        var modes = collection ? collection.modes : [];

        for (var m = 0; m < modes.length; m++) {
          var modeId = modes[m].modeId;
          var modeRaw = variable.valuesByMode[modeId];

          // FIX 2 — resolve mode alias
          if (modeRaw && modeRaw.type === "VARIABLE_ALIAS") {
            var resolvedMode = await resolveAlias(modeRaw);
            if (!resolvedMode || resolvedMode.type === "VARIABLE_ALIAS") continue;
            modeRaw = resolvedMode;
          }

          if (!modeRaw) continue;
          var modeValue = resolveValue(modeRaw, variable.resolvedType);
          if (!modeValue) continue;
          var modeKey = modes[m].name.toLowerCase().replace(/\s+/g, "-");
          properties.push({ key: modeKey, value: modeValue });
        }
      }

      if (!seen[name]) {
        seen[name] = true;
        tokens.push({ name: name, value: primaryValue, category: category, properties: properties });
      }
    }
  } catch (e) {
    // Variables API not available on all Figma plans — continue gracefully
  }

  // ── Paint Styles (colour styles) ───────────────────────────────────────────
  var paintStyles = await figma.getLocalPaintStylesAsync();

  for (var j = 0; j < paintStyles.length; j++) {
    var ps = paintStyles[j];
    if (!ps.paints || ps.paints.length === 0) continue;
    var paint = ps.paints[0];
    if (paint.type !== "SOLID") continue;

    var hex = rgbaToHex(
      paint.color.r,
      paint.color.g,
      paint.color.b,
      paint.opacity !== undefined ? paint.opacity : 1
    );

    var sName = ps.name
      .replace(/\//g, "-")
      .replace(/\s+/g, "-")
      .toLowerCase();

    if (!seen[sName]) {
      seen[sName] = true;
      tokens.push({ name: sName, value: hex, category: "Colors", properties: [] });
    }
  }

  // ── Text Styles ────────────────────────────────────────────────────────────
  var textStyles = await figma.getLocalTextStylesAsync();

  for (var k = 0; k < textStyles.length; k++) {
    var ts = textStyles[k];
    var tsName = ts.name
      .replace(/\//g, "-")
      .replace(/\s+/g, "-")
      .toLowerCase();

    // FIX 1 — round all numeric values
    var fontSize   = typeof ts.fontSize === "number" ? cleanNum(ts.fontSize) + "px" : "";
    var fontFamily = "";
    var fontWeight = "";

    if (ts.fontName && typeof ts.fontName === "object") {
      fontFamily = ts.fontName.family || "";
      fontWeight = ts.fontName.style  || "";
    }

    var lineHeight = "normal";
    if (ts.lineHeight && ts.lineHeight.unit !== "AUTO") {
      lineHeight = cleanNum(ts.lineHeight.value) + (ts.lineHeight.unit === "PERCENT" ? "%" : "px");
    }

    var letterSpacing = "0";
    if (ts.letterSpacing && ts.letterSpacing.value !== 0) {
      letterSpacing = cleanNum(ts.letterSpacing.value) + (ts.letterSpacing.unit === "PERCENT" ? "%" : "px");
    }

    var tsProps = [];
    if (fontFamily)              tsProps.push({ key: "font-family",     value: fontFamily });
    if (fontSize)                tsProps.push({ key: "font-size",       value: fontSize });
    if (fontWeight)              tsProps.push({ key: "font-weight",     value: fontWeight });
    if (lineHeight)              tsProps.push({ key: "line-height",     value: lineHeight });
    if (letterSpacing !== "0")   tsProps.push({ key: "letter-spacing",  value: letterSpacing });

    if (!seen[tsName]) {
      seen[tsName] = true;
      tokens.push({
        name:       tsName,
        value:      fontFamily || tsName,
        category:   "Typography",
        properties: tsProps,
      });
    }
  }

  return tokens;
}

// ── Plugin UI ──────────────────────────────────────────────────────────────────

figma.showUI(__html__, { width: 340, height: 480 });

figma.ui.onmessage = async function(msg) {
  if (msg.type === "getStorage") {
    Promise.all([
      figma.clientStorage.getAsync("apiKey"),
      figma.clientStorage.getAsync("projectId"),
    ]).then(function(values) {
      figma.ui.postMessage({ type: "storage", apiKey: values[0] || "", projectId: values[1] || "" });
    });
  }

  if (msg.type === "setStorage") {
    figma.clientStorage.setAsync("apiKey",    msg.apiKey);
    figma.clientStorage.setAsync("projectId", msg.projectId);
  }

  if (msg.type === "collect") {
    var tokens = await collectTokens();
    figma.ui.postMessage({
      type:     "tokens",
      tokens:   tokens,
      fileName: figma.root.name,
    });
  }

  if (msg.type === "close") figma.closePlugin();
};
