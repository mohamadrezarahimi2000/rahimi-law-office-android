import React from "react";
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View, StyleSheet } from "react-native";

const C = { navy: "#14243A", gold: "#B99A61", bg: "#F4F6F9", ink: "#182536", muted: "#718096", line: "#E4E9EF", green: "#16845B" };
const PLANS = [
  { id: "vakiltime_monthly", title: "اشتراک یک‌ماهه", price: "۸۰٬۰۰۰ تومان", note: "۳۰ روز دسترسی؛ تمدید با خرید مجدد" },
  { id: "vakiltime_quarterly", title: "اشتراک سه‌ماهه", price: "۱۵۰٬۰۰۰ تومان", note: "۹۰ روز دسترسی؛ تمدید با خرید مجدد", featured: true },
  { id: "vakiltime_yearly", title: "اشتراک یک‌ساله", price: "۳۹۰٬۰۰۰ تومان", note: "۳۶۵ روز دسترسی؛ تمدید با خرید مجدد" },
];

export default function SubscriptionScreen({ user, entitlement, loading, busy, error, onRefresh, onBuy, onRestore, onLogout, locked = false }) {
  const active = entitlement?.active;
  const unknown = !loading && !entitlement;
  const planLabel = ({monthly:"اشتراک یک‌ماهه",quarterly:"اشتراک سه‌ماهه",yearly:"اشتراک یک‌ساله",lifetime:"اشتراک دائمی خریداری‌شده قبلی"})[entitlement?.plan] || entitlement?.plan || "اشتراک خریداری‌شده";
  return (
    <ScrollView contentContainerStyle={styles.wrap}>
      <View style={styles.hero}>
        <Text style={styles.kicker}>VAKIL TIME</Text>
        <Text style={styles.title}>مدیریت اشتراک</Text>
        <Text style={styles.sub}>حساب: {user?.email || user?.name || "کاربر"}</Text>
      </View>
      <View style={styles.status}>
        {loading ? <ActivityIndicator color={C.navy}/> : <>
          <Text style={styles.statusTitle}>{unknown ? "وضعیت اشتراک قابل بررسی نیست" : active ? "اشتراک فعال است" : "اشتراک فعال ندارید"}</Text>
          <Text style={styles.statusText}>{unknown ? "تا زمان دریافت پاسخ معتبر از سرور، وضعیت اشتراک تأییدشده نیست." : entitlement?.permanent ? "دسترسی دائمی خرید قبلی همچنان معتبر است." : entitlement?.entitlement === "trial" ? "پلن رایگان ۳۰روزه؛ فقط یک‌بار برای هر حساب کاربری" : entitlement?.entitlement === "paid" ? planLabel : "برای ادامه استفاده، یکی از پلن‌ها را خریداری کنید."}</Text>
          {!!entitlement?.expiresAt && <Text style={styles.statusText}>پایان اعتبار: {new Date(entitlement.expiresAt).toLocaleDateString("fa-IR")}</Text>}
          {entitlement?.permanent && <Text style={styles.permanent}>دسترسی دائمی</Text>}
        </>}
        <TouchableOpacity onPress={onRefresh} style={styles.refresh}><Text style={styles.refreshText}>بررسی مجدد وضعیت</Text></TouchableOpacity>
        <TouchableOpacity onPress={onRestore} style={styles.refresh}><Text style={styles.refreshText}>بازیابی خریدهای قبلی کافه‌بازار</Text></TouchableOpacity>
      </View>
      <Text style={styles.sectionTitle}>پلن رایگان</Text>
      <View style={styles.plan}>
        <Text style={styles.planTitle}>۳۰ روز دسترسی رایگان</Text>
        <Text style={styles.note}>۳۰ روز از زمان ثبت‌نام؛ فقط یک‌بار برای هر حساب کاربری و یک دستگاه. با تغییر دستگاه یا ایجاد حساب دیگر روی همان دستگاه، دوره رایگان مجدداً فعال نمی‌شود.</Text>
      </View>
      <Text style={styles.purchaseNotice}>هر سه پلن پولی از ابتدای استفاده قابل مشاهده‌اند. دوره رایگان ۳۰روزه فقط یک‌بار برای هر حساب کاربری فعال می‌شود و زمان باقی‌مانده پس از ورود مجدد حفظ خواهد شد. پلن یک‌ساله با خرید و تأیید پرداخت، ۳۶۵ روز فعال خواهد شد.</Text>
      <Text style={styles.sectionTitle}>پلن‌های اشتراک</Text>
      {PLANS.map(plan => <View key={plan.id} style={[styles.plan, plan.featured && styles.featured]}>
        <View style={styles.planHeader}><Text style={styles.planTitle}>{plan.title}</Text>{plan.featured && <Text style={styles.recommended}>پیشنهاد ویژه</Text>}</View>
        <Text style={styles.price}>{plan.price}</Text>
        <Text style={styles.note}>{plan.note}</Text>
        <TouchableOpacity disabled={busy || loading || !entitlement || entitlement?.permanent || plan.unavailable} onPress={() => onBuy(plan.id)} style={[styles.buy, (busy || loading || !entitlement || entitlement?.permanent || plan.unavailable) && { opacity: 0.55 }]}>
          {busy ? <ActivityIndicator color="#fff"/> : <Text style={styles.buyText}>{"خرید از کافه‌بازار"}</Text>}
        </TouchableOpacity>
      </View>)}
      {!!error && <Text style={styles.error}>{error}</Text>}
      <Text style={styles.disclaimer}>تأیید پرداخت و فعال‌سازی اشتراک در سرور انجام می‌شود. برای فعال‌سازی خرید، شناسه و قیمت هر محصول باید در پنل کافه‌بازار دقیقاً مطابق همین پلن ثبت شده باشد.</Text>
      <TouchableOpacity onPress={onLogout} style={styles.logout}><Text style={styles.logoutText}>بازگشت به برنامه</Text></TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 16, paddingBottom: 32 },
  hero: { backgroundColor: C.navy, borderRadius: 17, padding: 20, marginBottom: 14 },
  kicker: { color: C.gold, fontSize: 11, fontWeight: "800" },
  title: { color: "#fff", fontSize: 23, fontWeight: "900", marginTop: 7 },
  sub: { color: "#DCE4ED", fontSize: 12, marginTop: 8 },
  status: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 15, marginBottom: 18, alignItems: "center" },
  statusTitle: { color: C.navy, fontSize: 17, fontWeight: "900" },
  statusText: { color: C.muted, fontSize: 12, marginTop: 6, textAlign: "center" },
  permanent: { color: C.green, fontWeight: "900", marginTop: 6 },
  refresh: { padding: 9, marginTop: 8 },
  refreshText: { color: C.navy, fontWeight: "800", fontSize: 12 },
  purchaseNotice: { color: C.navy, backgroundColor: "#E8EEF5", borderRadius: 10, padding: 12, marginBottom: 12, fontSize: 12, lineHeight: 20, textAlign: "right" },
  sectionTitle: { color: C.navy, fontWeight: "900", fontSize: 17, marginBottom: 10 },
  plan: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 15, marginBottom: 12 },
  featured: { borderColor: C.gold, borderWidth: 2 },
  planHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  planTitle: { color: C.navy, fontSize: 15, fontWeight: "900" },
  recommended: { color: "#8C6B34", fontSize: 10, fontWeight: "800" },
  price: { color: C.navy, fontSize: 23, fontWeight: "900", marginTop: 12 },
  note: { color: C.muted, fontSize: 11, marginTop: 4 },
  buy: { backgroundColor: C.navy, borderRadius: 9, padding: 12, alignItems: "center", marginTop: 13 },
  buyText: { color: "#fff", fontWeight: "800", fontSize: 12 },
  error: { color: "#B54747", textAlign: "center", fontSize: 12, marginVertical: 8 },
  disclaimer: { color: C.muted, fontSize: 11, lineHeight: 18, textAlign: "center", marginVertical: 14 },
  logout: { padding: 12, alignItems: "center" },
  logoutText: { color: "#B54747", fontWeight: "800" },
});
