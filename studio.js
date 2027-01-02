(() => {
  "use strict";

  const initial = window.portfolioContent;
  const appearance = window.portfolioAppearance;
  const storageKey = "susu-portfolio-draft-v1";
  const el = (tag, text = "", className = "") => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const get = selector => document.querySelector(selector);
  const status = get("#status");
  const panel = get("#entry-panel");
  const listing = get("#entries");
  const preview = get("#preview");
  const frame = preview.querySelector("iframe");
  const folderButton = get("#save-folder");
  const downloadButton = get("#download");
  const add = get("#add");
  let base = JSON.stringify(initial);
  let content = structuredClone(initial);
  let mode = "works";
  const selected = { works: 0, shows: 0, slides: 0 };
  const entryKinds = { works: "work", shows: "exhibition", slides: "slide" };
  let database;
  let projectFolder;
  let busy = false;
  const previewUrls = new Map();
  const sessionFiles = new Map();
  let fileStorageUnavailable = false;
  const buttons = [];

  function report(message, error = false) {
    status.textContent = message;
    status.toggleAttribute("data-error", error);
  }

  if (!initial?.shows || !initial?.slides) {
    report("The site content could not be loaded. Keep studio.html beside content.js.", true);
    return;
  }

  try {
    const draft = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (draft?.base === base && draft.content?.shows && draft.content?.slides) {
      content = draft.content;
      if (JSON.stringify(content) !== base) report("Browser draft restored.");
    } else if (draft && JSON.stringify(draft.content) !== base) {
      report("The site files have changed since your browser draft. The editor opened the current site files.");
    }
  } catch {
    report("Browser draft storage is unavailable. Download your changes before closing this tab.", true);
  }

  content = window.preparePortfolioWorks(content);

  function persist(message = "Draft saved in this browser.") {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ base, content }));
      report(fileStorageUnavailable ? message + " Keep this tab open until you save the attached files." : message);
    } catch {
      report("Browser draft storage is unavailable. Download your changes before closing this tab.", true);
    }
  }

  function button(label, onClick, className = "") {
    const node = el("button", label, className);
    node.type = "button";
    node.addEventListener("click", onClick);
    return node;
  }

  function field(label, object, key, options = {}) {
    const wrapper = el("label", "", "field" + (options.full ? " full" : ""));
    const labelText = el("span", label);
    wrapper.append(labelText);
    const input = el(options.choices ? "select" : options.long ? "textarea" : "input");
    if (options.choices) {
      for (const [value, name] of options.choices) {
        const option = el("option", name);
        option.value = value;
        input.append(option);
      }
    } else if (!options.long) {
      input.type = options.type || "text";
      if (options.type === "number") {
        input.min = options.min ?? 2;
        input.max = options.max ?? 180;
      }
    } else input.rows = options.rows || 4;
    if (options.placeholder) input.placeholder = options.placeholder;
    if (options.type === "checkbox") {
      input.checked = Boolean(object[key]);
      wrapper.prepend(input);
    } else {
      input.value = object[key] ?? options.defaultValue ?? "";
      wrapper.append(input);
    }
    if (options.hint) wrapper.append(el("small", options.hint));
    input.addEventListener(options.choices || options.type === "checkbox" ? "change" : "input", () => {
      object[key] = options.type === "checkbox" ? input.checked : input.value;
      options.onChange?.();
      persist();
    });
    if (options.onBlur) input.addEventListener("blur", options.onBlur);
    return wrapper;
  }

  function sourceFor(item) {
    if (previewUrls.has(item)) return previewUrls.get(item);
    return item;
  }

  function openFiles() {
    if (database) return database;
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open("susu-portfolio-files", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("files");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return database;
  }

  async function fileAccess(path, file) {
    const db = await openFiles();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("files", file ? "readwrite" : "readonly");
      const store = tx.objectStore("files");
      const request = file ? store.put(file, path) : store.get(path);
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  }

  async function attach(file, type) {
    const extension = file.name.toLowerCase().match(/\.[a-z0-9]+$/)?.[0];
    const imageExtensions = [".jpg", ".jpeg", ".png", ".webp", ".avif", ".gif"];
    const videoExtensions = [".mp4", ".webm"];
    if (!imageExtensions.includes(extension) && !videoExtensions.includes(extension)) {
      throw new Error("Use JPEG, PNG, WebP, AVIF, GIF, MP4 or WebM.");
    }
    const detected = videoExtensions.includes(extension) ? "video" : "image";
    if (type && type !== detected) throw new Error("Choose an image for the video poster.");
    const name = file.name.slice(0, -extension.length).toLowerCase().normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "artwork";
    const id = crypto.randomUUID?.().slice(0, 12) || Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const src = "assets/uploads/" + name + "-" + id + extension;
    try { await fileAccess(src, file); }
    catch {
      sessionFiles.set(src, file);
      fileStorageUnavailable = true;
    }
    previewUrls.set(src, URL.createObjectURL(file));
    return { type: detected, src, alt: "", caption: "", poster: "" };
  }

  function uploadControl(label, onFiles, multiple = false, imagesOnly = false) {
    const wrapper = el("label", label, "file-input");
    const input = el("input");
    input.type = "file";
    input.accept = ".jpg,.jpeg,.png,.webp,.avif,.gif" + (imagesOnly ? "" : ",.mp4,.webm");
    input.multiple = multiple;
    input.addEventListener("change", async () => {
      const files = Array.from(input.files);
      if (!files.length || busy) return;
      await task(async () => {
        await onFiles(files);
        persist();
        renderAll();
      });
      input.value = "";
    });
    wrapper.append(input);
    return wrapper;
  }

  function move(list, from, delta) {
    const to = from + delta;
    if (to < 0 || to >= list.length) return false;
    [list[from], list[to]] = [list[to], list[from]];
    persist();
    return true;
  }

  function moveActions(items, index, onMove) {
    const earlier = button("Move up", () => onMove(-1));
    const later = button("Move down", () => onMove(1));
    earlier.disabled = index === 0;
    later.disabled = index === items.length - 1;
    return [earlier, later];
  }

  function mediaFields(item, onTypeChange) {
    const group = el("div", "", "field-grid");
    const clearThumbnail = () => { delete item.thumb; };
    group.append(
      field("Media type", item, "type", { choices: [["image", "Image"], ["video", "Video"]], onChange: () => {
        clearThumbnail();
        onTypeChange();
      } }),
      field("File path or URL", item, "src", {
        placeholder: item.type === "video" ? "assets/excerpt.mp4 or https://…" : "assets/photo.jpg or https://…",
        hint: item.type === "video" ? "Use a direct MP4 or WebM file link. Public GitHub file links also work." : "",
        onChange: clearThumbnail
      }),
      field("Image or video description", item, "alt"),
      field("Caption and photo credit", item, "caption")
    );
    if (item.type === "video") {
      group.append(field("Poster image path or URL", item, "poster"));
      group.append(uploadControl("Choose poster image", async ([file]) => {
        item.poster = (await attach(file, "image")).src;
      }, false, true));
    }
    return group;
  }

  function mediaThumbnail(item) {
    const path = item.type === "video" ? item.poster : item.src;
    if (!path) return null;
    const img = el("img", "", "media-preview");
    img.alt = "";
    img.addEventListener("error", () => img.remove(), { once: true });
    img.src = sourceFor(path);
    return img;
  }

  function renderShowEdit(entry) {
    const fields = el("div", "", "field-grid");
    const updateList = () => renderList();
    fields.append(
      field("Exhibition title", entry, "title", { onChange: updateList, onBlur: () => {
        if (entry.slug || !entry.title.trim()) return;
        entry.slug = makeSlug(entry.title, new Set(content.shows.map(show => show.slug)));
        persist();
      } }),
      field("Exhibition title in Chinese", entry, "titleZh"),
      field("Year", entry, "year", { type: "number", min: 1900, max: 2200, onChange: updateList }),
      field("Exhibition dates", entry, "dates"),
      field("Venue", entry, "venue"),
      field("City and country", entry, "location"),
      field("Venue in Chinese", entry, "venueZh"),
      field("City and country in Chinese", entry, "locationZh"),
      field("Exhibition dates in Chinese", entry, "datesZh"),
      field("Format in Chinese", entry, "kindZh"),
      field("Credits in Chinese", entry, "creditsZh", { long: true }),
      field("Format", entry, "kind", { placeholder: "Solo exhibition, screening, group exhibition…" }),
      field("Credits", entry, "credits", { long: true, rows: 2 }),
      field("Description in English", entry, "description", { long: true }),
      field("Description in Chinese", entry, "descriptionZh", { long: true })
    );
    panel.append(fields);

    panel.append(galleryEditor(entry.media), linksEditor(entry.links, "Related links"));
  }

  function galleryEditor(items) {
    const gallery = el("section", "", "studio-section");
    gallery.append(el("h3", "Gallery"));
    gallery.append(el("p", "Choose local files or paste direct image and video URLs. The first gallery item appears full-width.", "hint"));
    items.forEach((item, index) => {
      const group = el("details", "", "media-editor");
      const mediaLabel = item.caption?.split("\n")[0] || item.src?.split("/").at(-1) || "New " + item.type;
      group.append(el("summary", (index + 1) + ". " + mediaLabel));
      group.open = !item.src;
      const thumb = mediaThumbnail(item);
      if (thumb) group.append(thumb);
      const fields = el("div");
      function refreshFields() {
        const grid = mediaFields(item, refreshFields);
        grid.append(field("Show full-width", item, "wide", { type: "checkbox" }));
        fields.replaceChildren(grid);
      }
      refreshFields();
      group.append(fields);
      const actions = el("div", "", "actions");
      actions.append(...moveActions(items, index, delta => {
        if (move(items, index, delta)) renderPanel();
      }));
      actions.append(button("Remove media", () => {
        items.splice(index, 1);
        persist();
        renderPanel();
      }));
      group.append(actions);
      gallery.append(group);
    });
    const galleryActions = el("div", "", "actions");
    galleryActions.append(
      uploadControl("Choose media files", async files => {
        const additions = [];
        for (const file of files) additions.push(await attach(file));
        items.push(...additions);
      }, true),
      button("Add media by URL", () => {
        items.push({ type: "image", src: "", alt: "", caption: "" });
        persist();
        renderPanel();
        panel.querySelector(".media-editor:last-of-type input")?.focus();
      })
    );
    gallery.append(galleryActions);
    return gallery;
  }

  function linksEditor(items, title) {
    const links = el("section", "", "studio-section");
    links.append(el("h3", title));
    items.forEach((item, index) => {
      const row = el("div", "", "link-editor");
      row.append(field("Link label", item, "label"), field("Link URL", item, "url"), button("Remove link", () => {
        items.splice(index, 1);
        persist();
        renderPanel();
      }));
      links.append(row);
    });
    const linkActions = el("div", "", "actions");
    linkActions.append(button("Add link", () => {
      items.push({ label: "", url: "" });
      persist();
      renderPanel();
      Array.from(panel.querySelectorAll(".link-editor")).at(-1)?.querySelector("input")?.focus();
    }));
    links.append(linkActions);
    return links;
  }

  function renderWorkEdit(work) {
    const index = selected.works;
    const order = el("div", "", "actions work-order");
    order.append(...moveActions(content.works, index, delta => {
      if (!move(content.works, index, delta)) return;
      selected.works += delta;
      renderAll();
    }));
    const fields = el("div", "", "field-grid");
    const coverChoices = new Map();
    for (const group of work.groups) {
      const show = content.shows.find(show => show.slug === group.show);
      const media = show ? show.media.filter(item => !group.sources || group.sources.includes(item.src)) : group.media || [];
      for (const item of media) {
        if (item.type === "image" && item.src) coverChoices.set(item.src, item.caption || item.alt || item.src);
      }
    }
    fields.append(
      field("Work title", work, "title", { onChange: renderList, onBlur: () => {
        if (work.slug || !work.title.trim()) return;
        work.slug = makeSlug(work.title, new Set(content.works.map(item => item.slug)));
        persist();
      } }),
      field("Work title in Chinese", work, "titleZh"),
      field("Work subtitle", work, "subtitle", { full: true, hint: "Leave blank to use the exhibition subtitle on a multi-part work." }),
      field("Year or year range", work, "year", { onChange: renderList }),
      field("Type of work", work, "kind", { placeholder: "Moving image, sculpture, installation…", onChange: renderList }),
      field("Works thumbnail", work, "cover", { choices: [["", "First image"], ...coverChoices], full: true }),
      field("Medium and duration", work, "medium", { long: true, rows: 2, full: true }),
      field("Medium and duration in Chinese", work, "mediumZh", { long: true, rows: 2, full: true }),
      field("Description", work, "description", { long: true, rows: 5, full: true }),
      field("Description in Chinese", work, "descriptionZh", { long: true, full: true }),
      field("Work credits", work, "credits", { full: true }),
      field("Work credits in Chinese", work, "creditsZh", { full: true })
    );
    panel.append(order, fields);

    const groups = el("section", "", "studio-section");
    groups.append(el("h3", "Exhibitions and installations"));
    const alignments = [["left", "Left"], ["center", "Centred"], ["right", "Right"]];
    const shows = [["", "No exhibition · standalone documentation"], ...content.shows.filter(show => show.slug).map(show => [
      show.slug, [show.title, show.venue, show.year].filter(Boolean).join(" · ")
    ])];
    work.groups.forEach((group, index) => {
      const show = content.shows.find(show => show.slug === group.show);
      const box = el("details", "", "media-editor work-group");
      const title = [group.title, show?.title].filter(Boolean).join(" · ");
      box.open = !title;
      box.append(el("summary", title || "New documentation group"));
      const refresh = () => {
        renderPanel();
        panel.querySelectorAll(".work-group")[index].open = true;
      };
      const groupFields = el("div", "", "field-grid");
      groupFields.append(
        field("Exhibition", group, "show", { choices: shows, onChange: () => {
          delete group.sources;
          refresh();
        } }),
        field("Installation or group title", group, "title", { hint: "Leave blank for a general exhibition view." }),
        field("Image layout", group, "layout", {
          choices: [["", "Automatic · balanced pairs"], ["lead", "Large first image, then two columns"], ["stack", "One column"], ["two", "Two columns"], ["three", "Three columns"]],
          hint: "Images share a common row height without cropping. Incomplete rows are centred. Phones use one column."
        }),
        field("Spacing between groups", group, "spacing", {
          defaultValue: "standard",
          choices: [["compact", "Compact"], ["standard", "Standard"], ["spacious", "Extra space"]]
        }),
        field("Text alignment", group, "textAlign", { defaultValue: "left", choices: alignments }),
        field("Image alignment", group, "imageAlign", { defaultValue: "center", choices: alignments }),
        field("Installation medium or dimensions", group, "medium", { full: true }),
        field("Installation description", group, "description", { long: true, rows: 3, full: true }),
        field("Installation title in Chinese", group, "titleZh"),
        field("Installation medium in Chinese", group, "mediumZh", { full: true }),
        field("Installation description in Chinese", group, "descriptionZh", { long: true, rows: 3, full: true })
      );
      box.append(groupFields);
      if (show) {
        const scope = { value: group.sources ? "selected" : "all" };
        box.append(field("Exhibition media", scope, "value", {
          choices: [["all", "Show the exhibition gallery"], ["selected", "Choose individual items"]],
          onChange: () => {
            if (scope.value === "all") delete group.sources;
            else group.sources = [];
            refresh();
          }
        }));
        if (group.sources) {
          const choices = el("div", "", "show-media-choices");
          const available = new Map(show.media.filter(item => item.src).map(item => [item.src, item]));
          const ordered = [...new Set([...group.sources, ...available.keys()])];
          for (const src of ordered) {
            const item = available.get(src);
            if (!item) continue;
            const position = group.sources.indexOf(src);
            const toggle = { checked: position !== -1 };
            const row = el("div", "", "gallery-media-choice");
            const name = item.caption || item.alt || src;
            row.append(field(name, toggle, "checked", {
              type: "checkbox", onChange: () => {
                if (toggle.checked) group.sources.push(src);
                else group.sources = group.sources.filter(value => value !== src);
                refresh();
              }
            }));
            if (toggle.checked) {
              const order = el("div", "", "actions");
              order.append(...moveActions(group.sources, position, delta => {
                if (move(group.sources, position, delta)) refresh();
              }));
              row.append(order);
            }
            choices.append(row);
          }
          box.append(choices);
        }
      } else if (!group.show) box.append(galleryEditor(group.media ??= []));
      const actions = el("div", "", "actions");
      actions.append(...moveActions(work.groups, index, delta => {
        if (move(work.groups, index, delta)) renderPanel();
      }), button("Remove group", () => {
        work.groups.splice(index, 1);
        persist();
        renderPanel();
      }));
      box.append(actions);
      groups.append(box);
    });
    const actions = el("div", "", "actions");
    actions.append(button("Add group", () => {
      work.groups.push({ show: "", title: "", medium: "", description: "" });
      persist();
      renderPanel();
      Array.from(panel.querySelectorAll(".work-group")).at(-1)?.querySelector("select")?.focus();
    }));
    groups.append(actions);
    panel.append(groups, linksEditor(work.links, "Work links"));
  }

  function renderAboutEdit() {
    const heading = el("div", "", "panel-heading");
    heading.append(el("h2", "About page"), button("Preview About", showPreview));
    const fields = el("div", "", "field-grid");
    fields.append(
      field("Page heading", content.artist, "aboutTitle", { defaultValue: "About", full: true }),
      field("Biography", content.artist, "bio", { long: true, rows: 8, full: true, hint: "Leave a blank line between paragraphs." })
    );

    const press = el("section", "", "studio-section");
    press.append(el("h3", "Selected press"));
    content.press.forEach((item, index) => {
      const entry = el("div", "", "press-editor");
      const fields = el("div", "", "field-grid");
      fields.append(
        field("Article title", item, "title", { full: true }),
        field("Year", item, "year"),
        field("Author and publication", item, "credit"),
        field("Article URL", item, "url", { full: true })
      );
      const actions = el("div", "", "actions");
      actions.append(button("Remove article", () => {
        content.press.splice(index, 1);
        persist();
        renderPanel();
      }));
      entry.append(fields, actions);
      press.append(entry);
    });
    const actions = el("div", "", "actions");
    actions.append(button("Add article", () => {
      content.press.push({ title: "", year: "", credit: "", url: "" });
      persist();
      renderPanel();
      Array.from(panel.querySelectorAll(".press-editor")).at(-1)?.querySelector("input")?.focus();
    }));
    press.append(actions);
    const contact = el("section", "", "studio-section");
    contact.append(el("h3", "Contact information"));
    const contactFields = el("div", "", "field-grid");
    contactFields.append(
      field("Email address", content.artist, "email", { type: "email" }),
      field("Instagram URL", content.artist, "instagram", { type: "url" }),
      field("Contact message", content.artist, "contactText", { long: true, full: true })
    );
    contact.append(contactFields, linksEditor(content.artist.contactLinks ??= [], "Other contact links"));
    panel.append(heading, fields, linksEditor(content.artist.links, "CV and other links"), contact, press);
  }

  function renderWritingEdit() {
    const writing = content.writing ??= { title: "Writing", introduction: "", entries: [] };
    const heading = el("div", "", "panel-heading");
    heading.append(el("h2", "Writing section"), button("Preview Writing", showPreview));
    const fields = el("div", "", "field-grid");
    fields.append(
      field("Section heading", writing, "title", { defaultValue: "Writing", full: true }),
      field("Introduction", writing, "introduction", { long: true, rows: 3, full: true })
    );

    const entries = el("section", "", "studio-section");
    entries.append(el("h3", "Writing entries"));
    writing.entries.forEach((item, index) => {
      const entry = el("div", "", "press-editor");
      const itemFields = el("div", "", "field-grid");
      itemFields.append(
        field("Title", item, "title", { full: true }),
        field("Date or year", item, "date"),
        field("Publication or credit", item, "credit"),
        field("Publication website", item, "publicationUrl", { full: true, hint: "Optional link to the publication or archive, not to the original PDF." }),
        field("Summary", item, "summary", { long: true, rows: 2, full: true })
      );
      if (!item.pages?.length) {
        itemFields.append(
          field("External publication link", item, "url", { full: true, hint: "For public links only. Do not link the original PDF for a protected reader." }),
          field("Full text (selectable)", item, "body", { long: true, rows: 5, full: true, hint: "Only use for writing that may be copied." })
        );
      }
      const readerEditor = el("div", "", "studio-section");
      readerEditor.append(el("h4", "Document reader"),
        el("p", "Attach numbered page images (exported from your PDF) in reading order. Only rendered pages are published; original PDF files and selectable text are not included.", "muted"));
      if (item.pages?.length) {
        readerEditor.append(el("p", item.pages.length + (item.pages.length === 1 ? " page attached" : " pages attached")));
        const pageActions = el("div", "", "actions");
        pageActions.append(button("Remove reader pages", () => {
          if (!confirm("Remove all reader pages for this writing?")) return;
          item.pages = [];
          persist();
          renderPanel();
        }));
        readerEditor.append(pageActions);
      }
      readerEditor.append(uploadControl(item.pages?.length ? "Replace reader pages" : "Choose page images", async files => {
        files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
        const pages = [];
        for (const file of files) pages.push((await attach(file, "image")).src);
        item.pages = pages;
      }, true, true));
      const actions = el("div", "", "actions");
      actions.append(...moveActions(writing.entries, index, delta => {
        if (move(writing.entries, index, delta)) renderPanel();
      }), button("Remove entry", () => {
        writing.entries.splice(index, 1);
        persist();
        renderPanel();
      }));
      entry.append(itemFields, readerEditor, actions);
      entries.append(entry);
    });
    const actions = el("div", "", "actions");
    actions.append(button("Add writing", () => {
      writing.entries.push({ slug: "", title: "", date: "", credit: "", publicationUrl: "", url: "", summary: "", body: "", pages: [] });
      persist();
      renderPanel();
      Array.from(panel.querySelectorAll(".press-editor")).at(-1)?.querySelector("input")?.focus();
    }));
    entries.append(actions);
    panel.append(heading, fields, entries);
  }

  function renderSlideEdit(entry) {
    const actions = el("div", "", "actions");
    const index = selected.slides;
    actions.append(...moveActions(content.slides, index, delta => {
      if (!move(content.slides, index, delta)) return;
      selected.slides += delta;
      renderAll();
    }));
    const choices = [["", "Choose an item from a gallery"]];
    const mediaItems = new Map();
    for (const show of content.shows) {
      show.media.forEach((item, index) => {
        if (!item.src) return;
        const key = show.slug + "/" + index;
        choices.push([key, show.title + " · " + (item.caption || item.src.split("/").at(-1)).split("\n")[0]]);
        mediaItems.set(key, { show, item });
      });
    }
    const galleryPick = field("Reuse exhibition media", { value: "" }, "value", { choices });
    galleryPick.querySelector("select").addEventListener("change", event => {
      const picked = mediaItems.get(event.target.value);
      if (!picked) return;
      const { show, item } = picked;
      Object.assign(entry, { show: show.slug, type: item.type, src: item.src, alt: item.alt || "", poster: item.poster || "" });
      if (!entry.title) entry.title = show.title;
      persist();
      renderAll();
    });
    const fields = el("div", "", "field-grid");
    fields.append(
      field("Slide title", entry, "title", { onChange: renderList }),
      field("Slide title in Chinese", entry, "titleZh"),
      field("Link to a work", entry, "work", {
        defaultValue: "auto",
        choices: [["auto", "Automatic from the exhibition"], ["", "No link"], ...content.works.filter(work => work.slug).map(work => [work.slug, work.title])],
        onChange: () => { if (entry.work === "auto") delete entry.work; }
      }),
      field("Exhibition credit", entry, "show", {
        choices: [["", "No exhibition credit"], ...content.shows.map(show => [show.slug, show.title || "Untitled exhibition"])]
      }),
      entry.type === "video"
        ? field("Maximum video length (seconds)", entry, "videoSeconds", { type: "number", hint: "Leave blank to play the full video before advancing." })
        : field("Time on screen (seconds)", entry, "seconds", { type: "number" }),
      entry.type === "video"
        ? field("Video framing", entry, "videoFit", {
          defaultValue: "cover",
          choices: [["cover", "Fill the frame"], ["contain", "Show the whole video"]],
          hint: "Fill crops the edges when needed. Show the whole video can add borders."
        })
        : field("Fit", entry, "fit", { choices: [["cover", "Fill the frame"], ["contain", "Show the whole image"]] }),
      field("Crop position", entry, "position", { choices: [["center", "Centre"], ["top", "Top"], ["bottom", "Bottom"], ["left", "Left"], ["right", "Right"], ["50% 55%", "Just below centre"]] })
    );
    panel.append(actions);
    const source = el("section", "", "studio-section");
    source.append(el("h3", "Media"));
    const thumb = mediaThumbnail(entry);
    if (thumb) source.append(thumb);
    const sourceActions = el("div", "", "actions");
    sourceActions.append(uploadControl("Choose media file", async ([file]) => {
      const item = await attach(file);
      Object.assign(entry, { type: item.type, src: item.src, poster: "" });
    }));
    source.append(galleryPick, sourceActions, mediaFields(entry, renderPanel));
    const display = el("section", "", "studio-section");
    display.append(el("h3", "Display"), fields);
    panel.append(source, display);
  }

  function renderAppearance() {
    content.appearance = appearance.normalize(content.appearance);
    const theme = content.appearance;
    const heading = el("div", "", "panel-heading");
    const actions = el("div", "", "actions");
    actions.append(button("Preview website", showPreview), button("Restore defaults", () => {
      content.appearance = { ...appearance.defaults };
      persist();
      renderPanel();
      panel.querySelector("input")?.focus();
    }));
    heading.append(el("h2", "Site appearance"), actions);

    const sample = el("section", "", "appearance-sample");
    sample.setAttribute("aria-label", "Type, colour and homepage video preview");
    const sampleHeading = el("p", "Works ", "sample-display");
    const translated = el("span", "作品");
    translated.lang = "zh-Hant";
    sampleHeading.append(translated);
    const sampleBody = el("p", "", "sample-body");
    const chineseSample = el("p", "臺灣展覽、影像與裝置", "sample-chinese");
    chineseSample.lang = "zh-Hant";
    sample.append(sampleHeading, sampleBody, chineseSample);
    const sampleStage = el("div", "", "stage feather-sample");
    sample.append(sampleStage);
    let sampleKey = "";
    const updateSample = () => {
      const normalized = appearance.apply(sample, theme, "studio-sample-fonts");
      translated.hidden = !normalized.showExhibitionsZh;
      sampleBody.textContent = appearance.updateWordmarks(normalized);
      const previewSlide = appearance.featureSlides(content.slides, normalized).find(item => item.src);
      sampleStage.hidden = !previewSlide;
      if (!previewSlide) return;
      const singleVideo = normalized.homepageMode === "video" && previewSlide.type === "video";
      const src = previewSlide.type === "video" && previewSlide.poster ? previewSlide.poster : previewSlide.src;
      const key = [singleVideo, src, previewSlide.videoFit, previewSlide.fit, previewSlide.position].join("|");
      if (key === sampleKey) return;
      sampleKey = key;
      const picture = el(previewSlide.type === "video" && !previewSlide.poster ? "video" : "img");
      picture.src = sourceFor(src);
      if (picture.tagName === "VIDEO") {
        picture.muted = true;
        picture.playsInline = true;
        picture.preload = "metadata";
      } else picture.alt = "Homepage feature framing preview";
      appearance.mountFeatureMedia(sampleStage, picture, previewSlide, singleVideo);
    };
    const color = field("Website background", theme, "background", { type: "color", onChange: () => {
      hex.querySelector("input").value = theme.background;
      updateSample();
    } });
    const hex = field("Background hex code", { value: theme.background }, "value", {
      placeholder: "#f6f5f0",
      onChange: () => {
        const value = hex.querySelector("input").value.trim();
        if (!/^#[\da-f]{6}$/i.test(value)) return;
        theme.background = value.toLowerCase();
        color.querySelector("input").value = theme.background;
        updateSample();
      },
      onBlur: () => { hex.querySelector("input").value = theme.background; }
    });
    const feather = el("label", "", "field full feather-setting");
    const featherLabel = el("span", "", "feather-label");
    const featherValue = el("output");
    const featherRange = el("input");
    featherRange.type = "range";
    featherRange.min = "0";
    featherRange.max = "180";
    featherRange.step = "1";
    featherRange.value = theme.slideshowFeather;
    featherRange.setAttribute("aria-label", "Homepage edge feather");
    const updateFeatherValue = () => {
      const value = Number(featherRange.value);
      featherValue.textContent = value ? value + " px" : "Off (0 px)";
      featherRange.setAttribute("aria-valuetext", value ? value + " pixels" : "Off");
    };
    updateFeatherValue();
    featherLabel.append(el("span", "Homepage edge feather"), featherValue);
    feather.append(featherLabel, featherRange, el("small", "0 = sharp edges. Increase the width for a soft fade with gently rounded corners."));
    featherRange.addEventListener("input", () => {
      theme.slideshowFeather = featherRange.value;
      updateFeatherValue();
      updateSample();
      persist();
    });
    const zoom = el("label", "", "field full feather-setting");
    const zoomLabel = el("span", "", "feather-label");
    const zoomValue = el("output");
    const zoomRange = el("input");
    zoomRange.type = "range";
    zoomRange.min = "45";
    zoomRange.max = "100";
    zoomRange.step = "1";
    zoomRange.value = theme.homepageVideoZoom;
    zoomRange.setAttribute("aria-label", "Homepage video zoom");
    const updateZoomValue = () => {
      zoomValue.textContent = zoomRange.value + "%";
      zoomRange.setAttribute("aria-valuetext", zoomRange.value + " percent");
    };
    updateZoomValue();
    zoomLabel.append(el("span", "Homepage video zoom"), zoomValue);
    zoom.append(zoomLabel, zoomRange, el("small", "100% = original fill. Move left to show more of the footage; the video and feathered edges stay centred. Applies to single-video mode."));
    zoomRange.addEventListener("input", () => {
      theme.homepageVideoZoom = zoomRange.value;
      updateZoomValue();
      updateSample();
      persist();
    });
    const options = catalog => Object.entries(catalog).map(([id, data]) => [id, data.name]);
    const sizes = [["0.85", "Compact"], ["1", "Standard"], ["1.12", "Large"], ["1.25", "Extra large"]];
    const settings = el("div", "", "field-grid");
    settings.append(
      field("Site name", theme, "siteName", { onChange: updateSample }),
      field("Chinese site name", theme, "siteNameZh", { hint: "Leave blank to show one name.", onChange: updateSample }),
      field("Show 作品 beside Works", theme, "showExhibitionsZh", { type: "checkbox", full: true, onChange: updateSample }),
      color, hex,
      field("Homepage feature", theme, "homepageMode", {
        full: true,
        choices: [["video", "Single looping video"], ["slideshow", "Slideshow"]],
        hint: "Single video uses the first video under Homepage slides. The other slides remain saved.",
        onChange: updateSample
      }),
      feather, zoom,
      field("Body font", theme, "bodyFont", { choices: options(appearance.fonts), onChange: updateSample }),
      field("Display font", theme, "displayFont", { choices: options(appearance.fonts), onChange: updateSample }),
      field("Chinese font", theme, "chineseFont", { choices: options(appearance.chinese), onChange: updateSample }),
      field("Body text size", theme, "bodyScale", { choices: sizes, onChange: updateSample }),
      field("Display text size", theme, "displayScale", { choices: sizes, onChange: updateSample })
    );
    panel.append(heading, settings, sample);
    updateSample();
  }

  function renderList() {
    listing.replaceChildren();
    const active = selected[mode];
    content[mode].forEach((item, index) => {
      const name = item.title || "Untitled " + entryKinds[mode];
      const select = button(name, () => {
        selected[mode] = index;
        renderAll();
        listing.querySelectorAll("button")[index]?.focus();
      });
      if (index === active) select.setAttribute("aria-current", "true");
      const metadata = mode === "slides" ? "Slide " + (index + 1) + " · " + item.type
        : [item.year, item.venue || item.kind].filter(Boolean).join(" · ");
      if (metadata) select.append(el("small", metadata));
      const row = el("li");
      row.append(select);
      listing.append(row);
    });
  }

  function renderPanel() {
    panel.replaceChildren();
    if (mode === "appearance") {
      renderAppearance();
      return;
    }
    if (mode === "about") {
      renderAboutEdit();
      return;
    }
    if (mode === "writing") {
      renderWritingEdit();
      return;
    }
    const entry = content[mode][selected[mode]];
    if (!entry) {
      panel.append(el("p", "Add " + (mode === "shows" ? "an " : "a ") + entryKinds[mode] + " to start."));
      return;
    }
    const isShow = mode === "shows";
    const isWork = mode === "works";
    const heading = el("div", "", "panel-heading");
    const actions = el("div", "", "actions");
    actions.append(button(isWork ? "Preview work" : isShow ? "Preview show" : "Preview homepage", showPreview));
    actions.append(button("Remove " + entryKinds[mode], confirmRemove));
    heading.append(el("h2", isWork ? "Work details" : isShow ? "Exhibition details" : "Slide details"), actions);
    panel.append(heading);
    if (isWork) renderWorkEdit(entry);
    else if (isShow) renderShowEdit(entry);
    else renderSlideEdit(entry);
  }

  function renderAll() {
    appearance.updateWordmarks(appearance.normalize(content.appearance));
    for (const tab of document.querySelectorAll("[data-tab]")) {
      tab.setAttribute("aria-pressed", String(tab.dataset.tab === mode));
    }
    const hasEntries = Object.hasOwn(selected, mode);
    listing.closest("aside").hidden = !hasEntries;
    panel.parentElement.classList.toggle("single-panel", !hasEntries);
    const sectionLabels = { appearance: "Site appearance", about: "Edit About page", writing: "Edit Writing section" };
    panel.setAttribute("aria-label", sectionLabels[mode] || "Edit entry");
    if (hasEntries) {
      add.textContent = "Add " + entryKinds[mode];
      renderList();
    }
    renderPanel();
  }

  function makeSlug(title, used) {
    const baseSlug = title.toLowerCase().normalize("NFKD").replace(/\p{Mark}/gu, "")
      .replace(/[^\p{Letter}\p{Number}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 90) || "exhibition";
    let slug = baseSlug;
    let index = 2;
    while (used.has(slug)) slug = baseSlug + "-" + index++;
    return slug;
  }

  function readyContent(strict = true) {
    const copy = structuredClone(content);
    const used = new Set(copy.shows.map(show => show.slug).filter(Boolean));
    for (const show of copy.shows) {
      show.title = show.title.trim();
      show.year = String(show.year).trim();
      if (!show.slug) {
        show.slug = makeSlug(show.title, used);
        used.add(show.slug);
      }
      if (strict && !show.title) throw new Error("Give each exhibition a title before saving.");
      if (!show.title) show.title = "Untitled exhibition";
      if (strict && !/^(19|20|21)\d{2}$|^2200$/.test(show.year)) {
        throw new Error("Enter a four-digit year for " + show.title + ".");
      }
      show.media = show.media.filter(item => item.src.trim());
      show.links = show.links.filter(item => item.label.trim() && item.url.trim());
    }
    copy.slides = copy.slides.filter(item => item.src.trim());
    const workSlugs = new Set(copy.works.map(work => work.slug).filter(Boolean));
    for (const work of copy.works) {
      work.title = work.title.trim();
      work.year = String(work.year || "").trim();
      if (strict && !work.title) throw new Error("Give each work a title before saving.");
      if (!work.title) work.title = "Untitled work";
      if (!work.slug) {
        work.slug = makeSlug(work.title, workSlugs);
        workSlugs.add(work.slug);
      }
      work.links = work.links.filter(item => item.label.trim() && item.url.trim());
      for (const group of work.groups) {
        if (group.media) group.media = group.media.filter(item => item.src.trim());
      }
      work.groups = work.groups.filter(group => group.show || group.title.trim() || group.medium.trim() || group.description.trim() || group.media?.length);
    }
    if (copy.writing) {
      copy.writing.entries = copy.writing.entries.filter(item => item.pages?.length || ["title", "date", "credit", "publicationUrl", "url", "summary", "body"].some(key => item[key]?.trim()));
      const writingSlugs = new Set(copy.writing.entries.map(item => item.slug).filter(Boolean));
      for (const item of copy.writing.entries) {
        item.title = item.title?.trim() || "";
        if (strict && !item.title) throw new Error("Give each writing entry a title before saving.");
        if (!item.title) item.title = "Untitled writing";
        if (!item.slug) {
          item.slug = makeSlug(item.title, writingSlugs);
          writingSlugs.add(item.slug);
        }
        if (item.pages?.length) {
          delete item.body;
          delete item.url;
        }
      }
    }
    return copy;
  }

  const mediaItems = data => [
    ...data.slides,
    ...data.shows.flatMap(show => show.media),
    ...(data.works || []).flatMap(work => work.groups.flatMap(group => group.media || []))
  ];
  function attachmentPaths(data) {
    const writingPages = (data.writing?.entries || []).flatMap(item => item.pages || []);
    return [...new Set([...mediaItems(data).flatMap(item => [item.src, item.poster]), ...writingPages]
      .filter(src => /^assets\/uploads\/[a-z0-9-]+\.[a-z0-9]+$/.test(src || "")))];
  }

  async function showPreview() {
    await task(async () => {
      const draft = readyContent(false);
      let hash = "";
      if (mode === "works") hash = "#work=" + encodeURIComponent(draft.works[selected.works].slug);
      if (mode === "shows") hash = "#show=" + encodeURIComponent(draft.shows[selected.shows].slug);
      if (mode === "about") hash = "#about";
      if (mode === "writing") hash = "#writing";
      for (const item of mediaItems(draft)) {
        if (sourceFor(item.src) !== item.src) item.originalSrc = item.src;
        for (const key of ["src", "poster"]) item[key] = sourceFor(item[key]);
      }
      for (const item of draft.writing?.entries || []) {
        if (item.pages?.length) item.pages = item.pages.map(sourceFor);
      }
      const message = { type: "susu-preview", content: draft, hash };
      frame.onload = () => frame.contentWindow.postMessage(message, location.protocol === "file:" ? "*" : location.origin);
      frame.src = "index.html?studio-preview=1" + hash;
      preview.showModal();
    });
  }

  const serialize = data => "window.portfolioContent = " + JSON.stringify(data, null, 2) + ";\n";
  async function writeFile(directory, name, value) {
    const handle = await directory.getFileHandle(name, { create: true });
    const writer = await handle.createWritable();
    try {
      await writer.write(value);
      await writer.close();
    } catch (error) {
      await writer.abort().catch(() => {});
      throw error;
    }
  }

  async function projectFile() {
    if (!projectFolder) projectFolder = await window.showDirectoryPicker({ mode: "readwrite" });
    try {
      await projectFolder.getFileHandle("studio.html");
      const file = await (await projectFolder.getFileHandle("content.js")).getFile();
      const match = (await file.text()).trim().match(/^window\.portfolioContent\s*=\s*([\s\S]+);$/);
      if (!match || JSON.stringify(JSON.parse(match[1])) !== base) throw new Error();
    } catch {
      projectFolder = undefined;
      throw new Error("Choose the folder containing this version of studio.html and content.js. The selected folder has different content.");
    }
    return projectFolder;
  }

  async function attachedFiles(data, existingFiles) {
    const result = [];
    for (const path of attachmentPaths(data)) {
      if (existingFiles.has(path)) continue;
      const file = sessionFiles.get(path) || await fileAccess(path).catch(() => null);
      if (!file) throw new Error("Reattach " + path.split("/").at(-1) + " to include it in this update.");
      result.push({ path, file });
    }
    return result;
  }

  async function saveFolder() {
    const data = readyContent();
    const directory = await projectFile();
    const files = await attachedFiles(data, new Set(attachmentPaths(JSON.parse(base))));
    if (files.length) {
      const assets = await directory.getDirectoryHandle("assets", { create: true });
      const uploads = await assets.getDirectoryHandle("uploads", { create: true });
      for (const { path, file } of files) await writeFile(uploads, path.split("/").at(-1), file);
    }
    await writeFile(directory, "content.js", serialize(data));
    base = JSON.stringify(data);
    content = data;
    fileStorageUnavailable = false;
    persist("Saved to your site folder. Refresh the public site preview to see the changes.");
    renderAll();
  }

  function checksum(bytes) {
    let crc = 0xffffffff;
    for (const value of bytes) {
      crc ^= value;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  async function zipUpdate(entries) {
    const chunks = [];
    const central = [];
    const encode = new TextEncoder();
    let offset = 0;
    let centralSize = 0;
    function header(size, values) {
      const view = new DataView(new ArrayBuffer(size));
      for (const [index, width, value] of values) view["setUint" + width](index, value, true);
      return view.buffer;
    }
    for (const [name, file] of entries) {
      if (file.size >= 0xffffffff - offset - 1024) throw new Error("The update is too large for a ZIP export. Save to the site folder instead.");
      const label = encode.encode(name);
      const size = file.size;
      const crc = checksum(new Uint8Array(await file.arrayBuffer()));
      const common = [
        [0, 32, 0x04034b50], [4, 16, 20], [6, 16, 0x800], [12, 16, 33],
        [14, 32, crc], [18, 32, size], [22, 32, size], [26, 16, label.length]
      ];
      chunks.push(header(30, common), label, file);
      central.push(header(46, [
        [0, 32, 0x02014b50], [4, 16, 20], [6, 16, 20], [8, 16, 0x800], [14, 16, 33],
        [16, 32, crc], [20, 32, size], [24, 32, size], [28, 16, label.length], [42, 32, offset]
      ]), label);
      offset += 30 + label.length + size;
      centralSize += 46 + label.length;
    }
    return new Blob([...chunks, ...central, header(22, [
      [0, 32, 0x06054b50], [8, 16, entries.length], [10, 16, entries.length],
      [12, 32, centralSize], [16, 32, offset]
    ])], { type: "application/zip" });
  }

  async function downloadUpdate() {
    const data = readyContent();
    const files = await attachedFiles(data, new Set(attachmentPaths(JSON.parse(base))));
    const archive = await zipUpdate([["content.js", new Blob([serialize(data)])], ...files.map(({ path, file }) => [path, file])]);
    const url = URL.createObjectURL(archive);
    const anchor = el("a");
    anchor.href = url;
    anchor.download = "susu-site-update.zip";
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    content = data;
    persist("Update downloaded. Unzip it and merge its contents into your site folder or GitHub checkout.");
    renderAll();
  }

  function confirmRemove() {
    const dialog = get("#remove-dialog");
    const collection = mode;
    const index = selected[collection];
    const entry = content[collection][index];
    const removalNotes = {
      works: "This removes the work from the Works list. Its exhibition records remain available in the editor.",
      shows: "This removes its documentation from works and its credit from homepage slides that use it.",
      slides: "This only removes the slide from your homepage draft."
    };
    get("#remove-title").textContent = "Remove this " + entryKinds[collection] + "?";
    get("#remove-text").textContent = removalNotes[collection];
    dialog.returnValue = "cancel";
    dialog.addEventListener("close", () => {
      if (dialog.returnValue !== "remove") return;
      if (collection === "shows" && entry.slug) {
        for (const slide of content.slides) if (slide.show === entry.slug) slide.show = "";
        for (const work of content.works) work.groups = work.groups.filter(group => group.show !== entry.slug);
      }
      if (collection === "works" && entry.slug) {
        for (const slide of content.slides) if (slide.work === entry.slug) slide.work = "";
      }
      content[collection].splice(index, 1);
      selected[collection] = Math.max(0, Math.min(index, content[collection].length - 1));
      persist();
      renderAll();
    }, { once: true });
    dialog.showModal();
  }

  async function task(work) {
    if (busy) return;
    busy = true;
    buttons.forEach(node => { node.disabled = true; });
    try { await work(); }
    catch (error) {
      if (error.name !== "AbortError") report(error.message || "The operation did not finish. Try again.", true);
    } finally {
      busy = false;
      buttons.forEach(node => { node.disabled = false; });
    }
  }

  add.addEventListener("click", () => {
    const year = String(new Date().getFullYear());
    if (mode === "works") {
      content.works.unshift({ slug: "", title: "", titleZh: "", year, kind: "", medium: "", description: "", descriptionZh: "", credits: "", links: [], groups: [], cover: "" });
      selected.works = 0;
    } else {
      const entry = mode === "shows"
        ? { slug: "", title: "", titleZh: "", year, venue: "", location: "", kind: "", dates: "", description: "", descriptionZh: "", credits: "", media: [], links: [] }
        : { type: "image", src: "", alt: "", caption: "", show: "", title: "", titleZh: "", fit: "cover", position: "center", seconds: 7 };
      selected[mode] = content[mode].push(entry) - 1;
    }
    persist();
    renderAll();
    panel.querySelector(mode === "slides" ? ".studio-section:last-child input" : "input")?.focus();
  });
  for (const tab of document.querySelectorAll("[data-tab]")) {
    tab.addEventListener("click", () => {
      mode = tab.dataset.tab;
      renderAll();
    });
  }
  buttons.push(add, folderButton, downloadButton);
  folderButton.hidden = typeof window.showDirectoryPicker !== "function";
  folderButton.addEventListener("click", () => task(saveFolder));
  downloadButton.addEventListener("click", () => task(downloadUpdate));
  get("#close-preview").addEventListener("click", () => preview.close());
  preview.addEventListener("close", () => { frame.onload = null; frame.src = "about:blank"; });

  async function restoreAttachments() {
    await Promise.all(attachmentPaths(content).map(async path => {
      try {
        const file = await fileAccess(path);
        if (file && !previewUrls.has(path)) previewUrls.set(path, URL.createObjectURL(file));
      } catch {}
    }));
    if (!busy && Object.hasOwn(selected, mode)) renderPanel();
  }
  renderAll();
  restoreAttachments();
})();
