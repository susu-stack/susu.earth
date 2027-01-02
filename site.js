(() => {
  "use strict";

  const main = document.querySelector("#main");
  const home = document.querySelector("#home");
  const viewer = document.querySelector("#image-viewer");
  const appearance = window.portfolioAppearance;
  const preview = window.parent !== window && new URLSearchParams(location.search).has("studio-preview");
  let content = window.portfolioContent && window.preparePortfolioWorks(window.portfolioContent);
  let activePage = "";
  let workLanguage = "en";
  let theme;
  let siteTitle;
  let stopFeature = () => {};
  let viewerImages = [];
  let viewerIndex = 0;
  let viewerImage;
  let viewerTrigger;
  const viewerStage = viewer.querySelector(".viewer-stage");
  const viewerZoom = viewer.querySelector('[data-viewer="zoom"]');

  function applyAppearance() {
    theme = appearance.apply(document.documentElement, content.appearance, "portfolio-fonts");
    siteTitle = appearance.updateWordmarks(theme);
    document.querySelector('meta[name="theme-color"]').content = theme.background;
    document.querySelector('meta[property="og:title"]').content = siteTitle;
    const cv = (content.artist.links || []).find(item => item.label?.trim().toLowerCase() === "cv");
    const cvLink = document.querySelector("[data-cv-link]");
    if (cvLink && cv) cvLink.href = externalUrl(cv.url) || "susu-cv.pdf";
  }

  function el(tag, className = "", text = "") {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function link(label, href, className = "") {
    const a = el("a", className, label);
    a.href = href;
    return a;
  }

  function appendExternalLinks(container, items, chinese = false) {
    for (const item of items) {
      const href = externalUrl(item.url);
      const label = (chinese ? item.labelZh || item.label : item.label)?.trim();
      if (href && label) container.append(link(label, href));
    }
  }

  function translated(text) {
    const node = el("span", "translated", text);
    node.lang = "zh-Hant";
    return node;
  }

  function url(value, allowed, relative = false) {
    if (!value) return "";
    try {
      const parsed = new URL(value, location.href);
      if (allowed.includes(parsed.protocol)) return parsed.href;
      if (relative && location.protocol === "file:" && parsed.href.startsWith(new URL("assets/", location.href).href)) return parsed.href;
    } catch {}
    return "";
  }

  function mediaUrl(value) {
    const resolved = url(value, preview ? ["https:", "http:", "blob:"] : ["https:", "http:"], true);
    if (!resolved) return "";
    const parsed = new URL(resolved);
    if (parsed.hostname !== "github.com") return resolved;
    const blob = parsed.pathname.match(/^\/([^/]+)\/([^/]+)\/blob\/(.+)$/);
    return blob ? "https://raw.githubusercontent.com/" + blob.slice(1).join("/") : resolved;
  }
  const externalUrl = value => value === "susu-cv.pdf" ? new URL(value, location.href).href : url(value, ["https:", "http:"], true);
  const showLink = slug => "#show=" + encodeURIComponent(slug);
  const workLink = slug => "#work=" + encodeURIComponent(slug);
  const showList = () => [...content.shows].sort((a, b) => Number(b.year) - Number(a.year));

  function groupMedia(group, show) {
    if (!show) return group.media || [];
    if (!group.sources) return show.media;
    const items = new Map(show.media.map(item => [item.originalSrc || item.src, item]));
    return group.sources.map(src => items.get(src)).filter(Boolean);
  }

  function workExhibitions(work, exhibitions) {
    return [...new Set(work.groups.map(group => group.show))].map(slug => exhibitions.get(slug)).filter(Boolean);
  }

  function exhibitionPlace(show) {
    return [show.venue, show.location].filter(Boolean).join(" · ");
  }

  function archiveExhibitions(shows) {
    const list = el("ul", "archive-exhibitions");
    for (const show of shows) {
      const row = el("li");
      row.append(el("span", "archive-exhibition-title", show.title));
      const place = exhibitionPlace(show);
      if (place) row.append(el("span", "archive-exhibition-place", place));
      list.append(row);
    }
    return list;
  }

  function paragraphs(text, lang) {
    const group = el("div", "prose");
    if (lang) group.lang = lang;
    for (const paragraph of text.split(/\n\s*\n/)) group.append(el("p", "", paragraph));
    return group;
  }

  function makeMedia(item, isSlide = false) {
    const src = mediaUrl(item.src);
    const label = item.alt || item.caption || item.title || "Artwork documentation";
    if (!src) return el("span", "media-unavailable", "Media unavailable");
    const media = el(item.type === "video" ? "video" : "img");
    if (item.type === "video") {
      media.controls = !isSlide;
      if (isSlide) media.setAttribute("muted", "");
      media.defaultMuted = isSlide;
      media.muted = isSlide;
      media.setAttribute("playsinline", "");
      media.playsInline = true;
      media.preload = isSlide ? "auto" : "none";
      media.setAttribute("aria-label", label);
      const poster = mediaUrl(item.poster);
      if (poster) media.poster = poster;
    } else {
      media.alt = label;
      media.decoding = "async";
      if (isSlide) media.fetchPriority = "high";
      else media.loading = "lazy";
    }
    media.addEventListener("error", () => {
      media.replaceWith(el("span", "media-unavailable", "Media unavailable"));
    }, { once: true });
    media.src = src;
    return media;
  }

  function thumbnail(first) {
    const src = first && mediaUrl(first.thumb || (first.type === "image" ? first.src : first.poster));
    if (!src) return el("span", "thumb");
    const image = el("img", "thumb");
    image.alt = "";
    image.src = src;
    image.loading = "lazy";
    image.decoding = "async";
    image.addEventListener("error", () => image.replaceWith(el("span", "thumb")), { once: true });
    return image;
  }

  function renderHome() {
    main.append(home.content.cloneNode(true));
    main.querySelector("[data-works-zh]").hidden = !theme.showExhibitionsZh;
    const list = main.querySelector(".archive-list");
    const shows = showList();
    const exhibitions = new Map(shows.map(show => [show.slug, show]));
    const years = content.works.flatMap(work => String(work.year || "").match(/\d{4}/g) || []).sort();
    if (years.length) {
      const firstYear = years[0];
      const latest = years.at(-1);
      main.querySelector(".archive-range").textContent = firstYear === latest ? latest : firstYear + " – " + latest;
    }
    content.works.forEach(work => {
      const row = link("", workLink(work.slug), "archive-row");
      const title = el("span", "archive-title");
      title.append(el("span", "", work.title));
      if (work.titleZh) title.append(translated(work.titleZh));
      const media = work.groups.flatMap(group => groupMedia(group, exhibitions.get(group.show)));
      const cover = media.find(item => work.cover && (item.originalSrc || item.src) === work.cover)
        || media.find(item => item.type === "image" || item.poster);
      row.append(el("span", "archive-year", work.year), thumbnail(cover), title);
      const shows = workExhibitions(work, exhibitions);
      if (shows.length) row.append(archiveExhibitions(shows));
      list.append(row);
    });
    renderWriting(false);
    stopFeature = startFeature(main.querySelector(".feature"), appearance.featureSlides(content.slides, theme), shows);
  }

  function startFeature(feature, slides, shows) {
    if (!slides.length) {
      feature.hidden = true;
      return () => {};
    }
    const stage = feature.querySelector(".stage");
    const credit = feature.querySelector(".feature-credit");
    const count = feature.querySelector(".slide-count");
    const playVideo = feature.querySelector(".feature-play");
    const status = feature.querySelector('[role="status"]');
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const abort = new AbortController();
    const options = { signal: abort.signal };
    const rotates = slides.length > 1;
    const singleVideo = !rotates && theme.homepageMode === "video" && slides[0].type === "video";
    feature.classList.toggle("single-feature", !rotates);
    if (!rotates) feature.removeAttribute("aria-roledescription");
    const hit = el("button", "stage-hit");
    hit.type = "button";
    let index = 0;
    let playing = !reducedMotion.matches;
    let keyboardFocus = false;
    let inView = true;
    let video;
    let blocked = false;
    let broken = false;
    let videoRequest = 0;
    let timer;
    let touchStart;
    let suppressClick = false;

    const active = () => playing && !keyboardFocus && inView && !document.hidden;
    const videoLimit = () => Number(slides[index].videoSeconds) || Infinity;

    function later(seconds) {
      clearTimeout(timer);
      if (rotates && active()) timer = setTimeout(() => select(index + 1), seconds * 1000);
    }

    function updateControls() {
      playVideo.hidden = !video || broken || (playing && !blocked);
    }

    function sync() {
      clearTimeout(timer);
      const request = ++videoRequest;
      const current = video;
      updateControls();
      if (!active()) {
        current?.pause();
        return;
      }
      if (!current) {
        later(Math.max(2, Math.min(180, Number(slides[index].seconds) || 7)));
        return;
      }
      if (broken) {
        later(4);
        return;
      }
      if (blocked) return;
      current.muted = true;
      current.play()?.catch(error => {
        if (request !== videoRequest || current !== video || error.name === "AbortError") return;
        if (error.name === "NotAllowedError") {
          blocked = true;
          updateControls();
        } else if (current.error || error.name === "NotSupportedError") {
          broken = true;
          updateControls();
          later(4);
        }
      });
      if (current.readyState < 3) later(18);
    }

    function select(next, announce = false) {
      const stageHadFocus = stage.contains(document.activeElement);
      video?.pause();
      index = (next + slides.length) % slides.length;
      blocked = false;
      broken = false;
      const slide = slides[index];
      const entry = shows.find(show => show.slug === slide.show);
      const work = Object.hasOwn(slide, "work")
        ? content.works.find(work => work.slug === slide.work)
        : content.works.find(work => entry && work.groups.some(group => group.show === entry.slug));
      const title = slide.title || work?.title || entry?.title || slide.caption || "Selected work";
      const titleNode = el("span", "feature-title", title);
      if (slide.titleZh) titleNode.append(translated(slide.titleZh));
      const byline = entry ? [entry.venue, entry.year].filter(Boolean).join(" · ") : slide.caption;
      const target = work ? workLink(work.slug) : entry && !Object.hasOwn(slide, "work") ? showLink(entry.slug) : "";
      const caption = target ? link("", target) : el("div");
      if (singleVideo) {
        const year = work?.year || entry?.year;
        caption.append(el("span", "feature-excerpt", "video excerpt from “" + title + "”" + (year ? " (" + year + ")" : "")));
      } else {
        caption.append(titleNode);
        if (byline) caption.append(el("span", "feature-meta", byline));
      }
      credit.replaceChildren(caption);

      const media = makeMedia(slide, true);
      video = media.tagName === "VIDEO" ? media : undefined;
      appearance.mountFeatureMedia(stage, media, slide, singleVideo);
      if (rotates) {
        hit.setAttribute("aria-label", "Next slide. Current slide: " + title);
        stage.append(hit);
        if (stageHadFocus) hit.focus({ preventScroll: true });
      }
      if (video) {
        video.loop = !rotates;
        media.addEventListener("playing", () => {
          if (video !== media) return;
          clearTimeout(timer);
        });
        media.addEventListener("waiting", () => {
          if (video === media && !blocked) later(18);
        });
        media.addEventListener("ended", () => {
          if (video === media && rotates && active()) select(index + 1);
        });
        media.addEventListener("timeupdate", () => {
          if (video === media && rotates && active() && media.currentTime >= videoLimit()) select(index + 1);
        });
        media.addEventListener("error", () => {
          if (video !== media) return;
          broken = true;
          updateControls();
          later(4);
        });
      }
      count.hidden = !rotates;
      count.textContent = String(index + 1).padStart(2, "0") + " / " + String(slides.length).padStart(2, "0");
      if (announce) status.textContent = "Slide " + (index + 1) + " of " + slides.length + ". " + title;
      sync();
    }

    function step(direction) {
      if (rotates) select(index + direction, true);
    }

    function resume() {
      playing = true;
      keyboardFocus = false;
      blocked = false;
      sync();
    }

    playVideo.addEventListener("click", resume, options);
    hit.addEventListener("click", () => {
      if (!suppressClick) step(1);
      suppressClick = false;
    }, options);
    feature.addEventListener("focusin", event => {
      if (event.target !== playVideo && event.target.matches(":focus-visible") && playing && !keyboardFocus) {
        keyboardFocus = true;
        sync();
      }
    }, options);
    feature.addEventListener("focusout", event => {
      if (keyboardFocus && !feature.contains(event.relatedTarget)) {
        keyboardFocus = false;
        sync();
      }
    }, options);
    feature.addEventListener("keydown", event => {
      if (!rotates || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
      event.preventDefault();
      step(event.key === "ArrowLeft" ? -1 : 1);
    }, options);
    stage.addEventListener("pointerdown", event => {
      touchStart = event.pointerType === "touch" ? [event.clientX, event.clientY] : undefined;
      suppressClick = false;
    }, options);
    stage.addEventListener("pointerup", event => {
      if (!touchStart || !rotates) return;
      const dx = event.clientX - touchStart[0];
      const dy = event.clientY - touchStart[1];
      touchStart = undefined;
      if (Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
      suppressClick = true;
      step(dx < 0 ? 1 : -1);
    }, options);
    stage.addEventListener("pointercancel", () => { touchStart = undefined; }, options);
    document.addEventListener("visibilitychange", sync, options);
    reducedMotion.addEventListener("change", () => {
      playing = !reducedMotion.matches;
      sync();
    }, options);
    const observer = new IntersectionObserver(([record]) => {
      if (inView === record.isIntersecting) return;
      inView = record.isIntersecting;
      sync();
    });
    observer.observe(stage);
    select(0);
    return () => {
      abort.abort();
      observer.disconnect();
      clearTimeout(timer);
      ++videoRequest;
      video?.pause();
      video = undefined;
    };
  }

  function setImageZoom(zoomed) {
    if (zoomed && (!viewerImage || !viewerImage.naturalWidth)) return;
    if (zoomed) {
      const { width, height } = viewerImage.getBoundingClientRect();
      viewerImage.style.width = 2 * width + "px";
      viewerImage.style.height = 2 * height + "px";
      viewerStage.classList.add("is-zoomed");
    } else {
      viewerStage.classList.remove("is-zoomed");
      if (viewerImage) {
        viewerImage.style.width = "";
        viewerImage.style.height = "";
      }
    }
    viewerStage.scrollLeft = zoomed ? (viewerStage.scrollWidth - viewerStage.clientWidth) / 2 : 0;
    viewerStage.scrollTop = zoomed ? (viewerStage.scrollHeight - viewerStage.clientHeight) / 2 : 0;
    viewerZoom.setAttribute("aria-pressed", String(zoomed));
    viewerZoom.textContent = zoomed ? "Zoom out" : "Zoom in";
  }

  function showViewerImage(index) {
    viewerIndex = (index + viewerImages.length) % viewerImages.length;
    const item = viewerImages[viewerIndex];
    setImageZoom(false);
    viewerImage = makeMedia(item, true);
    const current = viewerImage;
    viewerStage.replaceChildren(current);
    viewerZoom.disabled = !current.naturalWidth;
    current.addEventListener("load", () => {
      if (current === viewerImage) viewerZoom.disabled = false;
    }, { once: true });
    viewer.querySelector(".viewer-count").textContent = (viewerIndex + 1) + " / " + viewerImages.length;
    viewer.querySelector(".viewer-caption").textContent = item.caption || "";
  }

  function openViewer(images, index, trigger) {
    viewerImages = images;
    viewerTrigger = trigger;
    viewer.querySelector('[data-viewer="previous"]').hidden = images.length < 2;
    viewer.querySelector('[data-viewer="next"]').hidden = images.length < 2;
    showViewerImage(index);
    viewer.showModal();
  }

  viewer.addEventListener("click", event => {
    const action = event.target.closest("[data-viewer]")?.dataset.viewer;
    if (action === "close") viewer.close();
    if (action === "previous") showViewerImage(viewerIndex - 1);
    if (action === "next") showViewerImage(viewerIndex + 1);
    if (action === "zoom") setImageZoom(!viewerStage.classList.contains("is-zoomed"));
  });
  viewer.addEventListener("keydown", event => {
    if (viewerImages.length < 2 || viewerStage.classList.contains("is-zoomed") || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    showViewerImage(viewerIndex + (event.key === "ArrowLeft" ? -1 : 1));
  });
  viewer.addEventListener("close", () => {
    setImageZoom(false);
    viewerStage.replaceChildren();
    viewerTrigger?.focus({ preventScroll: true });
    viewerImage = viewerTrigger = undefined;
    viewerImages = [];
  });

  // Treat each row as an editorial spread: matching image heights, natural
  // proportional widths, and captions aligned at the bottom of the media.
  function galleryRows(items, layout) {
    const rows = [];
    const columns = layout === "three" ? 3 : layout === "stack" ? 1 : 2;
    let pending = [];
    function flush() {
      if (pending.length) {
        // A genuine one-image gallery is a hero, not an orphan.
        rows.push({ items: pending, columns: items.length === 1 ? 1 : columns });
        pending = [];
      }
    }
    for (const [index, item] of items.entries()) {
      const full = item.wide || item.type === "video" || (layout === "lead" && index === 0);
      if (full) {
        flush();
        rows.push({ items: [item], columns: 1 });
      } else {
        pending.push(item);
        if (pending.length === columns) flush();
      }
    }
    flush();
    return rows;
  }

  const galleryCaptionLabels = {
  "Family Time 家庭時間, installation view.": "Installation view",
  "Family Time 家庭時間, detail.": "Detail view",
  "Exhibition documentation.": "Exhibition documentation",
  "Website still.": "Website still",
  "Seeing a reflection, 2023, plaster, diatomaceous earth and fiberglass (edition of 3), 95 x 67.5 x 3cm": "Seeing a reflection — Installation view",
  "Seeing a reflection (detail), 2023, plaster, diatomaceous earth and fiberglass (edition of 3)": "Seeing a reflection — Detail view",
  "Walking under a spectrum, 2023, plaster and diatomaceous earth (unique edition of 13), 12.5 x 10 x 10cm each": "Walking under a spectrum — Installation view",
  "Walking under a spectrum (detail), 2023, plaster and diatomaceous earth (unique edition of 13)": "Walking under a spectrum — Detail view",
  "Flying past a beam, 2023, PLA and ready made rubber foot, 352 x 6 x 6cm": "Flying past a beam — Installation view",
  "Installation view": "Installation view",
  "Research image, epoxy resin, photosensitive crystal (strontium aluminate)": "Research image",
  "‘Remember to Dive 回溯潛水’ (detail), Video projection (08:45 min), plaster, soft pastel, fiberglass, water; coins from viewer interaction.": "Detail view",
  "‘Remember to Dive 回溯潛水’ (installation view), plaster, soft pastel, fiberglass, water.": "Installation view",
  "Video projection (6:30 min), sound (4:30 min), laser cut MDF, soft pastel, steel, acrylic wheels. Image Courtesy of play_station.": "Installation view · Courtesy of play_station",
  "Remember to Dive 回溯潛水 (video still), 2022.": "Video still",
  "The moon and the pavement (installation view), 2022. Photo by Nancy Zhou.": "Installation view · Photo: Nancy Zhou",
  "promising.space (still), 2021, HTML website. Window Gallery Online, 2021.": "Website still",
  "Proof of Living, MFA (New Media Art) Degree Show, installation view.": "Installation view",
  "Catch Me if You Can, detail of the laser-engraved crystal sphere.": "Detail view",
  "Catch Me if You Can, cast cement at the base of the fountain.": "Detail view",
  "Catch Me if You Can, fountain detail.": "Detail view",
  "Months of Longing, acrylic vessel installed on the gallery wall.": "Installation view",
  "Months of Longing, detail of the vessel.": "Detail view",
  "Months of Longing, disposable contact lenses suspended in water.": "Detail view",
  "Story (1), installation view with the suspended braid.": "Installation view",
  "Story (1), detail of the two e-paper displays.": "Detail view",
  "Proof of Living, installation view of the identity photographs.": "Installation view",
  "Proof of Living, detail of the photographs on the metal mount.": "Detail view",
  "BMW Fortnite Drug Dealer, detail.": "Detail view",
  "BMW Fortnite Drug Dealer, installation view at MSJD Gallery.": "Installation view",
  "University of Politics, photographed from above at MSJD Gallery.": "Installation view",
  "University of Politics, installation view at MSJD Gallery.": "Installation view",
  "Coco and Aiai, installation detail at Te Tuhi. Image courtesy of Te Tuhi.": "Detail view · Courtesy of Te Tuhi",
  "Offerings, 2025. Studio documentation.": "Studio documentation",
  "Coco and Aiai, video still.": "Video still"
};
  const captionLabelsZh = {"Installation view":"裝置現場","Detail view":"作品局部","Studio documentation":"工作室紀錄","Exhibition documentation":"展覽紀錄","Research image":"研究影像","Website still":"網站畫面","Video still":"錄像截圖","Video excerpt":"錄像節選","Courtesy of":"圖片提供：","Photo:":"攝影："};
  function galleryCaption(item, chinese = false) {
    const caption = galleryCaptionLabels[item.caption] || item.caption || "";
    return chinese ? Object.entries(captionLabelsZh).reduce((text, [en, zh]) => text.replace(en, zh), caption) : caption;
  }

  function renderGallery(items, context = "", layout = "auto", align = "center", chinese = false) {
    const gallery = el("div", "gallery");
    gallery.dataset.layout = ["stack", "two", "three", "lead"].includes(layout) ? layout : "auto";
    gallery.dataset.align = ["left", "right"].includes(align) ? align : "center";
    const images = items.filter(item => item.type !== "video" && mediaUrl(item.src)).map(item =>
      context ? { ...item, caption: [galleryCaption(item, chinese), context].filter(Boolean).join("\n") } : item
    );
    let imageIndex = 0;
    for (const plan of galleryRows(items, gallery.dataset.layout)) {
      const row = el("div", "gallery-row");
      row.dataset.columns = String(plan.columns);
      if (plan.items.length < plan.columns) row.classList.add("gallery-row-partial");
      row.style.setProperty("--row-columns", String(plan.columns));
      row.style.setProperty("--row-size", String(plan.items.length));
      row.style.setProperty("--row-gaps", String(plan.items.length - 1));
      row.style.setProperty("--column-gaps", String(plan.columns - 1));
      const ratios = plan.items.map(() => 4 / 3);
      function sizeRow() {
        row.style.setProperty("--row-tracks", ratios.map(r => "minmax(0, " + r + "fr)").join(" "));
        row.style.setProperty("--row-ratio", String(ratios.reduce((a, b) => a + b, 0)));
      }
      for (const [position, item] of plan.items.entries()) {
        const figure = el("figure");
        const media = makeMedia(item);
        function setRatio() {
          const width = media.naturalWidth || media.videoWidth || Number(item.width);
          const height = media.naturalHeight || media.videoHeight || Number(item.height);
          if (width > 0 && height > 0 && Number.isFinite(width / height)) {
            ratios[position] = width / height;
          }
          figure.style.setProperty("--media-ratio", String(ratios[position]));
          sizeRow();
        }
        setRatio();
        if (media.tagName === "IMG") {
          media.addEventListener("load", setRatio, { once: true });
          const index = imageIndex++;
          const enlarge = el("button", "gallery-image-button");
          enlarge.type = "button";
          enlarge.setAttribute("aria-label", "Enlarge image " + (index + 1) + ": " + media.alt);
          enlarge.append(media);
          enlarge.addEventListener("click", () => openViewer(images, index, enlarge));
          figure.append(enlarge);
        } else {
          if (media.tagName === "VIDEO") media.addEventListener("loadedmetadata", setRatio, { once: true });
          figure.append(media);
        }
        if (item.caption || context) {
          const caption = el("figcaption");
          if (item.caption) caption.append(el("span", "image-caption", galleryCaption(item, chinese)));
          if (context) caption.append(el("span", "image-exhibition", context));
          figure.append(caption);
        }
        row.append(figure);
      }
      gallery.append(row);
    }
    return gallery;
  }

  function renderShow(slug) {
    const shows = showList();
    const index = shows.findIndex(show => show.slug === slug);
    if (index < 0) return renderMissing();
    const show = shows[index];
    const page = el("article", "detail");
    const header = el("header", "detail-head");
    const title = el("div");
    title.append(el("h1", "page-title", show.title));
    if (show.titleZh) {
      const translation = el("p", "detail-translation", show.titleZh);
      translation.lang = "zh-Hant";
      title.append(translation);
    }
    const meta = el("div", "detail-meta");
    meta.append(el("p", "", [show.venue, show.year].filter(Boolean).join(" · ")));
    [show.location, show.kind, show.dates].filter(Boolean).forEach(item => meta.append(el("p", "", item)));
    header.append(title, meta);
    page.append(link("All works", "#works", "back-link"), header);

    if (show.description || show.descriptionZh) {
      const copy = el("div", "detail-copy");
      if (show.description) copy.append(paragraphs(show.description, "en"));
      if (show.descriptionZh) copy.append(paragraphs(show.descriptionZh, "zh-Hant"));
      page.append(copy);
    }
    const extra = el("div", "detail-extra");
    if (show.credits) extra.append(el("p", "", show.credits));
    appendExternalLinks(extra, show.links);
    if (extra.childElementCount) page.append(extra);
    if (show.media.length) page.append(renderGallery(show.media));
    const navigation = el("nav", "detail-nav");
    navigation.setAttribute("aria-label", "More exhibitions");
    if (shows[index - 1]) navigation.append(link("Newer · " + shows[index - 1].title, showLink(shows[index - 1].slug)));
    if (shows[index + 1]) navigation.append(link("Older · " + shows[index + 1].title, showLink(shows[index + 1].slug)));
    if (navigation.childElementCount) page.append(navigation);
    main.append(page);
    return show.title;
  }

  function renderWork(slug) {
    const index = content.works.findIndex(work => work.slug === slug);
    if (index < 0) return renderMissing("Work unavailable");
    const work = content.works[index];
    const chinese = workLanguage === "zh-Hant";
    const info = (entry, key) => chinese ? entry[key + "Zh"] || entry[key] : entry[key];
    const exhibitions = new Map(content.shows.map(show => [show.slug, show]));
    const shows = workExhibitions(work, exhibitions);
    const primary = shows.length === 1 && work.groups.filter(group => group.show === shows[0].slug && group.title).length > 1
      ? shows[0] : null;
    const page = el("article", "detail work-detail");
    page.lang = workLanguage;
    const header = el("header", shows.length ? "work-intro" : "work-intro work-intro-no-history");
    const heading = el("div", "work-context");
    heading.append(el("h1", "page-title", work.title));
    if (work.titleZh) {
      const title = el("p", "detail-translation", work.titleZh);
      title.lang = "zh-Hant";
      heading.append(title);
    }
    const showMatchesWork = primary?.title.trim().toLowerCase() === work.title.trim().toLowerCase();
    const subtitle = info(work, "subtitle")?.trim() || (primary && (showMatchesWork ? info(primary, "venue") : info(primary, "title")));
    if (subtitle) heading.append(el("p", "work-subtitle", subtitle));
    if (work.year || work.medium) {
      const meta = el("div", "work-facts");
      if (work.year) meta.append(el("p", "work-year", work.year));
      if (work.medium) meta.append(el("p", "work-medium", info(work, "medium")));
      heading.append(meta);
    }

    if (work.description || work.descriptionZh) {
      const copy = el("div", "work-context-copy");
      const description = info(work, "description");
      if (description) copy.append(paragraphs(description, chinese && work.descriptionZh ? "zh-Hant" : "en"));
      heading.append(copy);
    }
    const extra = el("div", "detail-extra");
    if (work.credits) extra.append(el("p", "", info(work, "credits")));
    appendExternalLinks(extra, work.links, chinese);
    if (extra.childElementCount) heading.append(extra);
    header.append(heading);
    if (shows.length) header.append(showHistory(shows, chinese));
    const tools = el("div", shows.length ? "work-toolbar" : "work-toolbar no-history");
    tools.append(link(chinese ? "所有作品" : "All works", "#works", "back-link"));
    const language = el("button", "work-language");
    language.type = "button";
    language.setAttribute("aria-label", chinese ? "Switch to English" : "切換至中文");
    language.setAttribute("aria-pressed", String(chinese));
    const zh = el("span", chinese ? "selected-language" : "", "中");
    zh.lang = "zh-Hant";
    const en = el("span", chinese ? "" : "selected-language", "Eng");
    en.lang = "en";
    language.append(zh, document.createTextNode(" / "), en);
    language.addEventListener("click", () => {
      workLanguage = chinese ? "en" : "zh-Hant";
      const position = window.scrollY;
      main.replaceChildren();
      renderWork(slug);
      main.querySelector(".work-language").focus({ preventScroll: true });
      window.scrollTo({ top: position, behavior: "instant" });
    });
    tools.append(language);
    page.append(tools, header);

    const sections = new Map();
    for (const group of work.groups) {
      if (group.show && !exhibitions.has(group.show)) continue;
      const key = group.show || group;
      if (!sections.has(key)) sections.set(key, []);
      sections.get(key).push(group);
    }
    for (const [key, groups] of sections) {
      const show = exhibitions.get(key);
      const isPrimary = Boolean(show && show === primary);
      const section = el("section", isPrimary ? "work-showing primary-showing" : "work-showing");
      for (const group of groups) {
        const media = groupMedia(group, show);
        if (!group.title?.trim() && !group.medium?.trim() && !group.description?.trim() && !media.length) continue;
        const part = el("div", "work-installation");
        part.dataset.textAlign = ["center", "right"].includes(group.textAlign) ? group.textAlign : "left";
        part.dataset.spacing = ["compact", "spacious"].includes(group.spacing) ? group.spacing : "standard";
        const copy = el("div", "installation-copy");
        if (group.title?.trim()) copy.append(el("h2", "", info(group, "title")));
        if (group.medium?.trim()) copy.append(el("p", "installation-medium", info(group, "medium")));
        if (group.description?.trim()) copy.append(paragraphs(info(group, "description"), chinese && group.descriptionZh ? "zh-Hant" : "en"));
        if (copy.childElementCount) part.append(copy);
        if (media.length) {
          const context = show ? [chinese ? info(show, "title") : show.title, info(show, "venue"), show.year].filter(Boolean).join(" · ") : "";
          part.append(renderGallery(media, context, group.layout || "auto", group.imageAlign || "center", chinese));
        }
        section.append(part);
      }
      // Exhibition names belong to the history and individual captions, not gallery headings.
      // Real installation/component titles remain above their own documentation.
      if (section.childElementCount) {
        if (!section.querySelector(".installation-copy")) section.classList.add("documentation-only");
        page.append(section);
      }
    }

    const next = el("nav", "detail-nav");
    next.setAttribute("aria-label", chinese ? "更多作品" : "More works");
    const newer = content.works[index - 1];
    const older = content.works[index + 1];
    if (newer) next.append(link((chinese ? "較新作品 · " : "Newer · ") + newer.title, workLink(newer.slug)));
    if (older) next.append(link((chinese ? "較早作品 · " : "Older · ") + older.title, workLink(older.slug)));
    if (next.childElementCount) page.append(next);
    main.append(page);
    return work.title;
  }

  function showHistory(shows, chinese = false) {
    const info = (entry, key) => chinese ? entry[key + "Zh"] || entry[key] : entry[key];
    const sidebar = el("aside", "show-history");
    const screenings = shows.filter(show => /screening/i.test(show.kind || "")).length;
    const englishHeading = screenings === shows.length
      ? (shows.length === 1 ? "Screening" : "Screenings")
      : screenings ? "Exhibitions & screenings" : (shows.length === 1 ? "Exhibition" : "Exhibitions");
    const heading = chinese ? (screenings === shows.length ? "放映" : screenings ? "展覽與放映" : "展覽") : englishHeading;
    sidebar.setAttribute("aria-label", heading);
    sidebar.append(el("h2", "show-history-heading", heading));
    const list = el("ul", "show-history-list");
    for (const show of shows) {
      const row = el("li", "show-history-entry");
      const title = el("h3", "show-history-title", info(show, "title"));
      if (show.titleZh && !chinese) title.append(translated(show.titleZh));
      if (show.titleZh && chinese && show.title !== show.titleZh) {
        const original = el("span", "translated", show.title);
        original.lang = "en";
        title.append(original);
      }
      row.append(title);
      const details = el("div", "showing-details");
      if (show.venue) details.append(el("p", "show-history-venue", info(show, "venue")));
      if (show.location) details.append(el("p", "", info(show, "location")));
      const when = [info(show, "dates") || show.year, info(show, "kind")].filter(Boolean).join(" · ");
      if (when) details.append(el("p", "show-history-date", when));
      if (show.credits) details.append(el("p", "showing-credits", info(show, "credits")));
      const links = el("div", "show-history-links");
      appendExternalLinks(links, show.links || [], chinese);
      if (links.childElementCount) details.append(links);
      row.append(details);
      list.append(row);
    }
    sidebar.append(list);
    return sidebar;
  }

  function renderAbout() {
    const artist = content.artist;
    const title = artist.aboutTitle?.trim() || "About";
    const page = el("section", "about-page");
    page.append(el("h1", "page-title", title));
    if (artist.bio?.trim()) page.append(paragraphs(artist.bio.trim(), "en"));
    const links = el("div", "about-links");
    appendExternalLinks(links, artist.links || []);
    const email = artist.email?.trim();
    if (email?.includes("@")) links.append(link(email, "mailto:" + email));
    const instagram = externalUrl(artist.instagram);
    if (instagram) links.append(link("Instagram", instagram));
    appendExternalLinks(links, artist.contactLinks || []);
    if (links.childElementCount) page.append(links);
    if (artist.contactText?.trim()) page.append(paragraphs(artist.contactText.trim(), "en"));
    if (content.press.length) {
      const press = el("section", "press");
      press.append(el("h2", "", "Selected press"));
      content.press.forEach(item => {
        const href = externalUrl(item.url);
        if (!href || !item.title?.trim()) return;
        const row = el("div", "press-row");
        row.append(el("span", "", item.year), link(item.title.trim(), href));
        if (item.credit?.trim()) row.append(el("span", "press-credit", item.credit.trim()));
        press.append(row);
      });
      if (press.childElementCount > 1) page.append(press);
    }
    main.append(page);
    return title;
  }

  const writingSlug = (item, index) => item.slug || String(index + 1);
  const writingLink = (item, index) => "#writing=" + encodeURIComponent(writingSlug(item, index));

  function renderWriting(standalone = true) {
    const writing = content.writing;
    const title = writing?.title?.trim() || "Writing";
    const section = el("section", standalone ? "writing-page" : "archive writing-home");
    section.id = "writing";
    section.tabIndex = -1;
    section.setAttribute("aria-labelledby", "writing-heading");
    const sectionHeading = el("div", "section-heading");
    const label = el(standalone ? "h1" : "h2", "", title);
    label.id = "writing-heading";
    sectionHeading.append(label);
    section.append(sectionHeading);
    if (writing?.introduction?.trim()) section.append(paragraphs(writing.introduction.trim()));

    const entries = el("div", "archive-list writing-list");
    (writing?.entries || []).forEach((item, index) => {
      const itemTitle = item.title?.trim();
      if (!itemTitle) return;
      const row = link("", writingLink(item, index), "archive-row writing-row");
      const text = el("div", "writing-entry");
      text.append(el(standalone ? "h2" : "h3", "archive-title writing-title", itemTitle));
      if (item.summary?.trim()) text.append(el("p", "writing-summary", item.summary.trim()));
      row.append(el("span", "archive-year writing-date", item.date?.trim()), text);
      const meta = el("div", "writing-row-meta");
      if (item.credit?.trim()) meta.append(el("span", "archive-venue writing-credit", item.credit.trim()));
      if (item.pages?.length) meta.append(el("span", "writing-page-count", item.pages.length + (item.pages.length === 1 ? " page" : " pages")));
      row.append(meta);
      entries.append(row);
    });
    if (entries.childElementCount) section.append(entries);
    else section.append(el("p", "prose", "No writing has been added yet."));
    main.append(section);
    return title;
  }

  function documentReader(pages, title) {
    const reader = el("section", "document-reader");
    reader.setAttribute("aria-label", "Read " + title);
    const toolbar = el("div", "document-toolbar");
    const navigation = el("div", "document-controls");
    const previous = el("button", "", "Previous");
    const next = el("button", "", "Next");
    previous.type = next.type = "button";
    const pageNumber = el("input", "document-page-number");
    pageNumber.type = "number";
    pageNumber.min = "1";
    pageNumber.max = String(pages.length);
    pageNumber.step = "1";
    pageNumber.setAttribute("aria-label", "Page number");
    navigation.append(previous, pageNumber, el("span", "document-count", "/ " + pages.length), next);
    const zoomControls = el("div", "document-controls");
    const zoom = el("select");
    zoom.setAttribute("aria-label", "Page zoom");
    for (const amount of [100, 125, 150, 200, 250, 300, 400, 500]) {
      const option = el("option", "", amount === 100 ? "Fit width" : amount + "%");
      option.value = String(amount);
      zoom.append(option);
    }
    zoomControls.append(el("span", "", "Zoom"), zoom);
    toolbar.append(navigation, zoomControls);

    const stage = el("div", "document-stage");
    stage.tabIndex = 0;
    stage.setAttribute("aria-label", "Document page. Use the navigation controls to turn pages, or scroll to read at higher zoom.");
    const paper = el("canvas", "document-paper");
    paper.setAttribute("role", "img");
    const status = el("p", "document-status");
    status.setAttribute("role", "status");
    stage.append(paper, status);
    reader.append(toolbar, stage);
    let index = 0;
    let revision = 0;

    function loadPage(number) {
      index = Math.max(0, Math.min(pages.length - 1, number));
      const request = ++revision;
      previous.disabled = index === 0;
      next.disabled = index === pages.length - 1;
      pageNumber.value = String(index + 1);
      paper.hidden = true;
      paper.setAttribute("aria-label", title + ", page " + (index + 1) + " of " + pages.length);
      status.hidden = false;
      status.textContent = "Loading page " + (index + 1) + "…";
      stage.scrollTo({ top: 0, left: 0, behavior: "instant" });
      const src = mediaUrl(pages[index]);
      if (!src) {
        status.textContent = "This page is unavailable.";
        return;
      }
      const image = new Image();
      image.onload = () => {
        if (request !== revision) return;
        paper.width = image.naturalWidth;
        paper.height = image.naturalHeight;
        paper.getContext("2d").drawImage(image, 0, 0);
        paper.hidden = false;
        status.hidden = true;
      };
      image.onerror = () => {
        if (request === revision) status.textContent = "This page could not be loaded.";
      };
      image.src = src;
    }
    previous.addEventListener("click", () => loadPage(index - 1));
    next.addEventListener("click", () => loadPage(index + 1));
    pageNumber.addEventListener("change", () => loadPage(Number.isFinite(pageNumber.valueAsNumber) ? Math.round(pageNumber.valueAsNumber) - 1 : index));
    pageNumber.addEventListener("keydown", event => {
      if (event.key === "Enter") {
        pageNumber.blur();
        stage.focus();
      }
    });
    zoom.addEventListener("change", () => {
      const amount = Number(zoom.value);
      paper.style.width = amount + "%";
      paper.style.maxWidth = amount * 10.5 + "px";
    });
    stage.addEventListener("keydown", event => {
      if (pages.length > 1 && stage.scrollWidth <= stage.clientWidth && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
        event.preventDefault();
        loadPage(index + (event.key === "ArrowRight" ? 1 : -1));
      }
    });
    for (const event of ["contextmenu", "copy", "cut", "dragstart", "selectstart"]) {
      stage.addEventListener(event, e => e.preventDefault());
    }
    loadPage(0);
    return reader;
  }

  function renderWritingEntry(slug) {
    const entries = content.writing?.entries || [];
    const index = entries.findIndex((item, i) => writingSlug(item, i) === slug);
    const item = entries[index];
    if (!item?.title?.trim()) {
      const page = el("section", "missing-page");
      page.append(el("h1", "page-title", "Writing unavailable"), link("All writing", "#writing", "back-link"));
      main.append(page);
      return "Writing unavailable";
    }
    const title = item.title.trim();
    const page = el("article", "writing-page writing-detail");
    page.append(link("All writing", "#writing", "back-link"));
    const header = el("header", "writing-detail-header");
    header.append(el("h1", "page-title", title));
    const credit = item.credit?.trim();
    const year = item.date?.trim();
    const publication = externalUrl(item.publicationUrl);
    if (credit || year || publication) {
      const meta = el("p", "writing-detail-meta");
      if (publication) meta.append(link(credit || "Publication", publication));
      else if (credit) meta.append(document.createTextNode(credit));
      if (year) meta.append(document.createTextNode(credit || publication ? " (" + year + ")" : year));
      header.append(meta);
    }
    if (item.summary?.trim()) header.append(paragraphs(item.summary.trim()));
    page.append(header);
    if (item.pages?.length) page.append(documentReader(item.pages, title));
    else {
      if (item.body?.trim()) page.append(paragraphs(item.body.trim()));
      const href = url(item.url?.trim(), ["https:", "http:"], true);
      if (href) page.append(link("Read publication", href, "writing-external-link"));
      if (!item.body?.trim() && !href) page.append(el("p", "prose", "This writing is not yet available online."));
    }
    main.append(page);
    return title;
  }

  function renderMissing(title = "Exhibition unavailable") {
    const page = el("section", "missing-page");
    page.append(el("h1", "page-title", title), link("All works", "#works", "back-link"));
    main.append(page);
    return title;
  }

  function route(force = false) {
    const aliases = { "#about/writing": "writing", "#exhibitions": "works", "#contact": "about" };
    const hash = aliases[location.hash] || location.hash.slice(1);
    const isShow = hash.startsWith("show=");
    const isWork = hash.startsWith("work=");
    const isWriting = hash.startsWith("writing=");
    const page = isShow || isWork || isWriting || hash === "writing" || hash === "about" ? hash : "home";
    const isHomeSection = hash === "works";
    if (force || page !== activePage) {
      if (viewer.open) viewer.close();
      stopFeature();
      stopFeature = () => {};
      activePage = page;
      main.replaceChildren();
      let title = "";
      if (page === "home") renderHome();
      else if (isShow || isWork) {
        try {
          const slug = decodeURIComponent(page.slice(5));
          title = isWork ? renderWork(slug) : renderShow(slug);
        }
        catch (error) {
          if (!(error instanceof URIError)) throw error;
          title = renderMissing(isWork ? "Work unavailable" : undefined);
        }
      } else if (isWriting) {
        try { title = renderWritingEntry(decodeURIComponent(hash.slice(8))); }
        catch (error) {
          if (!(error instanceof URIError)) throw error;
          title = renderWritingEntry("");
        }
      } else if (page === "writing") title = renderWriting();
      else if (page === "about") title = renderAbout();
      document.title = title ? title + " · " + siteTitle : siteTitle;
      if (!force && !isHomeSection) {
        main.focus({ preventScroll: true });
        window.scrollTo({ top: 0, behavior: "instant" });
      }
    }
    for (const anchor of document.querySelectorAll(".masthead nav a")) {
      const parent = ((isShow || isWork) && anchor.hash === "#works") || (isWriting && anchor.hash === "#writing");
      if (parent || anchor.hash === "#" + hash) anchor.setAttribute("aria-current", parent ? "location" : "page");
      else anchor.removeAttribute("aria-current");
    }
    if (isHomeSection) {
      const section = main.querySelector("#" + hash);
      section?.focus({ preventScroll: true });
      section?.scrollIntoView();
    } else if (hash === "top") window.scrollTo({ top: 0 });
  }

  window.addEventListener("hashchange", () => route());
  document.querySelector(".skip-link").addEventListener("click", event => {
    event.preventDefault();
    main.focus();
  });
  document.querySelector(".site-footer a[href='#top']").addEventListener("click", event => {
    event.preventDefault();
    window.scrollTo({ top: 0 });
    document.querySelector(".wordmark").focus({ preventScroll: true });
  });

  if (!content) {
    main.append(el("p", "", "The works archive could not be loaded."));
    return;
  }
  applyAppearance();
  if (preview) window.addEventListener("message", event => {
    if (event.source !== window.parent || event.data?.type !== "susu-preview") return;
    if (location.protocol !== "file:" && event.origin !== location.origin) return;
    content = window.preparePortfolioWorks(event.data.content);
    applyAppearance();
    const hash = event.data.hash;
    if (location.hash !== hash) history.replaceState(null, "", location.pathname + location.search + hash);
    route(true);
    if (!hash) window.scrollTo({ top: 0, behavior: "instant" });
  });
  route(true);
})();
