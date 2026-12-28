import { t, getLang } from "../../services/i18n.service.js";
import { CATEGORIES, ISSUE_STATUS } from "../../config/constants.js";
import { getState, setState } from "../../app/store.js";
import { fetchIssues, toggleUpvote, fetchComments, addComment } from "./issues.api.js";
import { renderMapPanel } from "../map/map.view.js";
import { plotIssuesOnMap, fitMapToIssues, locateUserOnMap } from "../map/map.service.js";
import { openModal } from "../../components/modal/modal.js";
import { showToast } from "../../components/toast/toast.js";
import { icon } from "../../components/icons/icons.js";
import { escapeHtml } from "../../utils/validators.js";
import { formatDate } from "../../utils/formatters.js";
import { isInternalRole } from "../../utils/permissions.js";

export function renderIssueSkeletonCards(count = 6) {
  return Array.from({ length: count }, () => `
    <article class="glass-card skeleton-issue-card" aria-hidden="true">
      <div class="skeleton-issue-top">
        <span class="skeleton-block skeleton-pill"></span>
        <span class="skeleton-block skeleton-pill skeleton-pill-short"></span>
      </div>
      <div class="skeleton-block skeleton-issue-image"></div>
      <div class="skeleton-block skeleton-line skeleton-line-title"></div>
      <div class="skeleton-block skeleton-line skeleton-line-copy"></div>
      <div class="skeleton-block skeleton-line skeleton-line-copy skeleton-line-copy-short"></div>
      <div class="skeleton-issue-bottom">
        <span class="skeleton-block skeleton-line skeleton-line-meta"></span>
        <span class="skeleton-block skeleton-line skeleton-line-meta skeleton-line-count"></span>
      </div>
    </article>
  `).join("");
}

export async function renderIssuesFeedView(container) {
  const { filters } = getState();

  container.innerHTML = `
    <section class="animate-fade-up">
      <div class="glass-panel" style="padding:20px; margin-bottom:18px;">
        <h1 style="font-size:1.55rem; margin-bottom:4px;">${t("app_name")}</h1>
        <p style="color:var(--text-muted);">${t("tagline")}</p>
      </div>

      <section class="map-shell home-map-shell" aria-label="Community issue map">
        <header class="map-panel-head">
          <div class="map-panel-title">
            <span class="map-panel-icon">${icon("map",19)}</span>
            <div class="map-panel-heading">
              <h2>Community issue map</h2>
              <p>Explore reported issues around your area.</p>
            </div>
          </div>
          <span class="map-panel-live">Live map</span>
        </header>
        <div id="civicfix-map" class="map-frame" aria-label="Map showing reported civic issues"></div>
        <footer class="map-panel-foot">
          <div class="map-legend" aria-label="Map marker status legend">
            <span class="map-legend-item"><i class="map-legend-dot" style="--legend-color:#ef4444"></i>Open</span>
            <span class="map-legend-item"><i class="map-legend-dot" style="--legend-color:#3b82f6"></i>Verified</span>
            <span class="map-legend-item"><i class="map-legend-dot" style="--legend-color:#f59e0b"></i>In progress</span>
            <span class="map-legend-item"><i class="map-legend-dot" style="--legend-color:#10b981"></i>Resolved</span>
          </div>
          <div class="map-toolbar">
            <button class="map-tool-btn" id="map-fit-btn" type="button" title="Show all reported issues">${icon("locate",15)} <span>Show all</span></button>
            <button class="map-tool-btn" id="map-my-location-btn" type="button" title="Go to my location">${icon("pin",15)} <span>My location</span></button>
          </div>
        </footer>
      </section>

      <div class="glass-panel filter-bar">
        <input class="glass-input" id="filter-search" type="search" placeholder="Search issues..." value="${escapeHtml(filters.search)}" />
        <select class="glass-input" id="filter-category">
          <option value="all">${t("all_categories")}</option>
          ${CATEGORIES.map((c) => `<option value="${c.id}" ${filters.category === c.id ? "selected" : ""}>${t("cat_" + c.id)}</option>`).join("")}
        </select>
        <select class="glass-input" id="filter-status">
          <option value="all">${t("all_statuses")}</option>
          ${Object.values(ISSUE_STATUS).map((s) => `<option value="${s}" ${filters.status === s ? "selected" : ""}>${t("status_" + s)}</option>`).join("")}
        </select>
      </div>

      <div id="issues-grid" class="grid-3"></div>
    </section>
  `;

  let mapRef = null;

  async function loadAndRender() {
    const currentFilters = getState().filters;
    try {
      const issues = await fetchIssues(currentFilters);
      setState({ issues });

      if (!mapRef) {
        mapRef = renderMapPanel("civicfix-map", issues, (issue) => openIssueDetail(issue, loadAndRender));
      } else {
        plotIssuesOnMap(mapRef.layerGroup, issues, (issue) => openIssueDetail(issue, loadAndRender));
      }

      const grid = container.querySelector("#issues-grid");
      if (!issues.length) {
        grid.innerHTML = `<div class="glass-panel" style="grid-column:1/-1; padding:32px; text-align:center; color:var(--text-muted);">No issues found for this filter.</div>`;
        return;
      }

      grid.innerHTML = issues.map((issue) => renderIssueCardHtml(issue)).join("");
      grid.querySelectorAll("[data-issue-id]").forEach((card) => {
        card.addEventListener("click", () => {
          const found = issues.find((i) => i.id === card.dataset.issueId);
          if (found) openIssueDetail(found, loadAndRender);
        });
      });
    } catch (err) {
      showToast(err.message || "Could not load issues", "error");
    }
  }

  const updateFilter = (patch) => {
    setState({ filters: { ...getState().filters, ...patch } });
    loadAndRender();
  };

  container.querySelector("#map-fit-btn")?.addEventListener("click", () => {
    if (mapRef?.map) fitMapToIssues(mapRef.map, getState().issues || []);
  });
  container.querySelector("#map-my-location-btn")?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try { if (mapRef?.map) await locateUserOnMap(mapRef.map); }
    catch (error) { showToast(error.message || "Could not find your location", "info"); }
    finally { button.disabled = false; }
  });

  container.querySelector("#filter-search")?.addEventListener("input", (e) => updateFilter({ search: e.target.value }));
  container.querySelector("#filter-category")?.addEventListener("change", (e) => updateFilter({ category: e.target.value }));
  container.querySelector("#filter-status")?.addEventListener("change", (e) => updateFilter({ status: e.target.value }));

  const grid = container.querySelector("#issues-grid");
  grid.innerHTML = renderIssueSkeletonCards(6);
    
  await loadAndRender();
}

