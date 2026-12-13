import React, { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Text, TextInput, TouchableOpacity, View, StyleSheet } from "react-native";
import { appwriteAccount, ID } from "./services/appwrite";

const C = { navy: "#14243A", gold: "#B99A61", bg: "#F4F6F9", ink: "#182536", muted: "#718096", line: "#E4E9EF" };

function toEnglishDigits(value) {
  return String(value || "").replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
}
function normalizePhone(value) {
  let phone = toEnglishDigits(value).replace(/[\s()-]/g, "");
  if (phone.startsWith("00")) phone = "+" + phone.slice(2);
  if (phone.startsWith("09") && phone.length === 11) phone = "+98" + phone.slice(1);
  else if (phone.startsWith("9") && phone.length === 10) phone = "+98" + phone;
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) throw new Error("شماره همراه را با کد کشور وارد کنید؛ برای ایران مانند ۰۹۱۲۱۲۳۴۵۶۷.");
  return phone;
}

export default function AuthScreen({ onAuthenticated }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const sendCode = async () => {
    setError("");
    let normalized;
    try { normalized = normalizePhone(phone); }
    catch (e) { setError(e.message); return; }
    setBusy(true);
    try {
      const token = await appwriteAccount.createPhoneToken({ userId: ID.unique(), phone: normalized });
      setPending({ userId: token.userId, phone: normalized });
      setCode("");
    } catch (e) {
      setError(e?.message || "ارسال پیامک انجام نشد. تنظیمات پیامک سرویس احراز هویت باید بررسی شود.");
    } finally { setBusy(false); }
  };

  const verifyCode = async () => {
    setError("");
    const secret = toEnglishDigits(code).trim();
    if (!pending) return setError("ابتدا کد پیامکی را درخواست کنید.");
    if (!/^\d{4,10}$/.test(secret)) return setError("کد پیامکی را به‌درستی وارد کنید.");
    setBusy(true);
    try {
      await appwriteAccount.createSession({ userId: pending.userId, secret });
      let user = await appwriteAccount.get();
      if (name.trim() && !user.name) {
        try { await appwriteAccount.updateName({ name: name.trim() }); user = await appwriteAccount.get(); } catch (_) {}
      }
      await onAuthenticated(user);
    } catch (e) {
      setError(e?.message || "کد تأیید نامعتبر است یا اعتبار آن پایان یافته است.");
    } finally { setBusy(false); }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.safe}>
      <View style={styles.card}>
        <View style={styles.brandMark}><Text style={styles.markText}>⏱</Text></View>
        <Text style={styles.title}>وکیل تایم</Text>
        <Text style={styles.subtitle}>ورود و ایجاد حساب با تأیید شماره همراه</Text>
        {!pending ? (
          <>
            <TextInput value={name} onChangeText={setName} placeholder="نام و نام خانوادگی (برای حساب جدید)" style={styles.input} textAlign="right"/>
            <TextInput value={phone} onChangeText={setPhone} placeholder="شماره همراه؛ مثال ۰۹۱۲۱۲۳۴۵۶۷" keyboardType="phone-pad" style={styles.input} textAlign="right"/>
            {!!error && <Text style={styles.error}>{error}</Text>}
            <TouchableOpacity disabled={busy} onPress={sendCode} style={[styles.button, busy && { opacity: 0.6 }]}>
              {busy ? <ActivityIndicator color="#fff"/> : <Text style={styles.buttonText}>ارسال کد تأیید پیامکی</Text>}
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Text style={styles.info}>کد تأیید برای شماره {pending.phone} ارسال شد.</Text>
            <TextInput value={code} onChangeText={setCode} placeholder="کد پیامکی" keyboardType="number-pad" maxLength={10} style={styles.input} textAlign="center"/>
            {!!error && <Text style={styles.error}>{error}</Text>}
            <TouchableOpacity disabled={busy} onPress={verifyCode} style={[styles.button, busy && { opacity: 0.6 }]}>
              {busy ? <ActivityIndicator color="#fff"/> : <Text style={styles.buttonText}>تأیید کد و ورود</Text>}
            </TouchableOpacity>
            <TouchableOpacity disabled={busy} onPress={() => { setPending(null); setCode(""); setError(""); }} style={styles.secondary}>
              <Text style={styles.secondaryText}>اصلاح شماره همراه</Text>
            </TouchableOpacity>
          </>
        )}
        <Text style={styles.foot}>کد تأیید از طریق سرویس پیامکی Appwrite ارسال می‌شود و پس از تأیید، وضعیت دستگاه و اشتراک بررسی خواهد شد.</Text>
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
  info: { color: C.muted, textAlign: "center", marginBottom: 14, lineHeight: 22 },
  error: { color: "#B54747", marginVertical: 8, fontSize: 12, textAlign: "right" },
  foot: { color: C.muted, fontSize: 11, lineHeight: 18, textAlign: "center", marginTop: 16 },
});
