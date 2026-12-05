/* auth.jsx — sign up / log in / password reset screen */

import React from 'react';
import {
  lwCreateProfile, lwLogin, lwLogout, lwRegister, lwResetPassword, lwSignInWithGoogle,
} from './firebase.js';
import { Ic } from './components/icons.jsx';

function lwAuthErrorMessage(err) {
  if (err && err.code === 'lw/username-taken') return err.message;
  switch (err && err.code) {
    case 'auth/email-already-in-use': return 'This email is already registered.';
    case 'auth/weak-password': return 'The password is too short (at least 6 characters).';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential': return 'Wrong username/email or password.';
    case 'auth/invalid-email': return 'Invalid email.';
    case 'auth/too-many-requests': return 'Too many attempts. Try again later.';
    case 'auth/account-exists-with-different-credential':
      return 'This email already has a password account. Sign in with your password, then link Google in Profile.';
    case 'auth/operation-not-allowed': return 'Google sign-in is not enabled for this app yet.';
    case 'auth/unauthorized-domain': return 'Google sign-in is not allowed on this domain yet (Firebase → Authorized domains).';
    case 'auth/popup-blocked': return 'The browser blocked the Google window. Allow pop-ups and try again.';
    default: return 'Something went wrong. Try again.';
  }
}

const LW_USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;
const LW_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function AuthView() {
  const [mode, setMode] = React.useState('login'); // 'login' | 'register' | 'reset'
  const [username, setUsername] = React.useState(''); // username or email on the login screen
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [password2, setPassword2] = React.useState('');
  const [error, setError] = React.useState('');
  const [info, setInfo] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const validate = () => {
    if (mode === 'reset') {
      if (!LW_EMAIL_RE.test(email.trim())) return 'Enter the email you registered with.';
      return '';
    }
    if (mode === 'register') {
      if (!LW_USERNAME_RE.test(username.trim())) {
        return 'Username: 3–20 characters, Latin letters, digits and "_".';
      }
      if (!LW_EMAIL_RE.test(email.trim())) return 'Enter a valid email — you need it to reset your password.';
    } else if (!username.trim()) {
      return 'Enter your username or email.';
    }
    if (password.length < 6) return 'The password must be at least 6 characters.';
    if (mode === 'register' && password !== password2) return "Passwords don't match.";
    return '';
  };

  const submit = async (e) => {
    e.preventDefault();
    const validationError = validate();
    if (validationError) { setError(validationError); return; }
    setBusy(true);
    setError('');
    setInfo('');
    try {
      if (mode === 'register') {
        await lwRegister(username, email, password);
        /* onAuthStateChanged in App picks up the signed-in user from here */
      } else if (mode === 'reset') {
        await lwResetPassword(email);
        setInfo('A password reset link has been sent to ' + email.trim() + '.');
        setBusy(false);
      } else {
        await lwLogin(username, password);
        /* onAuthStateChanged in App picks up the signed-in user from here */
      }
    } catch (err) {
      if (mode === 'reset' && err && err.code === 'auth/user-not-found') {
        setError('No account with this email.');
      } else {
        setError(lwAuthErrorMessage(err));
      }
      setBusy(false);
    }
  };

  const google = async () => {
    setBusy(true);
    setError('');
    setInfo('');
    try {
      await lwSignInWithGoogle();
      /* App takes over: existing profile -> the app, new Google user -> pick a username */
    } catch (err) {
      const code = err && err.code;
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') setError(lwAuthErrorMessage(err));
      setBusy(false);
    }
  };

  const switchMode = (m) => {
    setMode(m);
    setError('');
    setInfo('');
    setPassword('');
    setPassword2('');
  };

  const title = mode === 'login' ? 'Welcome back' : mode === 'register' ? 'Create account' : 'Reset password';
  const sub = mode === 'login' ? 'Sign in to keep learning your words.'
    : mode === 'register' ? 'Create an account to get started.'
    : 'Enter your email and we’ll send a link to reset your password.';

  return (
    <div className="lang-select">
      <div className="lang-select-card auth-card">
        <div className="auth-brand">
          <span className="drawer-logo"><Ic.Library /></span>
          <span className="brand-name">Lexicon</span>
        </div>
        <p className="lang-select-title">{title}</p>
        <p className="lang-select-sub">{sub}</p>
        {mode !== 'reset' && (
          <>
            <button type="button" className="btn btn-google lg" onClick={google} disabled={busy}>
              <Ic.Google width="20" height="20" /> Continue with Google
            </button>
            <div className="or-sep"><span>or</span></div>
          </>
        )}
        <form className="form" onSubmit={submit}>
          {mode !== 'reset' && (
            <label className="field">
              <span className="field-label">{mode === 'login' ? 'Username or email' : 'Username'}</span>
              <input className="input" value={username} autoFocus autoComplete="username"
                placeholder="e.g. anton_92"
                onChange={(e) => setUsername(e.target.value)} />
            </label>
          )}
          {mode !== 'login' && (
            <label className="field">
              <span className="field-label">Email</span>
              <input className="input" type="email" value={email} autoFocus={mode === 'reset'}
                autoComplete="email" placeholder="you@example.com"
                onChange={(e) => setEmail(e.target.value)} />
            </label>
          )}
          {mode !== 'reset' && (
            <label className="field">
              <span className="field-label">Password</span>
              <input className="input" type="password" value={password}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                placeholder="at least 6 characters"
                onChange={(e) => setPassword(e.target.value)} />
            </label>
          )}
          {mode === 'register' && (
            <label className="field">
              <span className="field-label">Repeat password</span>
              <input className="input" type="password" value={password2} autoComplete="new-password"
                onChange={(e) => setPassword2(e.target.value)} />
            </label>
          )}
          {error && <p className="field-hint" style={{ color: 'var(--error)' }}>{error}</p>}
          {info && <p className="field-hint" style={{ color: 'var(--secondary)' }}>{info}</p>}
          <button className="btn btn-primary lg" type="submit" disabled={busy}>
            {busy ? 'Please wait…' : (mode === 'login' ? 'Sign in' : mode === 'register' ? 'Sign up' : 'Send link')}
          </button>
        </form>
        {mode === 'login' && (
          <p className="lang-select-sub" style={{ marginTop: 14 }}>
            <button type="button" className="btn btn-ghost sm" onClick={() => switchMode('reset')}>
              Forgot password?
            </button>
          </p>
        )}
        <p className="lang-select-sub" style={{ marginTop: mode === 'login' ? 6 : 18 }}>
          {mode === 'login' ? 'No account? ' : 'Already have an account? '}
          <button type="button" className="btn btn-ghost sm" onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}>
            {mode === 'login' ? 'Sign up' : 'Sign in'}
          </button>
        </p>
      </div>
    </div>
  );
}

