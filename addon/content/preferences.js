/* Qualitative Studio Preferences Pane Controller */
/* global Zotero, window, document, AporiaPipelineGuideZotero */
"use strict";

window.QualitativeStudioPrefs = {
  init() {
    const api = Zotero.QualitativeStudio;
    if (!api) return;
    const pgz =
      (typeof Zotero !== "undefined" && Zotero ? Zotero.AporiaPipelineGuideZotero : null) ||
      window.AporiaPipelineGuideZotero ||
      (typeof AporiaPipelineGuideZotero !== "undefined" ? AporiaPipelineGuideZotero : null);
    if (pgz && typeof pgz.enhancePreferenceBrandRow === "function") {
      pgz.enhancePreferenceBrandRow(document, {
        rowSelector: ".zqs-brand-row",
        textMarkId: "zqs-pref-aa-btn",
        sealId: "zqs-pref-aa-seal",
        stageId: "l15",
        guideId: "qualitative-studio",
        sourcePluginId: "zotero-qualitative-studio@asstrole",
        sourcePluginName: "Qualitative Studio Preferences (Zotero)",
      });
    }
    if (pgz && typeof pgz.mountZoteroAvionicsSlots === "function") {
      pgz.mountZoteroAvionicsSlots(document);
    }

    this.renderSuitePills(api);

    const bindVal = (id, prefKey) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.value = String(api.getPref(prefKey, "") ?? "");
      if (el._zqsBound) return;
      el._zqsBound = true;
      el.addEventListener("change", () => api.setPref(prefKey, String(el.value || "")));
    };

    const bindCheck = (id, prefKey) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.checked = Boolean(api.getPref(prefKey, false));
      if (el._zqsBound) return;
      el._zqsBound = true;
      el.addEventListener("change", () => api.setPref(prefKey, Boolean(el.checked)));
    };

    bindCheck("zqs-pref-inc-anns", "includePdfAnnotations");
    bindCheck("zqs-pref-inc-tags", "includeItemTags");
    bindVal("zqs-pref-cooc-scope", "coocScope");
    bindVal("zqs-pref-memo-tag", "memoTag");
    bindVal("zqs-pref-transcript-tag", "transcriptTag");
    bindCheck("zqs-pref-consolidate", "consolidateMenus");

    const bindClick = (id, fn) => {
      const el = document.getElementById(id);
      if (el && !el._zqsBound) {
        el._zqsBound = true;
        el.addEventListener("command", fn);
        el.addEventListener("click", fn);
      }
    };
    bindClick("zqs-pref-open-studio", () => api.openWindow({ parentWin: window }));
    bindClick("zqs-pref-open-demo", () => api.openWindow({ parentWin: window, initialTab: "media", loadDemo: true }));
    bindClick("zqs-pref-aa-btn", () => api.openCommandCenterOrStudio(window));
  },

  renderSuitePills(api) {
    const host = document.getElementById("zqs-suite-pills");
    if (!host) return;
    host.textContent = "";
    const peers = api.getSuiteCompanions ? api.getSuiteCompanions() : [];
    for (let i = 0; i < peers.length; i++) {
      const p = peers[i];
      const pill = document.createElementNS("http://www.w3.org/1999/xhtml", "span");
      pill.setAttribute("class", "zqs-suite-pill" + (p.active ? " is-active" : ""));
      const dot = document.createElementNS("http://www.w3.org/1999/xhtml", "span");
      dot.setAttribute("class", "zqs-suite-dot");
      pill.appendChild(dot);
      pill.appendChild(document.createTextNode(`${p.layer} · ${p.name}`));
      host.appendChild(pill);
    }
  },
};
