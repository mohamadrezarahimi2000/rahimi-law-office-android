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
    if (!email.trim() || !password) return setError("ایمیل و گذرواژه را تکمیل کنید.");
    if (mode === "register" && !name.trim()) return setError("نام کاربر را وارد کنید.");
    if (password.length < 8) return setError("گذرواژه باید حداقل ۸ نویسه داشته باشد.");
    setBusy(true);
    try {
      if (mode === "register") {
        await appwriteAccount.create({ userId: ID.unique(), email: email.trim().toLowerCase(), password, name: name.trim() });
      }
      await appwriteAccount.createEmailPasswordSession({ email: email.trim().toLowerCase(), password });
      const user = await appwriteAccount.get();
      await onAuthenticated(user);
    } catch (e) {
      setError(e?.message || "ورود به حساب کاربری انجام نشد.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.safe}>
      <View style={styles.card}>
        <View style={styles.brandMark}><Text style={styles.markText}>V</Text></View>
        <Text style={styles.title}>وکیل تایم</Text>
        <Text style={styles.subtitle}>مدیریت امن حساب، دستگاه و اشتراک</Text>
        <View style={styles.tabs}>
          <TouchableOpacity onPress={() => { setMode("login"); setError(""); }} style={[styles.tab, mode === "login" && styles.tabActive]}><Text style={[styles.tabText, mode === "login" && styles.tabTextActive]}>ورود</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => { setMode("register"); setError(""); }} style={[styles.tab, mode === "register" && styles.tabActive]}><Text style={[styles.tabText, mode === "register" && styles.tabTextActive]}>ایجاد حساب</Text></TouchableOpacity>
        </View>
        {mode === "register" && <TextInput value={name} onChangeText={setName} placeholder="نام و نام خانوادگی" style={styles.input} textAlign="right"/>}
        <TextInput value={email} onChangeText={setEmail} placeholder="ایمیل" autoCapitalize="none" keyboardType="email-address" style={styles.input} textAlign="right"/>
        <TextInput value={password} onChangeText={setPassword} placeholder="گذرواژه (حداقل ۸ نویسه)" secureTextEntry style={styles.input} textAlign="right"/>
        {!!error && <Text style={styles.error}>{error}</Text>}
        <TouchableOpacity disabled={busy} onPress={submit} style={[styles.button, busy && { opacity: 0.6 }]}>
          {busy ? <ActivityIndicator color="#fff"/> : <Text style={styles.buttonText}>{mode === "login" ? "ورود به حساب" : "ایجاد حساب و ورود"}</Text>}
        </TouchableOpacity>
        <Text style={styles.foot}>پس از ورود، هویت دستگاه با کلید امن اندروید ثبت و وضعیت اشتراک از سرور بررسی می‌شود.</Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg, justifyContent: "center", padding: 20 },
  card: { backgroundColor: "#fff", borderRadius: 20, padding: 22, borderWidth: 1, borderColor: C.line },
  brandMark: { width: 54, height: 54, borderRadius: 15, backgroundColor: C.navy, alignItems: "center", justifyContent: "center", alignSelf: "center", marginBottom: 10 },
  markText: { color: C.gold, fontSize: 28, fontWeight: "900" },
  title: { color: C.navy, fontSize: 25, fontWeight: "900", textAlign: "center" },
  subtitle: { color: C.muted, fontSize: 12, textAlign: "center", marginTop: 6, marginBottom: 20 },
  tabs: { flexDirection: "row", backgroundColor: C.bg, borderRadius: 10, padding: 4, marginBottom: 14 },
  tab: { flex: 1, alignItems: "center", padding: 10, borderRadius: 8 },
  tabActive: { backgroundColor: C.navy },
  tabText: { color: C.navy, fontWeight: "700" },
  tabTextActive: { color: "#fff" },
  input: { borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 13, marginBottom: 10, color: C.ink, backgroundColor: "#fff" },
  button: { backgroundColor: C.navy, borderRadius: 10, padding: 14, alignItems: "center", marginTop: 4 },
  buttonText: { color: "#fff", fontWeight: "800" },
  error: { color: "#B54747", marginVertical: 8, fontSize: 12, textAlign: "right" },
  foot: { color: C.muted, fontSize: 11, lineHeight: 18, textAlign: "center", marginTop: 16 },
});
