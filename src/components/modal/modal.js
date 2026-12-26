export function openModal({ title, contentHtml, onMount, className = "" }) {
  const root = document.getElementById("modal-root");
  if (!root) return;

  root.innerHTML = `
    <div class="modal-backdrop" id="active-modal-backdrop">
      <div class="modal-window${className ? ` ${className}` : ""}" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3>${title}</h3>
          <button class="modal-close" id="modal-close-btn" aria-label="Close">&times;</button>
        </div>
        <div class="modal-body">${contentHtml}</div>
      </div>
    </div>
  `;

  const close = () => closeModal();
  root.querySelector("#modal-close-btn")?.addEventListener("click", close);
  root.querySelector("#active-modal-backdrop")?.addEventListener("click", (e) => {
    if (e.target.id === "active-modal-backdrop") close();
  });

  if (typeof onMount === "function") onMount(root);
}

export function closeModal() {
  const root = document.getElementById("modal-root");
  if (root) root.innerHTML = "";
}