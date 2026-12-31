(() => {
  "use strict";

  const sans = 'Helvetica, Arial, sans-serif';
  const serif = 'Georgia, "Times New Roman", serif';
  const mono = '"Courier New", monospace';
  const genericFamily = /, (sans-serif|serif|monospace)$/;
  const font = (name, category, weights = "400;500;600;700") => ({
    name,
    stack: '"' + name + '", ' + category,
    family: name + ":wght@" + weights
  });

  const fonts = {
    system: { name: "Helvetica Neue", stack: '"Helvetica Neue", ' + sans },
    arial: { name: "Arial", stack: "Arial, " + sans },
    georgia: { name: "Georgia", stack: serif },
    times: { name: "Times New Roman", stack: '"Times New Roman", ' + serif },
    courier: { name: "Courier New", stack: mono },
    inter: font("Inter", sans),
    geist: font("Geist", sans),
    instrument: font("Instrument Sans", sans),
    work: font("Work Sans", sans),
    dm: font("DM Sans", sans),
    manrope: font("Manrope", sans),
    bricolage: font("Bricolage Grotesque", sans),
    archivo: font("Archivo", sans),
    barlow: font("Barlow Condensed", sans),
    plex: font("IBM Plex Mono", mono),
    space: font("Space Mono", mono, "400;700"),
    baskervville: font("Baskervville", serif, "400"),
    cormorant: font("Cormorant Garamond", serif),
    crimson: font("Crimson Pro", serif),
    fraunces: font("Fraunces", serif),
    instrumentSerif: font("Instrument Serif", serif, "400"),
    playfair: font("Playfair Display", serif),
    dmSerif: font("DM Serif Display", serif, "400")
  };
  const chinese = {
    system: { name: "System sans serif", stack: '"PingFang TC", "Microsoft JhengHei", sans-serif' },
    systemSerif: { name: "System serif", stack: '"Songti TC", "PMingLiU", serif' },
    notoSans: font("Noto Sans TC", '"PingFang TC", "Microsoft JhengHei", sans-serif'),
    notoSerif: font("Noto Serif TC", '"Songti TC", "PMingLiU", serif')
  };
  const defaults = {
    siteName: "susu",
    siteNameZh: "蘇子誠",
    showExhibitionsZh: true,
    background: "#f6f5f0",
    bodyFont: "system",
    displayFont: "system",
    chineseFont: "system",
    bodyScale: "1",
    displayScale: "1",
    slideshowFeather: "48",
    homepageMode: "slideshow",
    homepageVideoZoom: "85"
  };

  const rgb = hex => hex.slice(1).match(/../g).map(ch => parseInt(ch, 16));
  const linear = component => component <= .04045 ? component / 12.92 : ((component + .055) / 1.055) ** 2.4;
  const luminance = color => rgb(color).reduce((value, component, i) => value + linear(component / 255) * [.2126, .7152, .0722][i], 0);
  const contrast = (a, b) => {
    const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (values[0] + .05) / (values[1] + .05);
  };
  const blend = (start, end, fraction) => "#" + rgb(start).map((value, i) =>
    Math.round(value * (1 - fraction) + rgb(end)[i] * fraction).toString(16).padStart(2, "0")
  ).join("");

  function normalize(value = {}) {
    const result = { ...defaults, ...value };
    result.siteName = typeof result.siteName === "string" ? result.siteName.trim() || defaults.siteName : defaults.siteName;
    result.siteNameZh = typeof result.siteNameZh === "string" ? result.siteNameZh.trim() : defaults.siteNameZh;
    result.showExhibitionsZh = result.showExhibitionsZh !== false;
    if (!/^#[\da-f]{6}$/i.test(result.background)) result.background = defaults.background;
    for (const key of ["bodyFont", "displayFont"]) if (!Object.hasOwn(fonts, result[key])) result[key] = defaults[key];
    if (!Object.hasOwn(chinese, result.chineseFont)) result.chineseFont = defaults.chineseFont;
    for (const key of ["bodyScale", "displayScale"]) {
      const scale = Number(result[key]);
      result[key] = Number.isFinite(scale) && scale >= .8 && scale <= 1.3 ? String(scale) : defaults[key];
    }
    const feather = result.slideshowFeather === null || result.slideshowFeather === "" ? NaN : Number(result.slideshowFeather);
    result.slideshowFeather = Number.isFinite(feather) ? String(Math.round(Math.min(180, Math.max(0, feather)))) : defaults.slideshowFeather;
    result.homepageMode = result.homepageMode === "video" ? "video" : "slideshow";
    const zoom = result.homepageVideoZoom === null || result.homepageVideoZoom === "" ? NaN : Number(result.homepageVideoZoom);
    result.homepageVideoZoom = Number.isFinite(zoom) ? String(Math.round(Math.min(100, Math.max(45, zoom)))) : defaults.homepageVideoZoom;
    return result;
  }

  function loadFonts(families, slot) {
    const stylesheet = [...new Set(families.filter(Boolean))].sort()
      .map(family => "family=" + family.replaceAll(" ", "+")).join("&");
    const old = document.getElementById(slot);
    if (!stylesheet) {
      old?.remove();
      return;
    }
    const url = "https://fonts.googleapis.com/css2?" + stylesheet + "&display=swap";
    if (old?.getAttribute("href") === url) return;
    const link = old || document.createElement("link");
    link.id = slot;
    link.rel = "stylesheet";
    link.setAttribute("href", url);
    if (!old) document.head.append(link);
  }

  function bilingualStack(latin, tc) {
    return latin.stack.replace(genericFamily, (_, fallback) =>
      ", " + tc.stack.replace(genericFamily, "") + ", " + fallback
    );
  }

  function apply(target, settings, slot) {
    const theme = normalize(settings);
    const paper = theme.background.toLowerCase();
    let ink = contrast("#1c2019", paper) >= contrast("#f6f5f0", paper) ? "#1c2019" : "#f6f5f0";
    if (contrast(ink, paper) < 4.5) ink = luminance(ink) < .5 ? "#000000" : "#ffffff";
    const dark = luminance(ink) > .5;
    const muted = blend(ink, paper, .24);
    const body = fonts[theme.bodyFont];
    const display = fonts[theme.displayFont];
    const tc = chinese[theme.chineseFont];
    const vars = {
      "--paper": paper,
      "--ink": ink,
      "--quiet": paper === defaults.background ? "#51574a" : contrast(muted, paper) > 4.5 ? muted : ink,
      "--line": paper === defaults.background ? "#c9cbbf" : blend(paper, ink, .24),
      "--soft": paper === defaults.background ? "#eeeee5" : blend(paper, ink, .08),
      "--focus": dark ? "#dce9ac" : ink,
      "--body-font": bilingualStack(body, tc),
      "--display-font": bilingualStack(display, tc),
      "--chinese-font": tc.stack,
      "--body-scale": theme.bodyScale,
      "--display-scale": theme.displayScale,
      "--slideshow-feather": theme.slideshowFeather + "px",
      "--homepage-video-zoom": String(Number(theme.homepageVideoZoom) / 100),
      "color-scheme": dark ? "dark" : "light"
    };
    for (const [key, value] of Object.entries(vars)) target.style.setProperty(key, value);
    loadFonts([body.family, display.family], slot);
    loadFonts([tc.family], slot + "-chinese");
    return theme;
  }

  function updateWordmarks(theme) {
    const title = [theme.siteName, theme.siteNameZh].filter(Boolean).join(" ");
    for (const wordmark of document.querySelectorAll("[data-wordmark]")) {
      wordmark.style.setProperty("--chinese-font", chinese[theme.chineseFont].stack);
      wordmark.textContent = theme.siteName;
      if (theme.siteNameZh) {
        const chineseName = document.createElement("span");
        chineseName.lang = "zh-Hant";
        chineseName.textContent = theme.siteNameZh;
        wordmark.append(chineseName);
      }
      wordmark.setAttribute("aria-label", title + ", home");
    }
    return title;
  }

  function featureSlides(slides, settings) {
    if (normalize(settings).homepageMode !== "video") return slides;
    const video = slides.find(item => item.type === "video" && item.src);
    return video ? [video] : slides.slice(0, 1);
  }

  // The live page and editor use the same framing and feather aperture.
  function mountFeatureMedia(stage, media, slide, singleVideo) {
    const fit = slide.type === "video" ? slide.videoFit : slide.fit;
    stage.style.setProperty("--fit", fit === "contain" ? "contain" : "cover");
    stage.style.setProperty("--position", slide.position || "center");
    stage.classList.toggle("single-video-stage", singleVideo);
    stage.dataset.fit = fit === "contain" ? "contain" : "cover";
    if (!singleVideo) {
      stage.replaceChildren(media);
      return;
    }
    const aperture = document.createElement("div");
    aperture.className = "video-aperture";
    function updateRatio() {
      const width = media.videoWidth || media.naturalWidth || Number(slide.width);
      const height = media.videoHeight || media.naturalHeight || Number(slide.height);
      const ratio = width > 0 && height > 0 ? width / height : 4 / 3;
      aperture.style.setProperty("--feature-media-ratio", String(ratio));
    }
    updateRatio();
    media.addEventListener(media.tagName === "VIDEO" ? "loadedmetadata" : "load", updateRatio, { once: true });
    aperture.append(media);
    stage.replaceChildren(aperture);
  }

  window.portfolioAppearance = { fonts, chinese, defaults, normalize, apply, updateWordmarks, featureSlides, mountFeatureMedia };
})();
