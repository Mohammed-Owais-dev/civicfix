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
  let photoFiles = [];
  let cameraStream = null;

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
            <section class="report-live-address" aria-live="polite" aria-labelledby="report-live-address-title">
              
              <div class="report-live-address-copy"><strong id="report-live-address-title">Live device address</strong><p id="address-label" role="status">Getting your current GPS location…</p></div>
              <span class="report-live-address-status" id="report-address-status">${icon("locate", 15)} <span>Locating</span></span>
            </section>
          </div>

          <div class="report-camera-field">
            <div class="report-camera-heading">
              <div class="report-camera-title-row">
                <label class="report-field-label" for="camera-open-page-btn">Issue photos <span class="report-required">*</span></label>
                <span class="badge badge-open" id="photo-count-badge">0 / 2 captured</span>
              </div>
              <p class="report-camera-help">Capture 1 or 2 current photos using your live camera. Uploading old photos is not allowed.</p>
            </div>
            <button type="button" class="report-camera-launch" id="camera-open-page-btn" aria-haspopup="dialog">
              <span class="report-camera-launch-icon">${icon("camera", 23)}</span>
              <span class="report-camera-launch-copy"><strong>Open live camera</strong><small>Take a fresh photo with your device camera</small></span>
              <span class="report-camera-launch-arrow" aria-hidden="true">${icon("arrow-right", 18)}</span>
            </button>
            <div class="report-camera-previews" id="camera-previews" aria-live="polite"></div>
            <p class="report-camera-status" id="camera-status" role="status">Camera access is required to capture current issue photos.</p>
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
  // Users can pan and zoom the map; the GPS marker itself remains non-draggable.
  map.dragging.enable();
  map.touchZoom.enable();
  map.doubleClickZoom.enable();
  map.scrollWheelZoom.enable();
  map.boxZoom.enable();
  map.keyboard.enable();
  map.tap?.enable();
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
      addressLabel.textContent = address;
      container.querySelector("#report-address-status").innerHTML = icon("check-circle", 15) + " <span>GPS verified</span>";
      container.querySelector("#report-address-status").classList.add("is-ready");
      locationBadge.textContent = "GPS location verified";
      locationBadge.className = "badge badge-resolved";
      locationReady = true;
      submitButton.disabled = photoFiles.length < 1;
    } catch (error) {
      coords = null;
      locationReady = false;
      addressLabel.textContent = error?.code === 1
        ? "Location permission was denied. Allow location access in your browser, then retry."
        : "Unable to get your current GPS location. Check device location and internet, then retry.";
      container.querySelector("#report-address-status").innerHTML = icon("alert-circle", 15) + " <span>Location needed</span>";
      container.querySelector("#report-address-status").classList.remove("is-ready");
      locationBadge.textContent = "Location required";
      locationBadge.className = "badge badge-open";
      showToast("Current location is required to submit a report.", "error");
    } finally {
      gpsButton.disabled = false;
    }
  };
  container.querySelector("#gps-btn")?.addEventListener("click", acquireCurrentLocation);
  acquireCurrentLocation();

  const cameraPage = document.createElement("section");
  cameraPage.className = "camera-capture-page";
  cameraPage.id = "camera-capture-page";
  cameraPage.hidden = true;
  cameraPage.innerHTML = `
    <header class="camera-page-header">
      <button type="button" class="camera-page-back" id="camera-page-back" aria-label="Back to report form">${icon("arrow-left", 20)}</button>
      <div class="camera-header-title"><strong>Issue camera</strong><small>Take up to 2 current photos</small></div>
      <div class="camera-header-counter"><span id="camera-page-count">0 / 2</span><small>PHOTOS</small></div>
    </header>
    <main class="camera-page-main">
      <div class="camera-page-viewfinder">
        <video id="report-camera" autoplay playsinline muted></video>

        <span class="camera-live-indicator"><i></i> LIVE</span>
      </div>
      <p class="camera-page-status" id="camera-status" role="status">Allow camera access to continue.</p>
      <div class="camera-page-previews" id="camera-previews"></div>
    </main>
    <footer class="camera-page-footer">
      <button type="button" class="camera-control-btn camera-pause-btn" id="camera-stop-btn" disabled aria-label="Pause camera" title="Pause camera">${icon("pause", 21)}</button>
      <button type="button" class="camera-control-btn camera-shutter" id="camera-capture-btn" disabled aria-label="Capture photo" title="Capture photo">${icon("camera", 24)}</button>
    </footer>
    <div class="camera-start-backdrop" id="camera-start-dialog" role="presentation">
      <section class="camera-start-dialog" role="dialog" aria-modal="true" aria-labelledby="camera-start-title" aria-describedby="camera-start-description">
        <div class="camera-start-icon">${icon("camera", 30)}</div>
        <h2 id="camera-start-title">Ready to capture?</h2>
        <p id="camera-start-description">CivicFix needs access to your camera to take a current photo of the issue. You can capture 1 or 2 photos.</p>
        <button type="button" class="btn btn-primary camera-start-confirm" id="camera-start-btn">${icon("camera", 18)} <span>Start camera</span></button>
        <button type="button" class="camera-start-cancel" id="camera-start-cancel">Not now</button>
      </section>
    </div>`;
  document.body.appendChild(cameraPage);
  const cameraVideo = cameraPage.querySelector("#report-camera");
  const cameraStatus = cameraPage.querySelector("#camera-status");
  const cameraCaptureBtn = cameraPage.querySelector("#camera-capture-btn");
  const cameraStartBtn = cameraPage.querySelector("#camera-start-btn");
  const cameraStopBtn = cameraPage.querySelector("#camera-stop-btn");
  const photoCountBadge = container.querySelector("#photo-count-badge");
  const cameraPageCount = cameraPage.querySelector("#camera-page-count");
  const cameraStartDialog = cameraPage.querySelector("#camera-start-dialog");
  const cameraStartCancel = cameraPage.querySelector("#camera-start-cancel");
  const cameraOpenBtn = container.querySelector("#camera-open-page-btn");
  const photoPreviews = cameraPage.querySelector("#camera-previews");
  const formPhotoPreviews = container.querySelector("#camera-previews");
  const photoUrls = [];
  const stopCamera = () => {
    if (cameraStream) cameraStream.getTracks().forEach((track) => track.stop());
    cameraStream = null;
    cameraVideo.srcObject = null;
    cameraCaptureBtn.disabled = true;
    cameraStopBtn.disabled = true;
    cameraStartBtn.disabled = photoFiles.length >= 2;
  };
  const updatePhotoState = () => {
    photoCountBadge.textContent = `${photoFiles.length} / 2 captured`;
    photoCountBadge.className = photoFiles.length ? "badge badge-resolved" : "badge badge-open";
    cameraPageCount.textContent = `${photoFiles.length} / 2`;
    cameraCaptureBtn.disabled = !cameraStream || photoFiles.length >= 2;
    cameraStartBtn.disabled = !!cameraStream || photoFiles.length >= 2;
    if (photoFiles.length >= 2) {
      cameraStatus.textContent = "Two photos captured. You can now submit your report.";
      stopCamera();
    } else {
      cameraStatus.textContent = photoFiles.length === 1
        ? "1 photo captured. Capture one more if needed, or submit now."
        : "Capture a current photo to continue.";
    }
    submitButton.disabled = !locationReady || photoFiles.length < 1;
    renderPhotoPreviews();
  };
  const startCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      cameraStatus.textContent = "Live camera is unavailable. Open CivicFix over HTTPS and allow camera access.";
      showToast("Live camera requires a supported browser and HTTPS.", "error");
      return;
    }
    cameraStartBtn.disabled = true;
    cameraStatus.textContent = "Requesting camera permission…";
    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          aspectRatio: { ideal: 16 / 9 }
        }
      });
      cameraVideo.srcObject = cameraStream;
      await cameraVideo.play();
      cameraCaptureBtn.disabled = false;
      cameraStopBtn.disabled = false;
      cameraStopBtn.innerHTML = icon("pause", 21);
      cameraStopBtn.setAttribute("aria-label", "Pause camera");
      cameraStartDialog.hidden = true;
      cameraStatus.textContent = "Live camera is ready. Capture a current photo.";
    } catch (error) {
      cameraStream = null;
      cameraStartBtn.disabled = false;
      cameraStatus.textContent = error?.name === "NotAllowedError"
        ? "Camera permission denied. Allow camera access in browser settings and try again."
        : "Could not start the camera. Check that it is connected and not being used by another app.";
      showToast("Camera access is required to attach a report photo.", "error");
    }
  };
  const imageViewer = document.createElement("div");
  imageViewer.className = "report-image-viewer";
  imageViewer.hidden = true;
  imageViewer.innerHTML = `
    <div class="report-image-viewer-backdrop" data-viewer-close></div>
    <section class="report-image-viewer-panel" role="dialog" aria-modal="true" aria-label="Captured photo viewer">
      <header class="report-image-viewer-header">
        <strong id="report-image-viewer-title">Captured photo</strong>
        <button type="button" class="report-image-viewer-close" aria-label="Close image viewer">${icon("x", 21)}</button>
      </header>
      <div class="report-image-viewer-stage"><img id="report-image-viewer-image" alt="Captured issue photo"></div>

    </section>`;
  document.body.appendChild(imageViewer);
  const viewerImage = imageViewer.querySelector("#report-image-viewer-image");
  let viewerZoom = 1;
  const closeImageViewer = () => {
    imageViewer.hidden = true;
    viewerImage.removeAttribute("src");
    viewerZoom = 1;
  };
  const openImageViewer = (index) => {
    const file = photoFiles[index];
    if (!file || !photoUrls[index]) return;
    viewerZoom = 1;
    viewerImage.src = photoUrls[index];
    viewerImage.style.transform = "scale(1)";
    imageViewer.querySelector("#report-image-viewer-title").textContent = `Photo ${index + 1} of ${photoFiles.length}`;
    imageViewer.hidden = false;
  };
  const renderPhotoPreviews = () => {
    [formPhotoPreviews, photoPreviews].forEach((target) => {
      if (!target) return;
      target.innerHTML = photoFiles.map((file, index) => `
        <div class="report-camera-preview" data-photo-index="${index}">
          <button type="button" class="report-photo-open" data-open-photo="${index}" aria-label="View photo ${index + 1}">
            <img src="${photoUrls[index]}" alt="Captured report photo ${index + 1}">
            <span>Photo ${index + 1} · View</span>
          </button>
          <button type="button" class="report-photo-remove" data-remove-photo="${index}" aria-label="Remove photo ${index + 1}" title="Remove photo">${icon("trash-2", 16)}</button>
        </div>`).join("");
    });
  };
  const handlePreviewAction = (event) => {
    const openButton = event.target.closest("[data-open-photo]");
    const removeButton = event.target.closest("[data-remove-photo]");
    if (openButton) openImageViewer(Number(openButton.dataset.openPhoto));
    if (removeButton) {
      const index = Number(removeButton.dataset.removePhoto);
      if (!Number.isInteger(index) || index < 0 || index >= photoFiles.length) return;
      URL.revokeObjectURL(photoUrls[index]);
      photoFiles.splice(index, 1);
      photoUrls.splice(index, 1);
      updatePhotoState();
    }
  };
  formPhotoPreviews?.addEventListener("click", handlePreviewAction);
  photoPreviews?.addEventListener("click", handlePreviewAction);
  imageViewer.querySelector(".report-image-viewer-close")?.addEventListener("click", closeImageViewer);
  imageViewer.querySelector("[data-viewer-close]")?.addEventListener("click", closeImageViewer);
  let pinchStartDistance = 0;
  let pinchStartZoom = 1;
  imageViewer.querySelector(".report-image-viewer-stage")?.addEventListener("touchstart", (event) => {
    if (event.touches.length !== 2) return;
    const dx = event.touches[0].clientX - event.touches[1].clientX;
    const dy = event.touches[0].clientY - event.touches[1].clientY;
    pinchStartDistance = Math.hypot(dx, dy);
    pinchStartZoom = viewerZoom;
  }, { passive: true });
  imageViewer.querySelector(".report-image-viewer-stage")?.addEventListener("touchmove", (event) => {
    if (event.touches.length !== 2 || !pinchStartDistance) return;
    event.preventDefault();
    const dx = event.touches[0].clientX - event.touches[1].clientX;
    const dy = event.touches[0].clientY - event.touches[1].clientY;
    viewerZoom = Math.max(1, Math.min(4, pinchStartZoom * Math.hypot(dx, dy) / pinchStartDistance));
    viewerImage.style.transform = `scale(${viewerZoom})`;
  }, { passive: false });
  imageViewer.querySelector(".report-image-viewer-stage")?.addEventListener("touchend", (event) => {
    if (event.touches.length < 2) pinchStartDistance = 0;
  }, { passive: true });
  imageViewer.addEventListener("wheel", (event) => {
    if (imageViewer.hidden) return;
    event.preventDefault();
    viewerZoom = Math.max(1, Math.min(4, viewerZoom + (event.deltaY < 0 ? 0.15 : -0.15)));
    viewerImage.style.transform = `scale(${viewerZoom})`;
  }, { passive: false });
  imageViewer.addEventListener("click", (event) => {
    if (event.target === imageViewer) closeImageViewer();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !imageViewer.hidden) closeImageViewer();
  });

  const encodeOptimizedPhoto = async (sourceCanvas) => {
    const targetBytes = 1.5 * 1024 * 1024;
    let canvas = sourceCanvas;
    let quality = 0.86;
    let blob = null;

    // Preserve the camera's native resolution first; reduce JPEG quality before
    // resizing so text and small details remain as clear as possible.
    for (let attempt = 0; attempt < 5; attempt++) {
      blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (!blob) throw new Error("Image encoding failed.");
      if (blob.size <= targetBytes) return blob;
      if (quality > 0.72) {
        quality = Math.max(0.72, quality - 0.05);
        continue;
      }
      if (Math.max(canvas.width, canvas.height) <= 1600) break;
      const scale = Math.max(0.82, Math.sqrt(targetBytes / blob.size) * 0.94);
      const resized = document.createElement("canvas");
      resized.width = Math.max(1, Math.round(canvas.width * scale));
      resized.height = Math.max(1, Math.round(canvas.height * scale));
      resized.getContext("2d", { alpha: false }).drawImage(canvas, 0, 0, resized.width, resized.height);
      canvas = resized;
      quality = 0.82;
    }
    return blob;
  };

  cameraCaptureBtn?.addEventListener("click", async () => {
    if (!cameraStream || photoFiles.length >= 2 || !cameraVideo.videoWidth) return;
    cameraCaptureBtn.disabled = true;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = cameraVideo.videoWidth;
      canvas.height = cameraVideo.videoHeight;
      const context = canvas.getContext("2d", { alpha: false });
      if (!context) throw new Error("Canvas is unavailable.");
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(cameraVideo, 0, 0, canvas.width, canvas.height);
      const blob = await encodeOptimizedPhoto(canvas);
      if (photoFiles.length >= 2) return;
      const file = new File([blob], `civicfix-live-${Date.now()}.jpg`, { type: "image/jpeg", lastModified: Date.now() });
      photoFiles.push(file);
      photoUrls.push(URL.createObjectURL(file));
      updatePhotoState();
      showToast(`Photo ${photoFiles.length} captured · ${(file.size / (1024 * 1024)).toFixed(2)} MB`, "success");
      if (photoFiles.length >= 2) stopCamera();
    } catch (error) {
      showToast("Could not optimize the photo. Please try again.", "error");
    } finally {
      cameraCaptureBtn.disabled = !cameraStream || photoFiles.length >= 2;
    }
  });
  cameraStartBtn?.addEventListener("click", startCamera);
  cameraStopBtn?.addEventListener("click", () => {
    if (!cameraStream) return;
    if (cameraVideo.paused) {
      cameraVideo.play();
      cameraStopBtn.innerHTML = icon("pause", 21);
      cameraStopBtn.setAttribute("aria-label", "Pause camera");
      cameraStatus.textContent = "Live camera resumed.";
    } else {
      cameraVideo.pause();
      cameraStopBtn.innerHTML = icon("play", 21);
      cameraStopBtn.setAttribute("aria-label", "Resume camera");
      cameraStatus.textContent = "Camera preview paused. Resume when ready.";
    }
  });
  const closeCameraPage = () => {
    stopCamera();
    cameraPage.hidden = true;
    document.body.style.overflow = "";
    cameraOpenBtn.focus();
  };
  cameraStartCancel?.addEventListener("click", closeCameraPage);
  cameraOpenBtn?.addEventListener("click", async () => {
    cameraPage.hidden = false;
    cameraStartDialog.hidden = false;
    document.body.style.overflow = "hidden";
    cameraStartBtn.focus();
  });
  cameraPage.querySelector("#camera-page-back")?.addEventListener("click", closeCameraPage);
  updatePhotoState();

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
    if (photoFiles.length < 1 || photoFiles.length > 2) {
      showToast("Capture at least 1 and no more than 2 photos using the live camera.", "error");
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
        photoFiles,
        reporterId: user.id,
      });
      photoFiles = [];
      photoUrls.forEach((url) => URL.revokeObjectURL(url));
      photoUrls.length = 0;
      showToast("Report submitted!", "success");
      navigate("/my-reports");
    } catch (err) {
      showToast(err.message || "Failed to submit report", "error");
    } finally {
      btn.disabled = !locationReady || photoFiles.length < 1;
    }
  });
}