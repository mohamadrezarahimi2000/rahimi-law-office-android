import React from "react";
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View, StyleSheet } from "react-native";
const C = { navy: "#14243A", navy2: "#203D5D", gold: "#B99A61", ink: "#182536", muted: "#718096", line: "#E4E9EF", green: "#16845B", red: "#B94C59" };
export default function SubscriptionScreen({ user, entitlement, loading, busy, error, onRefresh, onBuy, onRestore, onLogout, locked = false }) {
 const active=entitlement?.active===true;
 const unknown=!loading&&!entitlement;
 const planLabel=entitlement?.plan==="yearly"?"مجوز یک‌ساله":entitlement?.plan||"مجوز خریداری‌شده";
 return <ScrollView contentContainerStyle={styles.wrap}>
  <View style={styles.hero}><Text style={styles.kicker}>VAKIL TIME</Text><Text style={styles.title}>فعال‌سازی وکیل‌تایم</Text><Text style={styles.sub}>حساب: {user?.email||user?.name||"کاربر"}</Text></View>
  <View style={styles.notice}>
   <Text style={styles.noticeTitle}>اشتراک یک‌ساله؛ دسترسی به تمام امکانات</Text>
   <Text style={styles.noticeText}>با پرداخت هزینه اشتراک یک‌ساله، امکان استفاده از تمام امکانات نرم‌افزار وکیل‌تایم به مدت ۳۶۵ روز از تاریخ فعال‌سازی فراهم می‌شود. این اشتراک دائمی نیست و پس از پایان یک سال، دسترسی به امکانات اشتراکی متوقف خواهد شد. پس از پایان اعتبار، امکان فعال‌سازی مجدد برای یک دوره یک‌ساله با پرداخت هزینه اشتراک وجود دارد.</Text>
  </View>
  <View style={styles.status}>{loading?<ActivityIndicator color={C.navy}/>:<>
   <Text style={styles.statusTitle}>{unknown?"وضعیت خرید قابل بررسی نیست":active?"مجوز فعال است":"برای استفاده، خرید را تکمیل کنید"}</Text>
   <Text style={styles.statusText}>{unknown?"تا دریافت پاسخ معتبر از سرور، دسترسی تأییدشده نیست.":active?planLabel:"پس از تأیید پرداخت کافه‌بازار و سرور، دسترسی یک‌ساله فعال می‌شود."}</Text>
   {!!entitlement?.expiresAt&&<Text style={styles.statusText}>پایان اعتبار: {new Date(entitlement.expiresAt).toLocaleDateString("fa-IR")}</Text>}
  </>}
   <TouchableOpacity onPress={onRefresh} style={styles.refresh}><Text style={styles.refreshText}>بررسی مجدد وضعیت خرید</Text></TouchableOpacity>
   <TouchableOpacity onPress={onRestore} style={styles.refresh}><Text style={styles.refreshText}>بازیابی خرید قبلی</Text></TouchableOpacity>
  </View>
  <View style={styles.product}>
   <View style={styles.productTop}><Text style={styles.eyebrow}>پرداخت یک‌باره</Text><View style={styles.badge}><Text style={styles.badgeText}>۳۶۵ روز</Text></View></View>
   <Text style={styles.productTitle}>مجوز استفاده یک‌ساله</Text>
   <Text style={styles.price}>۳۹۰٬۰۰۰ <Text style={styles.currency}>تومان</Text></Text>
   <View style={styles.rule}/>
   <Text style={styles.benefit}>• اعتبار کامل به مدت یک سال از زمان تأیید خرید</Text>
   <Text style={styles.benefit}>• بدون تمدید خودکار یا برداشت دوره‌ای</Text>
   <Text style={styles.benefit}>• تمدید صرفاً با خرید مجدد در پایان اعتبار</Text>
   <TouchableOpacity disabled={busy||loading||active||locked} onPress={()=>onBuy("vakiltime_yearly")} style={[styles.buy,(busy||loading||active||locked)&&{opacity:0.55}]}>
    {busy?<ActivityIndicator color="#fff"/>:<Text style={styles.buyText}>{active?"مجوز فعال است":locked?"در حال بررسی حساب":"پرداخت ۳۹۰٬۰۰۰ تومان و فعال‌سازی"}</Text>}
   </TouchableOpacity>
  </View>
  {!!error&&<Text style={styles.error}>{error}</Text>}
  <Text style={styles.disclaimer}>مدت اعتبار از زمان تأیید خرید محاسبه می‌شود. مبلغ نهایی در صفحه پرداخت کافه‌بازار نمایش داده خواهد شد. دسترسی فقط پس از تأیید سرور فعال می‌شود.</Text>
  <TouchableOpacity onPress={onLogout} style={styles.logout}><Text style={styles.logoutText}>خروج از حساب</Text></TouchableOpacity>
 </ScrollView>;
}
const styles=StyleSheet.create({
 wrap:{padding:18,paddingBottom:36,flexGrow:1,justifyContent:"center"},
 hero:{backgroundColor:C.navy,borderRadius:22,padding:22,marginBottom:16,borderWidth:1,borderColor:"#315477"},
 kicker:{color:C.gold,fontSize:11,fontWeight:"900",letterSpacing:2},
 title:{color:"#fff",fontSize:24,fontWeight:"900",marginTop:9,textAlign:"right"},
 sub:{color:"#DCE4ED",fontSize:12,marginTop:9,textAlign:"right"},
 notice:{backgroundColor:"#FFF9ED",borderWidth:1,borderColor:"#E8D6B2",borderRadius:16,padding:15,marginBottom:16},
 noticeTitle:{color:C.navy,fontSize:15,fontWeight:"900",textAlign:"right",marginBottom:8},
 noticeText:{color:C.ink,fontSize:12,lineHeight:23,textAlign:"right"},
 status:{backgroundColor:"#fff",borderWidth:1,borderColor:C.line,borderRadius:17,padding:16,marginBottom:16,alignItems:"center"},
 statusTitle:{color:C.navy,fontSize:17,fontWeight:"900",textAlign:"center"},
 statusText:{color:C.muted,fontSize:12,lineHeight:21,marginTop:7,textAlign:"center"},
 refresh:{padding:9,marginTop:3},refreshText:{color:C.navy2,fontWeight:"800",fontSize:12},
 product:{backgroundColor:"#fff",borderWidth:1.5,borderColor:C.gold,borderRadius:20,padding:19,elevation:3},
 productTop:{flexDirection:"row",alignItems:"center",justifyContent:"space-between"},
 eyebrow:{color:C.muted,fontSize:11,fontWeight:"800"},
 badge:{backgroundColor:"#E8F4EF",borderRadius:20,paddingHorizontal:11,paddingVertical:5},
 badgeText:{color:C.green,fontWeight:"900",fontSize:11},
 productTitle:{color:C.navy,fontSize:19,fontWeight:"900",marginTop:17,textAlign:"right"},
 price:{color:C.navy,fontSize:30,fontWeight:"900",marginTop:10,textAlign:"right"},
 currency:{color:C.muted,fontSize:13,fontWeight:"700"},
 rule:{height:1,backgroundColor:C.line,marginVertical:15},
 benefit:{color:C.ink,fontSize:12,lineHeight:24,textAlign:"right"},
 buy:{backgroundColor:C.navy,borderRadius:13,padding:15,alignItems:"center",marginTop:17},
 buyText:{color:"#fff",fontWeight:"900",fontSize:13},
 error:{color:C.red,textAlign:"center",fontSize:12,lineHeight:20,marginVertical:12},
 disclaimer:{color:C.muted,fontSize:11,lineHeight:19,textAlign:"center",marginTop:15},
 logout:{padding:13,alignItems:"center"},logoutText:{color:C.red,fontWeight:"800"}
});
