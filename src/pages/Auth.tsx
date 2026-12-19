import { useState, type FormEvent, type ReactNode } from "react";
import { Navigate, useNavigate } from "react-router";
import styles from "./Auth.module.css";
import GoogleIcon from "../components/icons/GoogleIcon";
import AppleIcon from "../components/icons/AppleIcon";
import useAuth from "../auth/useAuth";

const OAuthButton = ({
  icon,
  text,
  onClick,
  disabled,
}: {
  icon: ReactNode;
  text: string;
  onClick: () => void;
  disabled: boolean;
}) => {
  return (
    <button
      type="button"
      className={styles.oauthButton}
      onClick={onClick}
      disabled={disabled}
    >
      <div className={styles.oauthIcon}>{icon}</div>
      <p className={styles.oauthButtonText}>{text}</p>
    </button>
  );
};

const EyeIcon = ({ off }: { off: boolean }) => (
  <svg
    className={styles.passwordToggleIcon}
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    {off ? (
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 19c-6.5 0-10-7-10-7a18.5 18.5 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 5c6.5 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24M1 1l22 22" />
    ) : (
      <>
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
        <circle cx="12" cy="12" r="3" />
      </>
    )}
  </svg>
);

const Auth = () => {
  const { user, configured, signInWithPassword, signUp, signInWithOAuth } =
    useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to="/game" replace />;

  const isSignup = mode === "signup";
  const disabled = submitting || !configured;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);

    if (isSignup) {
      const result = await signUp(email, password);
      if (result.error) {
        setError(result.error);
      } else if (result.needsConfirmation) {
        setNotice("Check your email to confirm your account, then log in.");
        setMode("login");
      } else {
        navigate("/game");
      }
    } else {
      const result = await signInWithPassword(email, password);
      if (result.error) setError(result.error);
      else navigate("/game");
    }
    setSubmitting(false);
  };

  const handleOAuth = async (provider: "google" | "apple") => {
    setError(null);
    setNotice(null);
    const result = await signInWithOAuth(provider);
    if (result.error) setError(result.error);
  };

  return (
    <div className={styles.container}>
      <main>
        <div className={styles.header}>
          <h1 className={styles.title}>Tally</h1>
          <p className={styles.description}>
            Log in or create an account to get started.
          </p>
        </div>
        <form className={styles.formContainer} onSubmit={handleSubmit}>
          <label htmlFor="email" className={styles.label}>
            Email address
          </label>
          <input
            id="email"
            type="email"
            placeholder="Email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <label htmlFor="password" className={styles.label}>
            Password
          </label>
          <div className={styles.passwordField}>
            <input
              id="password"
              className={styles.passwordInput}
              type={showPassword ? "text" : "password"}
              placeholder="Password"
              autoComplete={isSignup ? "new-password" : "current-password"}
              required
              minLength={6}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <button
              type="button"
              className={styles.passwordToggle}
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
            >
              <EyeIcon off={showPassword} />
            </button>
          </div>
          {!configured && (
            <p className={`${styles.message} ${styles.error}`} role="alert">
              Sign-in isn't available right now.
            </p>
          )}
          {error && (
            <p className={`${styles.message} ${styles.error}`} role="alert">
              {error}
            </p>
          )}
          {notice && <p className={`${styles.message} ${styles.notice}`}>{notice}</p>}
          <button
            className={`${styles.button} ${styles.buttonFilled}`}
            type="submit"
            disabled={disabled}
          >
            {isSignup ? "Create account" : "Login"}
          </button>
          <button
            type="button"
            className={styles.modeSwitch}
            onClick={() => {
              setMode(isSignup ? "login" : "signup");
              setError(null);
              setNotice(null);
            }}
          >
            {isSignup
              ? "Already have an account? Log in"
              : "New to Tally? Create an account"}
          </button>
        </form>
        <div className={styles.separator}>
          <hr />
          <p className={styles.separatorText}>or</p>
          <hr />
        </div>
        <div className={styles.oauthButtons}>
          <OAuthButton
            icon={<GoogleIcon />}
            text="Continue with Google"
            onClick={() => handleOAuth("google")}
            disabled={!configured}
          />
          <OAuthButton
            icon={<AppleIcon />}
            text="Continue with Apple"
            onClick={() => handleOAuth("apple")}
            disabled={!configured}
          />
        </div>
        <p className={styles.terms}>
          By continuing, you agree to the Terms of Sale, Terms of Service, and
          Privacy Policy.
        </p>
      </main>
    </div>
  );
};

export default Auth;