export function renderIssueCardHtml(issue) {
  const cat = CATEGORIES.find((c) => c.id === issue.category) || CATEGORIES[0];
  return `
    <article class="glass-card issue-card" data-issue-id="${issue.id}">
      <div class="issue-card-header">
        <span class="issue-cat-pill">${icon(cat.icon, 15)}<span>${t("cat_" + cat.id)}</span></span>
        <span class="badge badge-${issue.status}">${t("status_" + issue.status)}</span>
      </div>
      ${issue.before_photo_url ? `<img class="issue-thumb" src="${escapeHtml(issue.before_photo_url)}" alt="${escapeHtml(issue.title)}" loading="lazy" />` : ""}
      <h3 style="font-size:1.02rem;">${escapeHtml(issue.title)}</h3>
      <p style="font-size:0.88rem; color:var(--text-muted); display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;">
        ${escapeHtml(issue.description)}
      </p>
      <div class="issue-meta">
        <span>${formatDate(issue.created_at, getLang())}</span>
        <span style="display:inline-flex; align-items:center; gap:5px; font-weight:700; color:var(--text-main);">
          ${icon("thumbsUp", 15)} ${issue.upvotes_count || 0}
        </span>
      </div>
    </article>
  `;
}

export async function openIssueDetail(issue, onRefresh) {
  const { user } = getState();
  const cat = CATEGORIES.find((c) => c.id === issue.category) || CATEGORIES[0];

  openModal({
    className: "issue-detail-modal",
    title: escapeHtml(issue.title),
    contentHtml: `
      <div style="display:flex; flex-direction:column; gap:14px;">
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <span class="issue-cat-pill">${icon(cat.icon, 15)} ${t("cat_" + cat.id)}</span>
          <span class="badge badge-${issue.status}">${t("status_" + issue.status)}</span>
        </div>

        ${issue.before_photo_url ? `<img class="issue-thumb" style="height:220px;" src="${escapeHtml(issue.before_photo_url)}" alt="${escapeHtml(issue.title)}" />` : ""}
        ${issue.additional_photo_url ? `<img class="issue-thumb" style="height:220px;" src="${escapeHtml(issue.additional_photo_url)}" alt="Additional issue photo" />` : ""}
        ${issue.after_photo_url ? `<div><p style="font-size:0.82rem; font-weight:700; margin-bottom:4px;">Proof of Resolution</p><img class="issue-thumb" style="height:180px;" src="${escapeHtml(issue.after_photo_url)}" alt="Resolved proof" /></div>` : ""}

        <p style="font-size:0.95rem; line-height:1.55;">${escapeHtml(issue.description)}</p>
        ${issue.resolution_note ? `<div class="auth-notice">${icon("check", 16)}<span><strong>Official Update:</strong> ${escapeHtml(issue.resolution_note)}</span></div>` : ""}

        <div style="display:flex; justify-content:space-between; align-items:center;">
          <span style="font-size:0.82rem; color:var(--text-muted);">${formatDate(issue.created_at, getLang())}</span>
          <button class="btn btn-glass me-too-button" id="detail-upvote-btn" type="button" aria-label="${t("btn_upvote")}" aria-pressed="false">
            ${icon("thumbsUp", 17)}
            <span class="me-too-label">${t("btn_upvote")}</span>
            <span class="me-too-count" id="detail-upvote-count">${issue.upvotes_count || 0}</span>
          </button>
        </div>

        <hr style="border:none; border-top:1px solid var(--glass-border-subtle);" />
        <div>
          <h4 style="margin-bottom:10px;">Comments</h4>
          <div id="comments-list" style="display:flex; flex-direction:column; gap:8px; margin-bottom:12px;"></div>
          ${
            user
              ? `
            <form id="comment-form" style="display:flex; gap:8px;">
              <input class="glass-input" id="comment-input" required placeholder="Add an update..." />
              <button class="btn btn-primary" type="submit" aria-label="Send comment" title="Send comment">${icon("send", 18)}</button>
            </form>
          `
              : `<p style="font-size:0.84rem; color:var(--text-muted);">Sign in to upvote or comment.</p>`
          }
        </div>
      </div>
    `,
    async onMount(root) {
      root.querySelector("#detail-upvote-btn")?.addEventListener("click", async () => {
        if (!user) return showToast("Please sign in to upvote", "info");
        try {
          const button = root.querySelector("#detail-upvote-btn");
          const res = await toggleUpvote(issue.id, user.id);
          const countLabel = button?.querySelector("#detail-upvote-count");
          if (countLabel) countLabel.textContent = String(res.count);
          if (button) {
            button.setAttribute("aria-pressed", String(res.upvoted));
            button.classList.toggle("is-liked", res.upvoted);
            button.style.background = res.upvoted ? "rgba(59, 130, 246, 0.16)" : "";
            button.style.borderColor = res.upvoted ? "rgba(59, 130, 246, 0.55)" : "";
            button.style.color = res.upvoted ? "#3b82f6" : "";
            button.style.fontWeight = res.upvoted ? "700" : "";
            const likeIcon = button.querySelector("svg");
            if (likeIcon) {
              likeIcon.style.fill = res.upvoted ? "currentColor" : "none";
              likeIcon.style.strokeWidth = res.upvoted ? "2.4" : "";
            }
          }
          showToast(res.upvoted ? "You supported this issue" : "Me Too removed", "success");
          if (onRefresh) await onRefresh();
        } catch (err) {
          showToast(err.message, "error");
        }
      });

      const listEl = root.querySelector("#comments-list");
      const loadComments = async () => {
        try {
          const comments = await fetchComments(issue.id);
          listEl.innerHTML = comments.length
            ? comments.map((c) => {
                const authorName = c.profiles?.full_name || "Resident";
                const authorInitials = authorName.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase() || "R";
                const roleLabels = {
                  citizen: "Citizen",
                  staff: "Staff",
                  department_head: "Department Head",
                  admin: "Admin",
                };
                const authorRole = roleLabels[c.profiles?.role] || "Citizen";
                const avatar = c.profiles?.avatar_url
                  ? `<img class="comment-avatar-image" src="${escapeHtml(c.profiles.avatar_url)}" alt="" loading="lazy">`
                  : `<span>${escapeHtml(authorInitials)}</span>`;
                return `
                  <article class="glass-card comment-item">
                    <div class="comment-avatar">${avatar}</div>
                    <div class="comment-content">
                      <div class="comment-meta">
                        <div class="comment-author">
                          <strong>${escapeHtml(authorName)}</strong>
                          <span class="comment-role-badge comment-role-${escapeHtml(c.profiles?.role || "citizen")}">${escapeHtml(authorRole)}</span>
                          ${c.is_official ? `<span class="comment-official-badge">Official</span>` : ""}
                        </div>
                        <time datetime="${escapeHtml(c.created_at)}">${formatDate(c.created_at, getLang())}</time>
                      </div>
                      <p class="comment-body">${escapeHtml(c.body)}</p>
                    </div>
                  </article>
                `;
              }).join("")
            : `<p style="font-size:0.84rem; color:var(--text-muted);">No comments yet.</p>`;
        } catch {
          listEl.innerHTML = "";
        }
      };

      await loadComments();

      root.querySelector("#comment-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const input = root.querySelector("#comment-input");
        if (!input.value.trim()) return;
        try {
          await addComment({
            issueId: issue.id,
            authorId: user.id,
            body: input.value,
            isOfficial: isInternalRole(user.role),
          });
          input.value = "";
          await loadComments();
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    },
  });
}