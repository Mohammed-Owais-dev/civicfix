import { t, getLang } from "../../services/i18n.service.js";
import {
  signInWithPassword,
  signInWithGoogle,
  sendEmailOtp,
  verifyEmailOtp,
  getHomeRouteForRole,
} from "./auth.service.js";
import { navigate } from "../../app/router.js";
import { showToast } from "../../components/toast/toast.js";
import { icon } from "../../components/icons/icons.js";

const GOOGLE_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
  <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.2-.9 2.2-1.9 2.9l3 2.3c1.8-1.6 2.8-4 2.8-6.8 0-.7-.1-1.3-.2-1.9H12z"/>
  <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3-2.3c-.9.6-2.1 1-3.6 1-2.8 0-5.1-1.9-5.9-4.4H3v2.4C4.6 19.6 8 22 12 22z"/>
  <path fill="#4A90E2" d="M6.1 13.9c-.2-.6-.3-1.2-.3-1.9s.1-1.3.3-1.9V7.7H3C2.4 9 2 10.5 2 12s.4 3 1 4.3l3.1-2.4z"/>
  <path fill="#FBBC05" d="M12 5.7c1.5 0 2.8.5 3.8 1.5l2.8-2.8C16.9 2.8 14.7 2 12 2 8 2 4.6 4.4 3 7.7l3.1 2.4C6.9 7.6 9.2 5.7 12 5.7z"/>
</svg>`;

export function renderAuthView(container, onAuthSuccess) {
  let mode = "signup"; // "login" | "signup"
  let otpStep = false;
  let pendingEmail = "";

  function draw() {
    container.innerHTML = `
      <section class="auth-wrapper animate-fade-up">
        <div class="glass-panel auth-card">
          <div style="text-align:center; margin-bottom:20px;">
            <div class="brand-dot" style="width:44px; height:44px; border-radius:14px; margin:0 auto 10px;">
              ${icon("shield", 22)}
            </div>
            <h2>${t("app_name")}</h2>
            <p style="color:var(--text-muted); font-size:0.92rem; margin-top:4px;">${t("tagline")}</p>
          </div>

          <div class="auth-tabs" role="tablist">
            <button type="button" class="auth-tab ${mode === "login" ? "active" : ""}" id="tab-login">${t("auth_login")}</button>
            <button type="button" class="auth-tab ${mode === "signup" ? "active" : ""}" id="tab-signup">${t("auth_signup")}</button>
          </div>

          <button type="button" class="btn btn-glass" id="google-auth-btn" style="width:100%; margin-bottom:14px;">
            ${GOOGLE_SVG}
            <span>Continue with Google</span>
          </button>

          <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px; color:var(--text-muted); font-size:0.8rem;">
            <span style="flex:1; height:1px; background:var(--glass-border);"></span>
            <span>OR</span>
            <span style="flex:1; height:1px; background:var(--glass-border);"></span>
          </div>

          ${mode === "login"
        ? `
            <form id="login-form">
              <div class="auth-field">
                <label for="login-email">${t("auth_email")}</label>
                <input class="glass-input" id="login-email" type="email" required placeholder="name@example.com" />
              </div>
              <div class="auth-field">
                <label for="login-password">${t("auth_password")}</label>
                <input class="glass-input" id="login-password" type="password" required minlength="6" placeholder="••••••••" />
              </div>
              <button type="submit" class="btn btn-primary" style="width:100%; margin-top:6px;">
                ${t("auth_login")}
              </button>
            </form>
          `
        : otpStep
          ? `
            <form id="otp-verify-form">
              <p style="font-size:0.86rem; color:var(--text-muted); margin-bottom:12px;">
                Enter the 6-digit code sent to <strong>${pendingEmail}</strong>
              </p>
              <div class="auth-field">
                <label for="otp-code">Verification Code</label>
                <input class="glass-input" id="otp-code" type="text" inputmode="numeric" maxlength="6" required placeholder="123456" style="letter-spacing:0.25em; text-align:center; font-weight:800;" />
              </div>
              <button type="submit" class="btn btn-primary" style="width:100%; margin-top:6px;">
                Verify & Continue
              </button>
              <button type="button" class="btn btn-glass" id="otp-back-btn" style="width:100%; margin-top:8px;">
                Change Email
              </button>
            </form>
          `
          : `
            <form id="otp-request-form">
              <div class="auth-field">
                <label for="otp-name">${t("auth_full_name")}</label>
                <input class="glass-input" id="otp-name" type="text" required placeholder="Ananya Rao" />
              </div>
              <div class="auth-field">
                <label for="otp-email">${t("auth_email")}</label>
                <input class="glass-input" id="otp-email" type="email" required placeholder="name@example.com" />
              </div>
              <button type="submit" class="btn btn-primary" style="width:100%; margin-top:6px;">
                Send Email OTP
              </button>
            </form>
          `
      }

          <div class="auth-notice">
            ${icon("info", 18)}
            <span>${t("auth_citizen_only_note")}</span>
          </div>
        </div>
      </section>
    `;

    container.querySelector("#tab-login")?.addEventListener("click", () => {
      mode = "login";
      otpStep = false;
      draw();
    });

    container.querySelector("#tab-signup")?.addEventListener("click", () => {
      mode = "signup";
      draw();
    });

    container.querySelector("#google-auth-btn")?.addEventListener("click", async () => {
      try {
        await signInWithGoogle();
      } catch (err) {
        showToast(err.message || "Google sign-in failed", "error");
      }
    });

    container.querySelector("#login-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const profile = await signInWithPassword(
          container.querySelector("#login-email").value,
          container.querySelector("#login-password").value
        );
        onAuthSuccess(profile);
        showToast("Signed in", "success");
        navigate(getHomeRouteForRole(profile.role));
      } catch (err) {
        showToast(err.message || "Login failed", "error");
      }
    });

    container.querySelector("#otp-request-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = container.querySelector("#otp-email").value;
      const fullName = container.querySelector("#otp-name").value;
      try {
        await sendEmailOtp({ email, fullName, preferredLang: getLang() });
        pendingEmail = email.trim();
        otpStep = true;
        showToast("6-digit OTP sent to your email", "success");
        draw();
      } catch (err) {
        showToast(err.message || "Could not send OTP", "error");
      }
    });

    container.querySelector("#otp-verify-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const code = container.querySelector("#otp-code").value;
      try {
        const profile = await verifyEmailOtp(pendingEmail, code);
        onAuthSuccess(profile);
        showToast("Email verified!", "success");
        navigate(getHomeRouteForRole(profile.role));
      } catch (err) {
        showToast(err.message || "Invalid or expired OTP", "error");
      }
    });

    container.querySelector("#otp-back-btn")?.addEventListener("click", () => {
      otpStep = false;
      draw();
    });
  }

  draw();
}