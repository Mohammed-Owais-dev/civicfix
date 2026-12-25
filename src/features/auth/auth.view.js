import { t, getLang } from "../../services/i18n.service.js";
import {
  signInWithPassword,
  signInWithGoogle,
  sendEmailOtp,
  verifyEmailOtp,
  setAccountPassword,
  getHomeRouteForRole,
  requestPasswordReset,
  listenForPasswordRecovery,
  fetchCurrentProfile,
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

export function renderAuthView(container, onAuthSuccess, initialMode = "signup") {
  let mode = initialMode === "login" ? "login" : "signup";
  let otpStep = false;
  let passwordStep = false;
  let forgotPasswordStep = false;
  let recoveryStep = false;
  let pendingEmail = "";
  let pendingFullName = "";
  let pendingProfile = null;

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
            <button type="button" class="auth-tab ${mode === "login" ? "active" : ""}" id="tab-login" ${otpStep || passwordStep || forgotPasswordStep || recoveryStep ? "disabled" : ""}>${t("auth_login")}</button>
            <button type="button" class="auth-tab ${mode === "signup" ? "active" : ""}" id="tab-signup" ${otpStep || passwordStep || forgotPasswordStep || recoveryStep ? "disabled" : ""}>${t("auth_signup")}</button>
          </div>

          ${!otpStep && !passwordStep ? `
            <button type="button" class="btn btn-glass" id="google-auth-btn" style="width:100%; margin-bottom:14px;">
              ${GOOGLE_SVG}
              <span>Continue with Google</span>
            </button>
            <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px; color:var(--text-muted); font-size:0.8rem;">
              <span style="flex:1; height:1px; background:var(--glass-border);"></span><span>OR</span>
              <span style="flex:1; height:1px; background:var(--glass-border);"></span>
            </div>
          ` : ""}

          ${recoveryStep ? `
            <form id="password-recovery-form" class="auth-form">
              <p>Choose a new password for your CivicFix account.</p>
              <div class="auth-field">
                <label for="recovery-password">New password</label>
                <input class="glass-input" id="recovery-password" type="password" required minlength="8" autocomplete="new-password" placeholder="At least 8 characters" />
              </div>
              <div class="auth-field">
                <label for="recovery-password-confirm">Confirm new password</label>
                <input class="glass-input" id="recovery-password-confirm" type="password" required minlength="8" autocomplete="new-password" placeholder="Enter it again" />
              </div>
              <button type="submit" class="btn btn-primary" style="width:100%;margin-top:6px;">Update password</button>
            </form>
          ` : forgotPasswordStep ? `
            <form id="forgot-password-form" class="auth-form">
              <p>Enter the email address linked to your account. We will send you a password reset link.</p>
              <div class="auth-field">
                <label for="forgot-email">Email address</label>
                <input class="glass-input" id="forgot-email" type="email" required autocomplete="email" placeholder="name@example.com" value="${pendingEmail}" />
              </div>
              <button type="submit" class="btn btn-primary" style="width:100%;margin-top:6px;">Send reset link</button>
              <button type="button" class="btn btn-glass" id="forgot-back-btn" style="width:100%;margin-top:8px;">Back to login</button>
            </form>
          ` : otpStep ? `
            <form id="otp-verify-form" class="auth-form">
              <p>Enter the 6-digit code sent to <strong>${pendingEmail}</strong></p>
              <input id="otp-code-input" class="glass-input" type="text" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="123456" autocomplete="one-time-code" required style="letter-spacing:8px;text-align:center;font-size:22px;" />
              <button type="submit" class="btn btn-primary" style="width:100%;margin-top:12px;">Verify OTP</button>
              <button type="button" class="btn btn-glass" id="otp-back-btn" style="width:100%;margin-top:8px;">Back</button>
            </form>
          ` : passwordStep ? `
            <form id="password-create-form" class="auth-form">
              <p>Email verified. Now create a password for your account.</p>
              <div class="auth-field">
                <label for="signup-password">Create password</label>
                <input class="glass-input" id="signup-password" type="password" required minlength="8" autocomplete="new-password" placeholder="At least 8 characters" />
              </div>
              <div class="auth-field">
                <label for="signup-password-confirm">Confirm password</label>
                <input class="glass-input" id="signup-password-confirm" type="password" required minlength="8" autocomplete="new-password" placeholder="Enter the same password again" />
              </div>
              <button type="submit" class="btn btn-primary" style="width:100%;margin-top:6px;">Create account</button>
            </form>
          ` : mode === "login" ? `
            <form id="login-form" class="auth-form">
              <div class="auth-field">
                <label for="login-email">${t("auth_email")}</label>
                <input class="glass-input" id="login-email" type="email" required autocomplete="email" placeholder="name@example.com" />
              </div>
              <div class="auth-field">
                <label for="login-password">Password</label>
                <input class="glass-input" id="login-password" type="password" required autocomplete="current-password" placeholder="Enter your password" />
              </div>
              <button type="button" class="auth-forgot-link" id="forgot-password-link">Forgot password?</button>
              <button type="submit" class="btn btn-primary" style="width:100%;margin-top:6px;">Sign in</button>
            </form>
          ` : `
            <form id="otp-request-form" class="auth-form">
              <div class="auth-field">
                <label for="otp-name">${t("auth_full_name")}</label>
                <input class="glass-input" id="otp-name" type="text" required autocomplete="name" placeholder="Ananya Rao" />
              </div>
              <div class="auth-field">
                <label for="otp-email">${t("auth_email")}</label>
                <input class="glass-input" id="otp-email" type="email" required autocomplete="email" placeholder="name@example.com" />
              </div>
              <button type="submit" class="btn btn-primary" style="width:100%;margin-top:6px;">Continue</button>
            </form>
          `}
        </div>
      </section>
    `;

    container.querySelector("#tab-login")?.addEventListener("click", () => {
      mode = "login"; otpStep = false; passwordStep = false; forgotPasswordStep = false; recoveryStep = false; draw();
    });
    container.querySelector("#tab-signup")?.addEventListener("click", () => {
      mode = "signup"; otpStep = false; passwordStep = false; forgotPasswordStep = false; recoveryStep = false; draw();
    });

    container.querySelector("#google-auth-btn")?.addEventListener("click", async () => {
      try { await signInWithGoogle(); }
      catch (err) { showToast(err.message || "Google sign-in failed", "error"); }
    });

    container.querySelector("#forgot-password-link")?.addEventListener("click", () => {
      pendingEmail = container.querySelector("#login-email")?.value.trim() || "";
      forgotPasswordStep = true;
      draw();
    });

    container.querySelector("#forgot-back-btn")?.addEventListener("click", () => {
      forgotPasswordStep = false;
      mode = "login";
      draw();
    });

    container.querySelector("#forgot-password-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = container.querySelector("#forgot-email").value.trim();
      try {
        await requestPasswordReset(email);
        pendingEmail = email;
        showToast("If an account exists for that email, a password reset link has been sent.", "success");
        forgotPasswordStep = false;
        mode = "login";
        draw();
      } catch (err) { showToast(err.message || "Could not send password reset email", "error"); }
    });

    container.querySelector("#password-recovery-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const password = container.querySelector("#recovery-password").value;
      const confirmPassword = container.querySelector("#recovery-password-confirm").value;
      if (password.length < 8) { showToast("Please use a password with at least 8 characters.", "error"); return; }
      if (password !== confirmPassword) { showToast("The passwords do not match.", "error"); return; }
      try {
        await setAccountPassword(password);
        const profile = await fetchCurrentProfile();
        recoveryStep = false;
        onAuthSuccess(profile);
        showToast("Your password has been updated.", "success");
        navigate(getHomeRouteForRole(profile?.role));
      } catch (err) { showToast(err.message || "Could not update password", "error"); }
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
      } catch (err) { showToast(err.message || "Login failed", "error"); }
    });

    container.querySelector("#otp-request-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = container.querySelector("#otp-email").value.trim();
      const fullName = container.querySelector("#otp-name").value.trim();
      try {
        await sendEmailOtp({ email, fullName, preferredLang: getLang(), shouldCreateUser: true });
        pendingEmail = email;
        pendingFullName = fullName;
        otpStep = true;
        showToast("6-digit OTP sent to your email", "success");
        draw();
      } catch (err) { showToast(err.message || "Could not send OTP", "error"); }
    });

    container.querySelector("#otp-verify-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const code = container.querySelector("#otp-code-input").value;
      try {
        pendingProfile = await verifyEmailOtp(pendingEmail, code);
        otpStep = false;
        passwordStep = true;
        showToast("Email verified. Create your password.", "success");
        draw();
      } catch (err) { showToast(err.message || "Invalid or expired OTP", "error"); }
    });

    container.querySelector("#password-create-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const password = container.querySelector("#signup-password").value;
      const confirmPassword = container.querySelector("#signup-password-confirm").value;
      if (password.length < 8) {
        showToast("Please use a password with at least 8 characters.", "error");
        return;
      }
      if (password !== confirmPassword) {
        showToast("The passwords do not match.", "error");
        return;
      }
      try {
        await setAccountPassword(password);
        const profile = pendingProfile;
        if (profile && pendingFullName && (!profile.full_name || profile.full_name === "Citizen")) {
          profile.full_name = pendingFullName;
        }
        passwordStep = false;
        onAuthSuccess(profile);
        showToast("Your account has been created successfully.", "success");
        navigate(getHomeRouteForRole(profile.role));
      } catch (err) { showToast(err.message || "Could not create password", "error"); }
    });

    container.querySelector("#otp-back-btn")?.addEventListener("click", () => {
      otpStep = false;
      draw();
    });
  }

  listenForPasswordRecovery(() => {
    recoveryStep = true;
    forgotPasswordStep = false;
    otpStep = false;
    passwordStep = false;
    mode = "login";
    draw();
  });

  draw();
}
