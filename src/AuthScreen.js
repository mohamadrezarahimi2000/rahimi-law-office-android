import React, { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Text, TextInput, TouchableOpacity, View, StyleSheet } from "react-native";
import { appwriteAccount, ID } from "./services/appwrite";

const C = { navy: "#14243A", gold: "#B99A61", bg: "#F4F6F9", ink: "#182536", muted: "#718096", line: "#E4E9EF" };

export default function AuthScreen({ onAuthenticated }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [tokenUserId, setTokenUserId] = useState("");
  const [step, setStep] = useState("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const sendCode = async () => {
    setError("");
    setNotice("");
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(normalizedEmail)) {
      setError("نشانی ایمیل را به‌درستی وارد کنید.");
      return;
    }

    setBusy(true);
    try {
      const token = await appwriteAccount.createEmailToken({
        userId: ID.unique(),
        email: normalizedEmail,
        phrase: false,
      });
      const nextTokenUserId = token?.userId || token?.$id;
      if (!nextTokenUserId) throw new Error("پاسخ سرویس ایمیل معتبر نیست.");
      setTokenUserId(nextTokenUserId);
      setEmail(normalizedEmail);
      setCode("");
      setStep("code");
      setNotice("کد ۶ رقمی به ایمیل شما ارسال شد. کد تا ۱۵ دقیقه معتبر است.");
    } catch (e) {
      const message = String(e?.message || "");
      console.warn("[VakilTime Email OTP Request]", { code: e?.code ?? null, type: e?.type ?? null, message });
      if (/Cookies used in the same request/i.test(message)) {
        setError("تعارض نشست در سرویس حساب کاربری رخ داد. یک‌بار دیگر تلاش کنید.");
      } else if (Number(e?.code) === 429) {
        setError("تعداد درخواست‌ها زیاد است. کمی بعد دوباره تلاش کنید.");
      } else {
        setError("ارسال کد به ایمیل انجام نشد. نشانی ایمیل و اتصال اینترنت را بررسی کنید.");
      }
    } finally {
      setBusy(false);
    }
  };

  const verifyCode = async () => {
    setError("");
    setNotice("");
    const normalizedCode = code.replace(/\\s/g, "");
    if (!/^\\d{6}$/.test(normalizedCode)) {
      setError("کد ورود باید ۶ رقم باشد.");
      return;
    }
    if (!tokenUserId) {
      setStep("email");
      setError("درخواست ورود منقضی شده است؛ نشانی ایمیل را دوباره وارد کنید.");
      return;
    }

    setBusy(true);
    try {
      await appwriteAccount.createSession({
        userId: tokenUserId,
        secret: normalizedCode,
      });
      const user = await appwriteAccount.get();
      await onAuthenticated(user);
    } catch (e) {
      const message = String(e?.message || "");
      console.warn("[VakilTime Email OTP Verify]", { code: e?.code ?? null, type: e?.type ?? null, message });
      if (/Cookies used in the same request/i.test(message)) {
        setError("تعارض نشست در سرویس حساب کاربری رخ داد. پس از چند لحظه دوباره تلاش کنید.");
      } else if (Number(e?.code) === 401) {
        setError("کد واردشده نادرست یا منقضی شده است. کد ایمیل را دوباره بررسی کنید.");
      } else {
        setError("ورود انجام نشد. کد را بررسی و دوباره تلاش کنید.");
      }
    } finally {
      setBusy(false);
    }
  };

  const changeEmail = () => {
    setStep("email");
    setTokenUserId("");
    setCode("");
    setError("");
    setNotice("");
  };

  const checkExistingSession = async () => {
    setBusy(true);
    setError("");
    try {
      const user = await appwriteAccount.get();
      await onAuthenticated(user);
    } catch (e) {
      const message = String(e?.message || "");
      console.warn("[VakilTime Existing Session Check]", { code: e?.code ?? null, type: e?.type ?? null, message });
      setError(Number(e?.code) === 401
        ? "نشست معتبری پیدا نشد؛ کد ایمیل را دوباره وارد کنید."
        : "بررسی نشست موجود انجام نشد. دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.safe}>
      <View style={styles.card}>
        <View style={styles.brandMark}><Text style={styles.markText}>⏱</Text></View>
        <Text style={styles.title}>وکیل‌تایم</Text>
        <Text style={styles.subtitle}>ورود و ثبت‌نام امن با کد ایمیل</Text>

        {step === "email" ? (
          <>
            <Text style={styles.helper}>نشانی ایمیل خود را وارد کنید؛ کد ورود برای شما ارسال می‌شود.</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="نشانی ایمیل"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="emailAddress"
              autoComplete="email"
              returnKeyType="done"
              editable={!busy}
              onSubmitEditing={sendCode}
              style={styles.input}
              textAlign="left"
            />
            <TouchableOpacity disabled={busy} onPress={sendCode} style={[styles.button, busy && { opacity: 0.6 }]}>
              {busy ? <ActivityIndicator color="#fff"/> : <Text style={styles.buttonText}>ارسال کد ورود به ایمیل</Text>}
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Text style={styles.helper}>کد ۶ رقمی ارسال‌شده به این نشانی را وارد کنید:</Text>
            <Text style={styles.email}>{email}</Text>
            <TextInput
              value={code}
              onChangeText={value => setCode(value.replace(/[^0-9]/g, "").slice(0, 6))}
              placeholder="کد ۶ رقمی"
              keyboardType="number-pad"
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              maxLength={6}
              editable={!busy}
              style={[styles.input, styles.codeInput]}
              textAlign="center"
            />
            <TouchableOpacity disabled={busy} onPress={verifyCode} style={[styles.button, busy && { opacity: 0.6 }]}>
              {busy ? <ActivityIndicator color="#fff"/> : <Text style={styles.buttonText}>تأیید کد و ورود</Text>}
            </TouchableOpacity>
            <TouchableOpacity disabled={busy} onPress={sendCode} style={styles.secondary}>
              <Text style={styles.secondaryText}>ارسال دوباره کد</Text>
            </TouchableOpacity>
            <TouchableOpacity disabled={busy} onPress={changeEmail} style={styles.secondary}>
              <Text style={styles.secondaryText}>تغییر نشانی ایمیل</Text>
            </TouchableOpacity>
          </>
        )}

        {!!notice && <Text style={styles.notice}>{notice}</Text>}
        {!!error && <Text style={styles.error}>{error}</Text>}
        {error.includes("تعارض نشست") && (
          <TouchableOpacity disabled={busy} onPress={checkExistingSession} style={styles.secondary}>
            <Text style={styles.secondaryText}>بررسی نشست موجود</Text>
          </TouchableOpacity>
        )}
        <Text style={styles.foot}>برای ورود به وکیل‌تایم، فقط ایمیل و کد یک‌بارمصرف لازم است؛ رمز عبور و پیامک نیاز نیست.</Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg, justifyContent: "center", padding: 20 },
  card: { backgroundColor: "#fff", borderRadius: 20, padding: 22, borderWidth: 1, borderColor: C.line },
  brandMark: { width: 58, height: 58, borderRadius: 17, backgroundColor: C.navy, alignItems: "center", justifyContent: "center", alignSelf: "center", marginBottom: 10 },
  markText: { color: C.gold, fontSize: 30, fontWeight: "900" },
  title: { color: C.navy, fontSize: 25, fontWeight: "900", textAlign: "center" },
  subtitle: { color: C.muted, fontSize: 12, textAlign: "center", marginTop: 6, marginBottom: 12 },
  helper: { color: C.muted, fontSize: 12, lineHeight: 20, textAlign: "right", marginTop: 8, marginBottom: 10 },
  email: { color: C.navy, fontSize: 14, fontWeight: "800", textAlign: "center", marginBottom: 12 },
  input: { borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 13, marginBottom: 10, color: C.ink, backgroundColor: "#fff" },
  codeInput: { fontSize: 24, letterSpacing: 8, fontWeight: "800" },
  button: { backgroundColor: C.navy, borderRadius: 10, padding: 14, alignItems: "center", marginTop: 4 },
  buttonText: { color: "#fff", fontWeight: "800" },
  secondary: { padding: 10, alignItems: "center" },
  secondaryText: { color: C.navy, fontWeight: "700" },
  notice: { color: "#16845B", marginTop: 10, fontSize: 12, lineHeight: 19, textAlign: "right" },
  error: { color: "#B54747", marginTop: 10, fontSize: 12, lineHeight: 19, textAlign: "right" },
  foot: { color: C.muted, fontSize: 11, lineHeight: 18, textAlign: "center", marginTop: 16 },
});
