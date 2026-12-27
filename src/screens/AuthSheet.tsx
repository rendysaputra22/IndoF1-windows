import React, { useState } from "react";
import { AuthProvidersResponse, F1_TEAMS_LIST } from "../lib/types";
import {
  GlassSecondaryButton,
  GlassSegmentTabBar,
  PrimaryActionButton,
} from "../components/LiquidGlass";

interface AuthSheetProps {
  savedLoginIdentifier: string;
  authLoading: boolean;
  authProviders: AuthProvidersResponse;
  onLogin: (identifier: string, password: string) => void;
  onRegister: (username: string, email: string, password: string, team: string) => void;
  onGoogleLogin: () => Promise<boolean>;
  onGoogleCompleteCode: (code: string) => void;
  onRequestOtp: (email: string) => Promise<string | null>;
  onVerifyOtp: (email: string, code: string) => void;
  onForgotPassword: (email: string) => Promise<string | null>;
  onResetPassword: (email: string, code: string, newPassword: string) => void;
}

export const AuthSheetContent: React.FC<AuthSheetProps> = ({
  savedLoginIdentifier,
  authLoading,
  authProviders,
  onLogin,
  onRegister,
  onGoogleLogin,
  onGoogleCompleteCode,
  onRequestOtp,
  onVerifyOtp,
  onForgotPassword,
  onResetPassword,
}) => {
  const [mode, setMode] = useState(0);
  const [identifier, setIdentifier] = useState(savedLoginIdentifier || "");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState(
    savedLoginIdentifier.includes("@") ? savedLoginIdentifier : ""
  );
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [selectedTeam, setSelectedTeam] = useState("ferrari");
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [googlePending, setGooglePending] = useState(false);
  const [showManualGoogleCode, setShowManualGoogleCode] = useState(false);
  const [googleCode, setGoogleCode] = useState("");

  return (
    <div style={{ padding: "10px 18px 28px", display: "flex", flexDirection: "column", gap: 12 }}>
      <div>
        <div
          className="font-mono-tech"
          style={{ fontSize: 10, fontWeight: 700, letterSpacing: "1px", color: "#FF241E" }}
        >
          AKUN INDOF1
        </div>
        <div className="font-display" style={{ fontSize: 20, fontWeight: 700, color: "#F4F4F5" }}>
          {mode === 0
            ? "Masuk ke Paddock"
            : mode === 1
              ? "Buat Akun Baru"
              : mode === 2
                ? "Masuk dengan Kode OTP"
                : "Atur Ulang Password"}
        </div>
      </div>

      <GlassSegmentTabBar
        tabs={["Masuk", "Daftar", "OTP", "Reset"]}
        selectedIndex={mode}
        onSelect={(m) => {
          setMode(m);
          setInfoNotice(null);
          setGooglePending(false);
        }}
      />

      {authProviders.google !== false && (mode === 0 || mode === 1) && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <button
            type="button"
            disabled={authLoading}
            onClick={async () => {
              const started = await onGoogleLogin();
              if (started) setGooglePending(true);
            }}
            className="tactile"
            style={{
              width: "100%",
              height: 46,
              borderRadius: 8,
              background: "#F5F5F5",
              color: "#0A0A0D",
              fontWeight: 600,
              fontSize: 14,
            }}
          >
            Lanjutkan dengan Google
          </button>

          {googlePending && (
            <div
              style={{
                borderRadius: 8,
                background: "#101216",
                border: "1px solid rgba(200,172,120,0.3)",
                padding: 12,
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span
                  className="animate-spin-fast"
                  style={{
                    width: 14,
                    height: 14,
                    border: "2px solid rgba(255,255,255,0.18)",
                    borderTopColor: "#C8AC78",
                    borderRadius: "50%",
                    flexShrink: 0,
                  }}
                />
                <span style={{ fontSize: 12.5, fontWeight: 600, color: "#F4F4F5" }}>
                  Menunggu login Google dari browser...
                </span>
              </div>
              <div style={{ fontSize: 12, lineHeight: "17px", color: "#A4A6B0" }}>
                Pilih akun Google Anda di browser. Setelah selesai, aplikasi IndoF1 akan terbuka dan masuk secara otomatis (klik <b>Open IndoF1</b> jika browser meminta izin).
              </div>
              <button
                type="button"
                onClick={() => setShowManualGoogleCode((v) => !v)}
                style={{
                  alignSelf: "flex-start",
                  background: "transparent",
                  color: "#C8AC78",
                  fontSize: 11.5,
                  fontWeight: 600,
                  padding: 0,
                  textDecoration: "underline",
                }}
              >
                {showManualGoogleCode
                  ? "Sembunyikan input kode manual"
                  : "Tidak teralihkan otomatis? Tempel kode manual"}
              </button>

              {showManualGoogleCode && (
                <>
                  <input
                    className="indof1-input red-focus"
                    value={googleCode}
                    onChange={(e) => setGoogleCode(e.target.value)}
                    placeholder="Tempel kode Google atau URL indof1://..."
                  />
                  <PrimaryActionButton
                    text="Selesaikan Login Google"
                    loading={authLoading}
                    fullWidth
                    onClick={() => {
                      const raw = googleCode.trim();
                      const match = raw.match(/code=([A-Za-z0-9._-]+)/);
                      const extracted = match ? match[1] : raw;
                      if (extracted) onGoogleCompleteCode(extracted);
                    }}
                  />
                </>
              )}
            </div>
          )}
        </div>
      )}

      {infoNotice && (
        <div style={{ fontSize: 12.5, color: "#22C55E" }}>{infoNotice}</div>
      )}

      {mode === 0 && (
        <>
          <input
            className="indof1-input red-focus"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="Email atau Username"
          />
          <input
            className="indof1-input red-focus"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && onLogin(identifier.trim(), password)}
            placeholder="Password"
          />
          <PrimaryActionButton
            text="Masuk"
            loading={authLoading}
            fullWidth
            onClick={() => onLogin(identifier.trim(), password)}
          />
        </>
      )}

      {mode === 1 && (
        <>
          <input
            className="indof1-input red-focus"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Username"
          />
          <input
            className="indof1-input red-focus"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
          />
          <input
            className="indof1-input red-focus"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (min. 8 karakter)"
          />
          <div className="font-mono-tech" style={{ fontSize: 10, fontWeight: 700, color: "#888A94" }}>
            TIM FAVORIT F1
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {F1_TEAMS_LIST.map((team) => {
              const active = selectedTeam === team.key;
              return (
                <button
                  key={team.key}
                  type="button"
                  onClick={() => setSelectedTeam(team.key)}
                  className="tactile font-mono-tech"
                  style={{
                    borderRadius: 6,
                    padding: "7px 10px",
                    background: active ? `${team.colorHex}47` : "#101216",
                    border: `1px solid ${active ? team.colorHex : "rgba(255,255,255,0.08)"}`,
                    fontSize: 11,
                    fontWeight: 700,
                    color: active ? "#FFFFFF" : "#A4A6B0",
                  }}
                >
                  {team.shortCode}
                </button>
              );
            })}
          </div>
          <PrimaryActionButton
            text="Daftar Akun"
            loading={authLoading}
            fullWidth
            onClick={() => onRegister(username.trim(), email.trim(), password, selectedTeam)}
          />
        </>
      )}

      {mode === 2 && (
        <>
          <input
            className="indof1-input red-focus"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email Terdaftar"
          />
          <GlassSecondaryButton
            text="Kirim Kode OTP 6 Digit"
            fullWidth
            onClick={async () => {
              const msg = await onRequestOtp(email.trim());
              if (msg) setInfoNotice(msg);
            }}
          />
          <input
            className="indof1-input red-focus"
            value={otpCode}
            onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="Kode OTP 6 Digit"
          />
          <PrimaryActionButton
            text="Verifikasi & Masuk"
            loading={authLoading}
            fullWidth
            onClick={() => onVerifyOtp(email.trim(), otpCode.trim())}
          />
        </>
      )}

      {mode === 3 && (
        <>
          <input
            className="indof1-input red-focus"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email Akun"
          />
          <GlassSecondaryButton
            text="Kirim OTP Reset Password"
            fullWidth
            onClick={async () => {
              const msg = await onForgotPassword(email.trim());
              if (msg) setInfoNotice(msg);
            }}
          />
          <input
            className="indof1-input red-focus"
            value={otpCode}
            onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="Kode OTP"
          />
          <input
            className="indof1-input red-focus"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password Baru"
          />
          <PrimaryActionButton
            text="Simpan Password Baru"
            loading={authLoading}
            fullWidth
            onClick={() => onResetPassword(email.trim(), otpCode.trim(), password)}
          />
        </>
      )}
    </div>
  );
};
