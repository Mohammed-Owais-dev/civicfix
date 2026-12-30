const SELECTOR = "select:not([data-cf-customized])";

function selectedLabel(select) {
  const option = select.options[select.selectedIndex];
  return option?.textContent?.trim() || "Select an option";
}

function closeDropdown(wrap) {
  if (!wrap) return;
  wrap.classList.remove("is-open");
  const trigger = wrap.querySelector(".cf-select-trigger");
  const menu = wrap._cfMenu || wrap.querySelector(".cf-select-menu");
  trigger?.setAttribute("aria-expanded", "false");
  menu?.setAttribute("hidden", "");
  if (menu && menu.parentElement === document.body) {
    menu.removeAttribute("style");
    wrap.append(menu);
  }
}

function closeAll(except = null) {
  document.querySelectorAll(".cf-select-wrap.is-open").forEach((wrap) => {
    if (wrap !== except) closeDropdown(wrap);
  });
}

/* The menu is portaled to body for a real backdrop blur. Recalculate its
   viewport coordinates whenever the page or a nested scroller moves. */
function positionDropdown(wrap) {
  const trigger = wrap?.querySelector(".cf-select-trigger");
  const menu = wrap?._cfMenu || wrap?.querySelector(".cf-select-menu");
  if (!trigger || !menu || menu.parentElement !== document.body) return;

  if (!trigger.isConnected) {
    closeDropdown(wrap);
    return;
  }

  const rect = trigger.getBoundingClientRect();
  const gap = 8;
  const viewportPadding = 12;
  const width = rect.width;
  const viewportHeight = window.innerHeight;
  const left = Math.max(
    viewportPadding,
    Math.min(rect.left, window.innerWidth - width - viewportPadding)
  );

  // Keep the menu attached to its trigger while the document or any nested
  // scroll container moves. Flip it above the trigger when there is not
  // enough room below, and constrain its height to the visible viewport.
  const belowSpace = Math.max(0, viewportHeight - rect.bottom - gap - viewportPadding);
  const aboveSpace = Math.max(0, rect.top - gap - viewportPadding);
  const menuHeight = Math.min(menu.scrollHeight || 280, 280);
  const openAbove = belowSpace < Math.min(menuHeight, 180) && aboveSpace > belowSpace;
  const availableSpace = openAbove ? aboveSpace : belowSpace;
  const maxHeight = Math.max(96, Math.min(280, availableSpace));

  menu.style.position = "fixed";
  menu.style.top = openAbove
    ? `${Math.max(viewportPadding, rect.top - gap - Math.min(menuHeight, maxHeight))}px`
    : `${Math.min(viewportHeight - viewportPadding - Math.min(menuHeight, maxHeight), rect.bottom + gap)}px`;
  menu.style.left = `${left}px`;
  menu.style.right = "auto";
  menu.style.width = `${width}px`;
  menu.style.maxHeight = `${maxHeight}px`;
  menu.style.zIndex = "10001";
}

function buildMenu(select, wrap, menu, trigger) {
  menu.replaceChildren();

  Array.from(select.options).forEach((option, index) => {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "cf-select-option";
    item.setAttribute("role", "option");
    item.setAttribute("aria-selected", String(option.selected));
    item.disabled = option.disabled || option.parentElement?.disabled || false;
    item.textContent = option.textContent.trim();
    if (option.selected) item.classList.add("is-selected");
    if (option.disabled) item.classList.add("is-disabled");

    item.addEventListener("click", () => {
      if (item.disabled) return;
      select.selectedIndex = index;
      select.dispatchEvent(new Event("input", { bubbles: true }));
      select.dispatchEvent(new Event("change", { bubbles: true }));
      syncDropdown(select);
      closeDropdown(wrap);
      trigger.focus();
    });

    menu.append(item);
  });
}

function syncDropdown(select) {
  const wrap = select.closest(".cf-select-wrap");
  if (!wrap) return;
  const trigger = wrap.querySelector(".cf-select-trigger");
  if (!trigger) return;

  trigger.querySelector(".cf-select-value").textContent = selectedLabel(select);
  trigger.disabled = select.disabled;
  trigger.setAttribute("aria-label", select.getAttribute("aria-label") || select.labels?.[0]?.textContent?.trim() || "Choose an option");
  const menu = wrap._cfMenu || wrap.querySelector(".cf-select-menu");
  if (menu) {
    menu.querySelectorAll(".cf-select-option").forEach((item, index) => {
      const option = select.options[index];
      item?.setAttribute("aria-selected", String(Boolean(option?.selected)));
      item?.classList.toggle("is-selected", Boolean(option?.selected));
      item.disabled = Boolean(option?.disabled || option?.parentElement?.disabled);
    });
  }
}