/* First Google sign-in: the account exists in Firebase Auth but has no profile
   yet, so the user picks a username (suggested from their email). */
function ChooseUsernameView({ email }) {
  const suggestion = ((email || '').split('@')[0] || '').replace(/[^a-zA-Z0-9_]/g, '').slice(0, 20);
  const [username, setUsername] = React.useState(suggestion.length >= 3 ? suggestion : '');
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!LW_USERNAME_RE.test(username.trim())) {
      setError('Username: 3–20 characters, Latin letters, digits and "_".');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await lwCreateProfile(username);
      /* the profile snapshot in App moves on to the language picker */
    } catch (err) {
      setError(err && err.code === 'lw/username-taken' ? err.message
        : err && err.code === 'permission-denied' ? 'This username is taken.' : lwAuthErrorMessage(err));
      setBusy(false);
    }
  };

  return (
    <div className="lang-select">
      <div className="lang-select-card auth-card">
        <div className="auth-brand">
          <span className="drawer-logo"><Ic.Library /></span>
          <span className="brand-name">Lexicon</span>
        </div>
        <p className="lang-select-title">Pick a username</p>
        <p className="lang-select-sub">Signed in as {email}. Your username is how others see you.</p>
        <form className="form" onSubmit={submit}>
          <label className="field">
            <span className="field-label">Username</span>
            <input className="input" value={username} autoFocus autoComplete="username"
              placeholder="e.g. anton_92" onChange={(e) => setUsername(e.target.value)} />
          </label>
          {error && <p className="field-hint" style={{ color: 'var(--error)' }}>{error}</p>}
          <button className="btn btn-primary lg" type="submit" disabled={busy}>{busy ? 'Please wait…' : 'Continue'}</button>
        </form>
        <p className="lang-select-sub" style={{ marginTop: 14 }}>
          <button type="button" className="btn btn-ghost sm" onClick={() => lwLogout()}>Use another account</button>
        </p>
      </div>
    </div>
  );
}

export {
  AuthView, ChooseUsernameView,
};

/* Console API: scripts/*.mjs and books run in the browser console and call these as window.lwX. */
Object.assign(window, { AuthView, ChooseUsernameView });
