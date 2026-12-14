import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, LoaderCircle, LockKeyhole, ShieldCheck } from "lucide-react";
import { Link, useLocation } from "wouter";
import { useAdminAuth } from "@/components/admin/admin-auth-provider";
import { validateAdminLoginForm } from "@/lib/admin-auth-api";

export default function AdminLoginPage() {
  const { state, restore, login } = useAdminAuth();
  const [, setLocation] = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (state.status === "idle") {
      void restore();
    }
  }, [restore, state.status]);

  useEffect(() => {
    if (state.status === "authenticated") {
      setLocation("/admin/dashboard");
    }
  }, [setLocation, state.status]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    const errors = validateAdminLoginForm(email, password);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    try {
      await login(email, password);
      setLocation("/admin/dashboard");
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "Unable to sign in. Please retry.",
      );
    }
  }

  const isBusy = state.status === "loading";

  return (
    <main className="admin-login">
      <div
        aria-hidden="true"
        className="admin-login__glow admin-login__glow--top"
      />
      <div
        aria-hidden="true"
        className="admin-login__glow admin-login__glow--bottom"
      />

      <section className="admin-login__card">
        <div className="admin-login__brand">
          <div className="admin-login__logo">
            <ShieldCheck aria-hidden="true" />
          </div>
          <div className="admin-login__brand-copy">
            <p className="admin-login__brand-name">HELLO-THERE</p>
            <p className="admin-login__brand-caption">Portfolio administration</p>
          </div>
        </div>

        <div className="admin-login__intro">
          <p className="admin-login__eyebrow">Secure workspace</p>
          <h1 className="admin-login__title">Welcome back</h1>
          <p className="admin-login__description">
            Sign in with your Super Admin account to continue.
          </p>
        </div>

        {state.status === "error" && (
          <div className="admin-alert admin-alert--warning" role="alert">
            <p className="admin-alert__message">{state.message}</p>
            <button
              className="admin-alert__action"
              onClick={() => void restore()}
              type="button"
            >
              Retry session check
            </button>
          </div>
        )}

        {formError && (
          <div className="admin-alert admin-alert--error" role="alert">
            {formError}
          </div>
        )}

        <form className="admin-login__form" noValidate onSubmit={handleSubmit}>
          <div className="admin-field">
            <label className="admin-field__label" htmlFor="admin-email">
              Email address
            </label>
            <input
              autoComplete="username"
              className="admin-field__input"
              id="admin-email"
              name="email"
              onChange={(event) => setEmail(event.target.value)}
              placeholder="admin@example.com"
              required
              type="email"
              value={email}
              aria-describedby={fieldErrors.email ? "admin-email-error" : undefined}
              aria-invalid={Boolean(fieldErrors.email)}
            />
            {fieldErrors.email && (
              <p className="admin-field__error" id="admin-email-error">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div className="admin-field">
            <label
              className="admin-field__label"
              htmlFor="admin-password"
            >
              Password
            </label>
            <div className="admin-field__with-icon">
              <LockKeyhole aria-hidden="true" className="admin-field__icon" />
              <input
                autoComplete="current-password"
                className="admin-field__input admin-field__input--with-icon"
                id="admin-password"
                name="password"
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter your password"
                required
                type="password"
                value={password}
                aria-describedby={
                  fieldErrors.password ? "admin-password-error" : undefined
                }
                aria-invalid={Boolean(fieldErrors.password)}
              />
            </div>
            {fieldErrors.password && (
              <p className="admin-field__error" id="admin-password-error">
                {fieldErrors.password}
              </p>
            )}
          </div>

          <button
            className="admin-button admin-button--primary admin-login__submit"
            disabled={isBusy}
            type="submit"
          >
            {isBusy ? (
              <>
                <LoaderCircle
                  aria-hidden="true"
                  className="admin-login__busy-icon"
                />
                Verifying…
              </>
            ) : (
              <>
                Sign in
                <ArrowRight
                  aria-hidden="true"
                  className="admin-login__submit-icon"
                />
              </>
            )}
          </button>
        </form>

        <div className="admin-login__footer">
          <Link className="admin-login__return" href="/">
            Return to portfolio
          </Link>
        </div>
      </section>
    </main>
  );
}
