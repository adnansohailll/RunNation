import { useState, useCallback, useEffect } from "react";
import { AuthContext } from "./AuthContextObj.js";

const TOKEN_KEY = "runsdb-token";

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!token);

  useEffect(() => {
    if (!token) return;
    fetch("/api/auth/me", { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => setUser(data.user))
      .catch(() => {
        localStorage.removeItem(TOKEN_KEY);
        setToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, [token]);

  const applySession = useCallback((newToken, newUser) => {
    localStorage.setItem(TOKEN_KEY, newToken);
    setToken(newToken);
    setUser(newUser);
  }, []);

  const login = useCallback(async (email, password, captchaToken) => {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, captchaToken }),
    });
    const data = await res.json();
    if (!res.ok) {
      const err = new Error(data.error || "Login failed");
      err.code = data.code;
      throw err;
    }
    applySession(data.token, data.user);
    return data.user;
  }, [applySession]);

  // Doesn't log the user in — the account can't be used until the
  // activation email is clicked, so there's no session to start yet.
  // Resolves with the server's { message, email } confirmation payload.
  const signup = useCallback(async ({ name, email, phone, password }, captchaToken) => {
    const res = await fetch("/api/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, phone, password, captchaToken }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Signup failed");
    return data;
  }, []);

  const activate = useCallback(async (token) => {
    const res = await fetch("/api/auth/activate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Activation failed");
    applySession(data.token, data.user);
    return data.user;
  }, [applySession]);

  const resendActivation = useCallback(async (email, captchaToken) => {
    const res = await fetch("/api/auth/resend-activation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, captchaToken }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to resend activation email");
    return data.message;
  }, []);

  const forgotPassword = useCallback(async (email, captchaToken) => {
    const res = await fetch("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, captchaToken }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to send the reset link");
    return data.message;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
  }, []);

  // Ends every session for the account, so drop the one in this browser too.
  const resetPassword = useCallback(async (resetToken, password) => {
    const res = await fetch("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: resetToken, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      const err = new Error(data.error || "Failed to reset password");
      err.code = data.code;
      throw err;
    }
    logout();
  }, [logout]);

  return (
    <AuthContext.Provider value={{ token, user, loading, login, signup, activate, resendActivation, forgotPassword, resetPassword, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
