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

  const rect = trigger.getBoundingClientRect();
  const gap = 8;
  const viewportPadding = 12;
  const width = rect.width;
  const left = Math.max(
    viewportPadding,
    Math.min(rect.left, window.innerWidth - width - viewportPadding)
  );

  menu.style.position = "fixed";
  menu.style.top = `${rect.bottom + gap}px`;
  menu.style.left = `${left}px`;
  menu.style.right = "auto";
  menu.style.width = `${width}px`;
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
    document.addEventListener("click", (event) => {
      if (!event.target.closest(".cf-select-wrap")) closeAll();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeAll();
    });

    const repositionOpenDropdowns = () => {
      document.querySelectorAll(".cf-select-wrap.is-open").forEach(positionDropdown);
    };
    document.addEventListener("scroll", repositionOpenDropdowns, true);
    window.addEventListener("resize", repositionOpenDropdowns);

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
