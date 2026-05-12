function rgbaToHex(r, g, b, a) {
  var toHex = function(v) {
    var h = Math.round(v * 255).toString(16);
    return h.length === 1 ? "0" + h : h;
  };
  var hex = "#" + toHex(r) + toHex(g) + toHex(b);
  if (a !== undefined && a < 1) hex += toHex(a);
  return hex;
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
  if (resolvedType === "FLOAT") return raw + "px";
  return String(raw);
}

function collectTokens() {
  var tokens = [];
  var seen = {};

  // ── Local Variables ────────────────────────────────────────────────────────
  try {
    var variables = figma.variables.getLocalVariables();

    for (var i = 0; i < variables.length; i++) {
      var variable = variables[i];
      if (!variable.valuesByMode) continue;

      var modeIds = Object.keys(variable.valuesByMode);
      if (modeIds.length === 0) continue;

      var primaryRaw = variable.valuesByMode[modeIds[0]];
      if (!primaryRaw || primaryRaw.type === "VARIABLE_ALIAS") continue;

      var primaryValue = resolveValue(primaryRaw, variable.resolvedType);
      if (!primaryValue) continue;

      var name = variable.name
        .replace(/\//g, "-")
        .replace(/\s+/g, "-")
        .toLowerCase();

      var category = inferCategory(name, variable.resolvedType);
      var properties = [];

      if (modeIds.length === 1) {
        var propKey = inferPropertyKey(name);
        if (propKey !== "value") {
          properties = [{ key: propKey, value: primaryValue }];
        }
      } else {
        var collection = figma.variables.getVariableCollectionById(variable.variableCollectionId);
        var modes = collection ? collection.modes : [];

        for (var m = 0; m < modes.length; m++) {
          var modeId = modes[m].modeId;
          var modeRaw = variable.valuesByMode[modeId];
          if (!modeRaw || modeRaw.type === "VARIABLE_ALIAS") continue;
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
  var paintStyles = figma.getLocalPaintStyles();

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
  var textStyles = figma.getLocalTextStyles();

  for (var k = 0; k < textStyles.length; k++) {
    var ts = textStyles[k];
    var tsName = ts.name
      .replace(/\//g, "-")
      .replace(/\s+/g, "-")
      .toLowerCase();

    var fontSize   = typeof ts.fontSize === "number" ? ts.fontSize + "px" : "";
    var fontFamily = "";
    var fontWeight = "";

    if (ts.fontName && typeof ts.fontName === "object") {
      fontFamily = ts.fontName.family || "";
      fontWeight = ts.fontName.style  || "";
    }

    var lineHeight = "normal";
    if (ts.lineHeight && ts.lineHeight.unit !== "AUTO") {
      lineHeight = ts.lineHeight.unit === "PERCENT"
        ? ts.lineHeight.value + "%"
        : ts.lineHeight.value + "px";
    }

    var letterSpacing = "0";
    if (ts.letterSpacing && ts.letterSpacing.value !== 0) {
      letterSpacing = ts.letterSpacing.unit === "PERCENT"
        ? ts.letterSpacing.value + "%"
        : ts.letterSpacing.value + "px";
    }

    var tsProps = [];
    if (fontFamily)          tsProps.push({ key: "font-family",     value: fontFamily });
    if (fontSize)            tsProps.push({ key: "font-size",       value: fontSize });
    if (fontWeight)          tsProps.push({ key: "font-weight",     value: fontWeight });
    if (lineHeight)          tsProps.push({ key: "line-height",     value: lineHeight });
    if (letterSpacing !== "0") tsProps.push({ key: "letter-spacing", value: letterSpacing });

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

figma.ui.onmessage = function(msg) {
  if (msg.type === "getStorage") {
    Promise.all([
      figma.clientStorage.getAsync("apiKey"),
      figma.clientStorage.getAsync("projectId"),
    ]).then(function(values) {
      figma.ui.postMessage({ type: "storage", apiKey: values[0] || "", projectId: values[1] || "" });
    });
  }

  if (msg.type === "setStorage") {
    figma.clientStorage.setAsync("apiKey",     msg.apiKey);
    figma.clientStorage.setAsync("projectId",  msg.projectId);
  }

  if (msg.type === "collect") {
    var tokens = collectTokens();
    figma.ui.postMessage({
      type:     "tokens",
      tokens:   tokens,
      fileName: figma.root.name,
    });
  }

  if (msg.type === "close") figma.closePlugin();
};
