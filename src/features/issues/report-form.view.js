import { analyzeIssueImage } from "../../services/ai.service.js";
import { t } from "../../services/i18n.service.js";
import { CATEGORIES } from "../../config/constants.js";
import { getState } from "../../app/store.js";
import { navigate } from "../../app/router.js";
import { createIssue } from "./issues.api.js";
import { createMapInstance } from "../map/map.service.js";
import { getCurrentPosition, reverseGeocode } from "../../services/geo.service.js";
import { showToast } from "../../components/toast/toast.js";
import { icon } from "../../components/icons/icons.js";

export function renderReportFormView(container) {
  const { user } = getState();
  let selectedCategory = CATEGORIES[0].id;
  let coords = null;
  let locationMarker = null;
  let locationReady = false;
  let photoFile = null;

  container.innerHTML = `
    <section class="animate-fade-up" style="max-width:720px; margin:0 auto;">
      <div class="glass-panel" style="padding:24px;">
        <h2 style="margin-bottom:6px;">${t("nav_report")}</h2>
        <p style="color:var(--text-muted); font-size:0.92rem; margin-bottom:18px;">${t("tagline")}</p>

        <form id="report-form" style="display:flex; flex-direction:column; gap:16px;">
          <div class="report-category-field">
            <label class="report-field-label">Category</label>
            <button type="button" class="report-category-trigger" id="category-open-btn" aria-haspopup="dialog" aria-expanded="false">
              <span class="report-category-current-icon" id="selected-category-icon">${icon(CATEGORIES[0].icon, 19)}</span>
              <span class="report-category-current-copy"><strong id="selected-category-name">${t("cat_" + CATEGORIES[0].id)}</strong><small id="selected-category-hint">Selected category</small></span>
              <span class="report-category-change">Change <span aria-hidden="true">⌄</span></span>
            </button>
            <input type="hidden" id="selected-category-value" value="${CATEGORIES[0].id}">
            <div class="category-picker-backdrop" id="category-picker" hidden>
              <section class="category-picker-window" role="dialog" aria-modal="true" aria-labelledby="category-picker-title">
                <header class="category-picker-header">
                  <div><h3 id="category-picker-title">Choose a category</h3><p>Select the category that best matches the issue.</p></div>
                  <button type="button" class="category-picker-close" id="category-close-btn" aria-label="Close category selector"><span aria-hidden="true">×</span></button>
                </header>
                <input class="glass-input category-picker-search" id="category-search" type="search" placeholder="Search categories..." autocomplete="off">
                <div class="category-picker-grid" id="category-picker-grid">
                  ${CATEGORIES.map((c) => `<button type="button" class="category-picker-option ${c.id === selectedCategory ? "selected" : ""}" data-cat="${c.id}" aria-pressed="${c.id === selectedCategory}">${icon(c.icon, 20)}<span>${t("cat_" + c.id)}</span><span class="category-option-check">${icon("check", 15)}</span></button>`).join("")}
                </div>
                <p class="category-picker-empty" id="category-empty" hidden>No matching categories found.</p>
              </section>
            </div>
          </div>

          <div class="auth-field" style="margin:0;">
            <label for="rep-title">Title</label>
            <input class="glass-input" id="rep-title" type="text" required placeholder="e.g., Broken streetlight near main gate" />
          </div>

          <div class="auth-field" style="margin:0;">
            <label for="rep-desc">Description</label>
            <textarea class="glass-input" id="rep-desc" rows="3" required placeholder="Describe the issue clearly..."></textarea>
          </div>

          <div>
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
              <label style="font-size:0.86rem; font-weight:700; color:var(--text-muted);">Location</label>
              <span class="badge badge-open" id="location-required-badge">GPS location required</span>
              <button type="button" class="btn btn-glass" id="gps-btn" style="padding:6px 12px; font-size:0.82rem;">
                ${icon("locate", 15)} <span>Retry location</span>
              </button>
            </div>
            <div id="picker-map" class="map-picker-frame"></div>
            <p id="address-label" role="status" aria-live="polite" style="font-size:0.8rem; color:var(--text-muted); margin-top:6px;">Getting your current GPS location…</p>
          </div>

          <div>
            <label for="rep-photo" class="photo-drop">
              ${icon("camera", 24)}
              <span id="photo-label" style="font-size:0.88rem; font-weight:700;">Tap to attach a photo (optional)</span>
              <input id="rep-photo" type="file" accept="image/*" hidden />
            </label>
          </div>

          <button type="submit" class="btn btn-primary" id="rep-submit-btn" style="width:100%;">
            ${t("btn_submit")}
          </button>
        </form>
      </div>
    </section>
  `;

  const categoryPicker = container.querySelector("#category-picker");
  const categoryGrid = categoryPicker.querySelector("#category-picker-grid");
  const categoryCloseBtn = categoryPicker.querySelector("#category-close-btn");
  const categoryEmpty = categoryPicker.querySelector("#category-empty");
  // Cache every control before moving the dialog out of the report form.
  const categorySearch = categoryPicker.querySelector("#category-search");
  // Keep the overlay inside the app stacking context. This lets the top
  // navbar (z-index 20001) remain above the backdrop (z-index 20000).
  const appShell = document.querySelector("#app");
  (appShell || document.body).appendChild(categoryPicker);
  const previousBodyOverflow = document.body.style.overflow;
  const categoryOpenBtn = container.querySelector("#category-open-btn");
  const onCategoryEscape = (event) => {
    if (event.key === "Escape" && !categoryPicker.hidden) closeCategoryPicker();
  };
  const closeCategoryPicker = () => {
    categoryPicker.hidden = true;
    document.body.style.overflow = previousBodyOverflow;
    categoryOpenBtn.setAttribute("aria-expanded", "false");
    document.removeEventListener("keydown", onCategoryEscape);
    categoryOpenBtn.focus();
  };
  const chooseCategory = (categoryId) => {
    const category = CATEGORIES.find((item) => item.id === categoryId);
    if (!category) return;
    selectedCategory = category.id;
    container.querySelector("#selected-category-value").value = category.id;
    container.querySelector("#selected-category-name").textContent = t("cat_" + category.id);
    container.querySelector("#selected-category-icon").innerHTML = icon(category.icon, 19);
    categoryGrid.querySelectorAll("[data-cat]").forEach((btn) => {
      btn.classList.toggle("selected", btn.dataset.cat === category.id);
      btn.setAttribute("aria-pressed", String(btn.dataset.cat === category.id));
    });
    closeCategoryPicker();
  };
  categoryOpenBtn?.addEventListener("click", () => {
    categoryPicker.hidden = false;
    document.body.style.overflow = "hidden";
    categoryOpenBtn.setAttribute("aria-expanded", "true");
    document.addEventListener("keydown", onCategoryEscape);
    categorySearch.value = "";
    categoryGrid.querySelectorAll("[data-cat]").forEach((btn) => { btn.hidden = false; });
    categoryEmpty.hidden = true;
    categorySearch.focus();
  });
  categoryCloseBtn?.addEventListener("click", closeCategoryPicker);
  categoryPicker?.addEventListener("click", (event) => {
    if (event.target === categoryPicker) closeCategoryPicker();
  });
  categoryGrid?.querySelectorAll("[data-cat]").forEach((btn) => {
    btn.addEventListener("click", () => chooseCategory(btn.dataset.cat));
  });
  categorySearch?.addEventListener("input", () => {
    const query = categorySearch.value.trim().toLocaleLowerCase();
    let visible = 0;
    categoryGrid.querySelectorAll("[data-cat]").forEach((btn) => {
      const show = btn.textContent.toLocaleLowerCase().includes(query);
      btn.hidden = !show;
      if (show) visible++;
    });
    categoryEmpty.hidden = visible > 0;
  });

  const { map } = createMapInstance("picker-map", [20.5937, 78.9629], 5);
  const addressLabel = container.querySelector("#address-label");
  const submitButton = container.querySelector("#rep-submit-btn");
  const locationBadge = container.querySelector("#location-required-badge");
  map.dragging.disable();
  map.touchZoom.disable();
  map.doubleClickZoom.disable();
  map.scrollWheelZoom.disable();
  map.boxZoom.disable();
  map.keyboard.disable();
  map.tap?.disable();
  setTimeout(() => map.invalidateSize(), 120);

  const acquireCurrentLocation = async () => {
    const gpsButton = container.querySelector("#gps-btn");
    gpsButton.disabled = true;
    submitButton.disabled = true;
    locationReady = false;
    coords = null;
    addressLabel.textContent = "Getting your current GPS location…";
    locationBadge.textContent = "Waiting for GPS";
    locationBadge.className = "badge badge-in_progress";
    try {
      const pos = await getCurrentPosition();
      coords = { lat: pos.latitude, lon: pos.longitude };
      map.setView([coords.lat, coords.lon], 16, { animate: true });
      if (locationMarker) locationMarker.setLatLng([coords.lat, coords.lon]);
      else locationMarker = L.marker([coords.lat, coords.lon], { keyboard: false, draggable: false }).addTo(map);
      const address = await reverseGeocode(coords.lat, coords.lon);
      addressLabel.textContent = "Current device location: " + address;
      locationBadge.textContent = "GPS location verified";
      locationBadge.className = "badge badge-resolved";
      locationReady = true;
      submitButton.disabled = false;
    } catch (error) {
      coords = null;
      locationReady = false;
      addressLabel.textContent = error?.code === 1
        ? "Location permission was denied. Allow location access in your browser, then retry."
        : "Unable to get your current GPS location. Check device location and internet, then retry.";
      locationBadge.textContent = "Location required";
      locationBadge.className = "badge badge-open";
      showToast("Current location is required to submit a report.", "error");
    } finally {
      gpsButton.disabled = false;
    }
  };
  container.querySelector("#gps-btn")?.addEventListener("click", acquireCurrentLocation);
  acquireCurrentLocation();

  container.querySelector("#rep-photo")?.addEventListener("change", async (e) => {
    photoFile = e.target.files?.[0] || null;
    const label = container.querySelector("#photo-label");
    if (!photoFile) {
      label.textContent = "Tap to attach a photo (optional)";
      return;
    }

    label.textContent = "Analyzing photo with AI...";
    try {
      const ai = await analyzeIssueImage(photoFile);

      if (ai.title) {
        container.querySelector("#rep-title").value = ai.title;
      }
      if (ai.description) {
        container.querySelector("#rep-desc").value = ai.description;
      }
      if (ai.category) {
        chooseCategory(ai.category);
      }

      label.textContent = photoFile.name;
      showToast("AI filled in the issue details!", "success");
    } catch (err) {
      console.error("AI analyze-issue failed:", err);
      label.textContent = photoFile.name;
      showToast(err.message || "Could not auto-fill. You can type details manually.", "info");
    }
  });

  container.querySelector("#report-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!user) {
      showToast("Please sign in to submit a report", "info");
      navigate("/login");
      return;
    }

    const btn = container.querySelector("#rep-submit-btn");
    if (!locationReady || !coords) {
      showToast("Allow GPS access and wait for your current location before submitting.", "error");
      return;
    }
    btn.disabled = true;

    try {
      await createIssue({
        title: container.querySelector("#rep-title").value,
        description: container.querySelector("#rep-desc").value,
        category: selectedCategory,
        latitude: coords.lat,
        longitude: coords.lon,
        photoFile,
        reporterId: user.id,
      });
      showToast("Report submitted!", "success");
      navigate("/my-reports");
    } catch (err) {
      showToast(err.message || "Failed to submit report", "error");
    } finally {
      btn.disabled = false;
    }
  });
}