function enhanceSelect(select) {
  if (!(select instanceof HTMLSelectElement) || select.matches("[data-cf-customized]")) return;
  if (select.multiple || select.size > 1) return;

  select.dataset.cfCustomized = "true";
  const wrap = document.createElement("div");
  wrap.className = "cf-select-wrap";
  if (select.classList.contains("nav-lang-select")) wrap.classList.add("cf-select-compact");
  if (select.classList.contains("glass-input")) wrap.classList.add("cf-select-full");
  if (select.disabled) wrap.classList.add("is-disabled");

  select.parentNode.insertBefore(wrap, select);
  wrap.append(select);
  select.classList.add("cf-native-select");

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "cf-select-trigger";
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");
  trigger.innerHTML = '<span class="cf-select-value"></span><svg class="cf-select-chevron" viewBox="0 0 20 20" aria-hidden="true"><path d="m5 7.5 5 5 5-5"/></svg>';

  const menu = document.createElement("div");
  menu.className = "cf-select-menu";
  menu.setAttribute("role", "listbox");
  menu.id = `cf-select-menu-${Math.random().toString(36).slice(2, 10)}`;
  menu.hidden = true;
  trigger.setAttribute("aria-controls", menu.id);

  wrap.append(trigger, menu);
  wrap._cfMenu = menu;
  buildMenu(select, wrap, menu, trigger);
  syncDropdown(select);

  trigger.addEventListener("click", () => {
    const shouldOpen = !wrap.classList.contains("is-open");
    closeAll(wrap);
    if (!shouldOpen) {
      closeDropdown(wrap);
      return;
    }
    buildMenu(select, wrap, menu, trigger);
    document.body.append(menu);
    wrap.classList.add("is-open");
    menu.hidden = false;
    positionDropdown(wrap);
    trigger.setAttribute("aria-expanded", "true");
  });

  trigger.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeDropdown(wrap);
      return;
    }
    if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!wrap.classList.contains("is-open")) trigger.click();
      menu.querySelector(".cf-select-option:not(:disabled)")?.focus();
    }
  });

  menu.addEventListener("keydown", (event) => {
    const items = Array.from(menu.querySelectorAll(".cf-select-option:not(:disabled)"));
    const current = items.indexOf(document.activeElement);
    if (event.key === "Escape") {
      event.preventDefault();
      closeDropdown(wrap);
      trigger.focus();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      items[(current + delta + items.length) % items.length]?.focus();
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      (event.key === "Home" ? items[0] : items[items.length - 1])?.focus();
    }
  });

  select.addEventListener("change", () => syncDropdown(select));
  select.addEventListener("input", () => syncDropdown(select));
}

export function initCustomDropdowns(root = document) {
  root.querySelectorAll?.(SELECTOR).forEach(enhanceSelect);

  if (root === document && !window.__civicFixDropdownObserver) {
    // The menu is portaled to body, so treat both its trigger wrapper and
    // the portaled menu as inside the same dropdown interaction.
    document.addEventListener("pointerdown", (event) => {
      const target = event.target;
      document.querySelectorAll(".cf-select-wrap.is-open").forEach((wrap) => {
        const menu = wrap._cfMenu || wrap.querySelector(".cf-select-menu");
        if (!wrap.contains(target) && !menu?.contains(target)) closeDropdown(wrap);
      });
    }, true);

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeAll();
    });

    let repositionFrame = 0;
    const repositionOpenDropdowns = () => {
      if (repositionFrame) return;
      repositionFrame = window.requestAnimationFrame(() => {
        repositionFrame = 0;
        document.querySelectorAll(".cf-select-wrap.is-open").forEach(positionDropdown);
      });
    };

    // Capture scroll events from nested panels as well as the main page.
    document.addEventListener("scroll", repositionOpenDropdowns, { capture: true, passive: true });
    window.addEventListener("scroll", repositionOpenDropdowns, { passive: true });
    window.addEventListener("resize", repositionOpenDropdowns, { passive: true });
    window.visualViewport?.addEventListener("scroll", repositionOpenDropdowns, { passive: true });
    window.visualViewport?.addEventListener("resize", repositionOpenDropdowns, { passive: true });

    const observer = new MutationObserver((records) => {
      records.forEach((record) => {
        record.addedNodes.forEach((node) => {
          if (node.nodeType !== Node.ELEMENT_NODE) return;
          if (node.matches?.("select")) enhanceSelect(node);
          node.querySelectorAll?.(SELECTOR).forEach(enhanceSelect);
        });
      });
    });

    observer.observe(document.body, { childList: true, subtree: true });
    window.__civicFixDropdownObserver = observer;
  }
}
