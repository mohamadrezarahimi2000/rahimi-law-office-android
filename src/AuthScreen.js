import React, { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Text, TextInput, TouchableOpacity, View, StyleSheet } from "react-native";
import { appwriteAccount, ID } from "./services/appwrite";

const C = { navy: "#14243A", gold: "#B99A61", bg: "#F4F6F9", ink: "#182536", muted: "#718096", line: "#E4E9EF" };

export default function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setError("");
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError("نشانی ایمیل را به‌درستی وارد کنید.");
      return;
    }
    if (password.length < 8) {
      setError("رمز عبور باید حداقل ۸ نویسه داشته باشد.");
      return;
    }
    if (mode === "register" && !name.trim()) {
      setError("نام و نام خانوادگی را وارد کنید.");
      return;
    }

    setBusy(true);
    let stage = mode === "register" ? "ثبت‌نام حساب" : "ورود به حساب";
    try {
      if (mode === "register") {
        await appwriteAccount.create({
          userId: ID.unique(),
          email: normalizedEmail,
          password,
          name: name.trim(),
        });
      }
      stage = "ایجاد نشست ورود";
      await appwriteAccount.createEmailPasswordSession({
        email: normalizedEmail,
        password,
      });
      stage = "دریافت اطلاعات حساب";
      const user = await appwriteAccount.get();
      stage = "بررسی مجوز حساب و دستگاه";
      await onAuthenticated(user);
    } catch (e) {
      const message = String(e?.message || "");
      console.warn("[VakilTime Auth]", { stage, code: e?.code ?? null, type: e?.type ?? null, message });
      if (mode === "register" && /already exists|user.*exists|409/i.test(message)) {
        setError("این ایمیل قبلاً ثبت شده است؛ از بخش ورود استفاده کنید.");
      } else if (/Cookies used in the same request/i.test(message)) {
        setError("خطای مدیریت نشست در Appwrite رخ داد. مرحله خطا: " + stage + ". برنامه را ببندید و پس از بررسی اتصال، یک‌بار دیگر تلاش کنید.");
      } else if (Number(e?.code) === 401) {
        setError("ایمیل یا رمز عبور صحیح نیست یا نشست معتبر نیست.");
      } else {
        setError(message || (mode === "register" ? "ایجاد حساب انجام نشد." : "ورود به حساب انجام نشد."));
      }
    } finally {
      setBusy(false);
    }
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
        ? "نشست معتبری پیدا نشد؛ ورود را دوباره انجام دهید."
        : message || "بررسی نشست موجود انجام نشد.");
    } finally {
      setBusy(false);
    }
  };

  const switchMode = () => {
    setMode(mode === "login" ? "register" : "login");
    setError("");
    setPassword("");
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.safe}>
      <View style={styles.card}>
        <View style={styles.brandMark}><Text style={styles.markText}>⏱</Text></View>
        <Text style={styles.title}>وکیل‌تایم</Text>
        <Text style={styles.subtitle}>ورود و ثبت‌نام با ایمیل و رمز عبور</Text>
        {mode === "register" && (
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="نام و نام خانوادگی"
            autoCapitalize="words"
            style={styles.input}
            textAlign="right"
          />
        )}
        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder="نشانی ایمیل"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="emailAddress"
          style={styles.input}
          textAlign="left"
        />
        <TextInput
          value={password}
          onChangeText={setPassword}
          placeholder="رمز عبور (حداقل ۸ نویسه)"
          secureTextEntry
          autoCapitalize="none"
          textContentType={mode === "register" ? "newPassword" : "password"}
          style={styles.input}
          textAlign="right"
        />
        {!!error && <Text style={styles.error}>{error}</Text>}
        <TouchableOpacity disabled={busy} onPress={submit} style={[styles.button, busy && { opacity: 0.6 }]}>
          {busy ? <ActivityIndicator color="#fff"/> : <Text style={styles.buttonText}>{mode === "register" ? "ایجاد حساب و ورود" : "ورود به حساب کاربری"}</Text>}
        </TouchableOpacity>
        {error.includes("خطای مدیریت نشست") && <TouchableOpacity disabled={busy} onPress={checkExistingSession} style={styles.secondary}><Text style={styles.secondaryText}>بررسی نشست ایجادشده بدون ورود مجدد</Text></TouchableOpacity>}
        <TouchableOpacity disabled={busy} onPress={switchMode} style={styles.secondary}>
          <Text style={styles.secondaryText}>{mode === "login" ? "حساب کاربری ندارید؟ ثبت‌نام کنید" : "قبلاً حساب ساخته‌اید؟ وارد شوید"}</Text>
        </TouchableOpacity>
        <Text style={styles.foot}>ورود به حساب با ایمیل و رمز عبور انجام می‌شود؛ پیامک برای احراز هویت لازم نیست.</Text>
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
  subtitle: { color: C.muted, fontSize: 12, textAlign: "center", marginTop: 6, marginBottom: 20 },
  input: { borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 13, marginBottom: 10, color: C.ink, backgroundColor: "#fff" },
  button: { backgroundColor: C.navy, borderRadius: 10, padding: 14, alignItems: "center", marginTop: 4 },
  buttonText: { color: "#fff", fontWeight: "800" },
  secondary: { padding: 12, alignItems: "center" },
  secondaryText: { color: C.navy, fontWeight: "700" },
  error: { color: "#B54747", marginVertical: 8, fontSize: 12, textAlign: "right" },
  foot: { color: C.muted, fontSize: 11, lineHeight: 18, textAlign: "center", marginTop: 16 },
});
