import { analyzeIssueImage } from "../../services/ai.service.js";
import { t } from "../../services/i18n.service.js";
import { CATEGORIES } from "../../config/constants.js";
import { ENV } from "../../config/env.js";
import { getState } from "../../app/store.js";
import { navigate } from "../../app/router.js";
import { createIssue } from "./issues.api.js";
import { createMapInstance, enableLocationPicker } from "../map/map.service.js";
import { getCurrentPosition, reverseGeocode } from "../../services/geo.service.js";
import { showToast } from "../../components/toast/toast.js";
import { icon } from "../../components/icons/icons.js";

export function renderReportFormView(container) {
  const { user } = getState();
  let selectedCategory = CATEGORIES[0].id;
  let coords = { lat: ENV.DEFAULT_MAP_CENTER[0], lon: ENV.DEFAULT_MAP_CENTER[1] };
  let photoFile = null;

  container.innerHTML = `
    <section class="animate-fade-up" style="max-width:720px; margin:0 auto;">
      <div class="glass-panel" style="padding:24px;">
        <h2 style="margin-bottom:6px;">${t("nav_report")}</h2>
        <p style="color:var(--text-muted); font-size:0.92rem; margin-bottom:18px;">${t("tagline")}</p>

        <form id="report-form" style="display:flex; flex-direction:column; gap:16px;">
          <div>
            <label style="font-size:0.86rem; font-weight:700; color:var(--text-muted);">Category</label>
            <div class="cat-tile-grid" id="cat-tiles">
              ${CATEGORIES.map((c) => `
                <button type="button" class="cat-tile ${c.id === selectedCategory ? "selected" : ""}" data-cat="${c.id}">
                  ${icon(c.icon, 22)}
                  <span>${t("cat_" + c.id)}</span>
                </button>
              `).join("")}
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
              <button type="button" class="btn btn-glass" id="gps-btn" style="padding:6px 12px; font-size:0.82rem;">
                ${icon("locate", 15)} <span>${t("btn_use_gps")}</span>
              </button>
            </div>
            <div id="picker-map" class="map-picker-frame"></div>
            <p id="address-label" style="font-size:0.8rem; color:var(--text-muted); margin-top:6px;">Tap the map or drag the pin to adjust.</p>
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

  container.querySelectorAll("[data-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedCategory = btn.dataset.cat;
      container.querySelectorAll("[data-cat]").forEach((b) => b.classList.remove("selected"));
      btn.classList.add("selected");
    });
  });

  const { map } = createMapInstance("picker-map", [coords.lat, coords.lon], 14);
  const addressLabel = container.querySelector("#address-label");
  const picker = enableLocationPicker(map, [coords.lat, coords.lon], async (lat, lon) => {
    coords = { lat, lon };
    addressLabel.textContent = await reverseGeocode(lat, lon);
  });
  setTimeout(() => map.invalidateSize(), 120);

  container.querySelector("#gps-btn")?.addEventListener("click", async () => {
    try {
      const pos = await getCurrentPosition();
      coords = { lat: pos.latitude, lon: pos.longitude };
      picker.setCoords(coords.lat, coords.lon);
      addressLabel.textContent = await reverseGeocode(coords.lat, coords.lon);
      showToast("Location updated", "success");
    } catch {
      showToast("Could not access GPS location", "error");
    }
  });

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
        selectedCategory = ai.category;
        container.querySelectorAll("[data-cat]").forEach((btn) => {
          btn.classList.toggle("selected", btn.dataset.cat === ai.category);
        });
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