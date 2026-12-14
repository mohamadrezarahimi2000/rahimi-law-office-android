import React, { useEffect, useMemo, useState, useRef } from "react";
import { SafeAreaView, View, Text, ScrollView, TouchableOpacity, TextInput, StatusBar, StyleSheet, Alert, Switch, Platform, ActivityIndicator, Animated } from "react-native";
import AuthScreen from "./src/AuthScreen";
import SubscriptionScreen from "./src/SubscriptionScreen";
import { appwriteAccount, callAccountControl } from "./src/services/appwrite";
import { initializeEntitlement, signedAccountAction } from "./src/services/vakiltimeAccess";
import CafeBilling from "./modules/cafe-billing";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import * as Calendar from "expo-calendar";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { parseJalaliDate, parseTime, toLocalDateTime, isUpcomingEvent } from "./src/calendarUtils";
import CalendarScreen from "./src/CalendarScreen";
import FinanceScreen from "./src/FinanceScreen";
import SettingsScreen from "./src/SettingsScreen";
import DocumentsScreen from "./src/DocumentsScreen";
import TasksScreen from "./src/TasksScreen";
import JalaliDateTimeField from "./src/JalaliDateTimeField";
import FileAttachment from "./src/FileAttachment";
import { pickAndCopyFiles } from "./src/fileUtils";

const C={navy:"#10243D",navy2:"#1B385B",gold:"#D6A94D",bg:"#F1F5FA",card:"#FFFFFF",ink:"#17283D",muted:"#687B91",line:"#DCE5EF",green:"#168A70",red:"#C64F5D",blue:"#2878B9"};
const STORE="rahimi_cases_v2";
const EVENTS_STORE="rahimi_calendar_events_v1";
const FINANCE_STORE="rahimi_finance_v1";
const SETTINGS_STORE="rahimi_settings_v1";
const AI_STORE="rahimi_ai_history_v1";
const LEGACY_AI_PROVIDERS=["openai","anthropic","gemini","qwen","deepseek","grok","perplexity"];
const stripAIProviderSettings=value=>{const clean={...(value||{})};delete clean.aiProviders;delete clean.activeAIProvider;return clean;};
const TASKS_STORE="rahimi_tasks_v1";
let bazaarConnected = false;
const PLAN_PRODUCTS = {
  vakiltime_monthly: { consume: true },
  vakiltime_quarterly: { consume: true },
  vakiltime_yearly: { consume: true },
};
function hearingDateParts(value){
 const parsed=parseJalaliDate(value);
 const [y,m,d]=parsed.isoDate.split("-").map(Number);
 return [y,m,d];
}
const FILE_GROUPS=["فایل‌های پرونده","لوایح","دادخواست","شکواییه","منضمات","سایر"];
const EXTRA_FIELDS=[
["شماره پرونده قضایی","caseNumber"],["طرف مقابل / خوانده / متهم","opponent"],["نوع دعوا یا اتهام","caseType"],["وضعیت پرونده","status"],["اولویت پیگیری","priority"],["تاریخ ثبت پرونده","createdDate"],["تاریخ تقدیم دادخواست یا شکواییه","filingDate"],["آخرین اقدام انجام‌شده","lastAction"],["اقدام بعدی","nextAction"],["مهلت قانونی بعدی","legalDeadline"],["مسئول پیگیری","assignee"],["شماره تماس موکل","clientPhone"],["نشانی موکل","clientAddress"],["وکیل طرف مقابل","opposingCounsel"],["مرجع ارجاع / نحوه ارجاع","referral"],["مبلغ خواسته / ارزش موضوع","claimValue"],["حق‌الوکاله توافقی","feeAgreed"],["مبلغ دریافتی","feePaid"],["مانده حق‌الوکاله","feeBalance"],["مبنای قراردادی / وکالت‌نامه","mandate"],["دلایل و مستندات اصلی","keyEvidence"],["شهود و مطلعان","witnesses"],["نوع جلسه رسیدگی","hearingType"],["نشانی محل رسیدگی","hearingAddress"],["یادداشت داخلی","internalNotes"],["برچسب‌ها","tags"],["شماره قرارداد وکالت","contractNumber"],["تاریخ آخرین پیگیری","lastFollowUp"],["نتیجه آخرین جلسه","lastHearingResult"],["توضیحات تکمیلی","description"]
];
const blank=()=>({id:String(Date.now()),subject:"",client:"",archiveCouncil:"",archiveProsecutor:"",archiveTrial:"",archiveAppeal:"",archiveExecution:"",archiveOther:"",branch:"",trackingCode:"",hearingDate:"",hearingTime:"",reminder:true,reminderMinutes:"60",syncCalendar:true,files:{},...Object.fromEntries(EXTRA_FIELDS.map(([,k])=>[k,""]))});
function Btn({children,onPress,primary=false}){return <TouchableOpacity onPress={onPress} style={[s.btn,primary&&s.primary]}><Text style={[s.btnText,primary&&{color:"#fff"}]}>{children}</Text></TouchableOpacity>}
function Field({label,value,onChangeText,placeholder,multiline=false,keyboardType}){return <View style={s.field}><Text style={s.label}>{label}</Text><TextInput value={value||""} onChangeText={onChangeText} placeholder={placeholder||label} multiline={multiline} keyboardType={keyboardType} style={[s.input,multiline&&s.multiline]} textAlign="right"/></View>}
function Section({title,children}){return <View style={s.section}><Text style={s.sectionTitle}>{title}</Text>{children}</View>}
export default function App(){
 const [tab,setTab]=useState("خانه"),[cases,setCases]=useState([]),[events,setEvents]=useState([]),[tasks,setTasks]=useState([]),[taskFilter,setTaskFilter]=useState("همه"),[finance,setFinance]=useState({contracts:[],payments:[],expenses:[],checks:[]}),[settings,setSettings]=useState({currency:"ریال",profile:{}}),[aiHistory,setAiHistory]=useState([]),[query,setQuery]=useState(""),[form,setForm]=useState(blank()),[editing,setEditing]=useState(false),[loading,setLoading]=useState(true);
 const splashAnim=useRef(new Animated.Value(0)).current;
 useEffect(()=>{Animated.timing(splashAnim,{toValue:1,duration:650,useNativeDriver:true}).start();},[splashAnim]);
 const [authUser,setAuthUser]=useState(null),[authReady,setAuthReady]=useState(false),[entitlement,setEntitlement]=useState(null),[entitlementLoading,setEntitlementLoading]=useState(false),[billingBusy,setBillingBusy]=useState(false),[accessError,setAccessError]=useState(""),[bootstrapError,setBootstrapError]=useState(""),[authCheckKey,setAuthCheckKey]=useState(0);
 useEffect(()=>{let mounted=true;(async()=>{
   setAuthReady(false);setBootstrapError("");
   try{
     await Promise.all(LEGACY_AI_PROVIDERS.map(id=>SecureStore.deleteItemAsync("rahimi_ai_key_"+id).catch(()=>{})));
     const raw=await AsyncStorage.getItem(STORE);if(raw)setCases(JSON.parse(raw));
     const eraw=await AsyncStorage.getItem(EVENTS_STORE);if(eraw)setEvents(JSON.parse(eraw));
     const fraw=await AsyncStorage.getItem(FINANCE_STORE);if(fraw)setFinance(JSON.parse(fraw));
     const sraw=await AsyncStorage.getItem(SETTINGS_STORE);if(sraw){const saved=JSON.parse(sraw);const clean=stripAIProviderSettings(saved);setSettings(clean);if(saved.aiProviders||saved.activeAIProvider)await AsyncStorage.setItem(SETTINGS_STORE,JSON.stringify(clean));}
     const araw=await AsyncStorage.getItem(AI_STORE);if(araw)setAiHistory(JSON.parse(araw));
     const traw=await AsyncStorage.getItem(TASKS_STORE);if(traw)setTasks(JSON.parse(traw));
   }catch(e){}
   if(mounted)setLoading(false);
   let user=null;
   try{user=await appwriteAccount.get();}
   catch(e){
     const code=Number(e?.code);const type=String(e?.type||"");
     console.warn("[VakilTime Auth Bootstrap]",{code:Number.isFinite(code)?code:null,type,message:e?.message||"unknown"});
     if(/Cookies used in the same request/i.test(String(e?.message||""))){if(mounted){setAuthUser(null);setEntitlement(null);setBootstrapError("تعارض در مدیریت کوکی نشست Appwrite شناسایی شد. برنامه را نبندید؛ پس از چند لحظه گزینه تلاش مجدد را بزنید.");setAuthReady(true);}return;}
     if(code===401||type==="user_unauthorized"){user=null;}
     else{
       if(mounted){setAuthUser(null);setEntitlement(null);setBootstrapError("ارتباط با سرویس احراز هویت برقرار نشد. اتصال اینترنت را بررسی و دوباره تلاش کنید.");setAuthReady(true);}
       return;
     }
   }
   if(!mounted)return;
   if(user){
     setAuthUser(user);setEntitlementLoading(true);
     try{const status=await initializeEntitlement(user);if(mounted){setEntitlement(status);setAccessError("");}}
     catch(e){console.warn("[VakilTime Startup Access]",{code:e?.code??null,type:e?.type??null,message:e?.message||"unknown"});if(mounted){setEntitlement(null);setAccessError(e?.message||"بررسی حساب، دستگاه یا اشتراک انجام نشد.");}}
     finally{if(mounted){setAuthReady(true);setEntitlementLoading(false);}}
   }else{
     setAuthUser(null);setEntitlement(null);if(mounted)setAuthReady(true);
   }
 })();return()=>{mounted=false;};},[authCheckKey]);
 const handleAuthenticated=async user=>{setAuthUser(user);setAccessError("");setEntitlementLoading(true);try{const status=await initializeEntitlement(user);setEntitlement(status);setTab("خانه");}catch(e){setEntitlement(null);setAccessError(e?.message||"بررسی حساب یا اشتراک انجام نشد.");}finally{setEntitlementLoading(false);}};
 const refreshAccess=async()=>{if(!authUser)return;setEntitlementLoading(true);setAccessError("");try{const status=await initializeEntitlement(authUser);setEntitlement(status);}catch(e){console.warn("[VakilTime Refresh Access]",{code:e?.code??null,type:e?.type??null,message:e?.message||"unknown"});setAccessError(e?.message||"بررسی اشتراک انجام نشد.");}finally{setEntitlementLoading(false);}};
 const buyPlan=async productId=>{if(!authUser)return;const product=PLAN_PRODUCTS[productId];if(!product)return;setBillingBusy(true);setAccessError("");try{if(!bazaarConnected){await CafeBilling.connect(null);bazaarConnected=true;}const purchase=await CafeBilling.purchaseProduct(productId,"vakiltime:"+authUser.$id);const verified=await signedAccountAction(authUser,"verifyPurchase",{productId,purchaseToken:purchase.purchaseToken,orderId:purchase.orderId});if(product.consume){try{await CafeBilling.consumeProduct(purchase.purchaseToken);}catch(e){Alert.alert("خرید ثبت شد","اشتراک در سرور فعال شده است؛ تکمیل ثبت خرید در کافه‌بازار در مراجعه بعدی دوباره تلاش می‌شود.");}}await refreshAccess();if(verified.ok)Alert.alert("اشتراک","پرداخت تأیید و اشتراک فعال شد.");}catch(e){setAccessError(e?.message||"فرایند خرید کامل نشد.");Alert.alert("خرید ناموفق",e?.message||"تأیید خرید انجام نشد.");}finally{setBillingBusy(false);}};
 const restorePurchases=async()=>{if(!authUser)return;setBillingBusy(true);setAccessError("");try{if(!bazaarConnected){await CafeBilling.connect(null);bazaarConnected=true;}const purchases=await CafeBilling.getPurchasedProducts();let restored=0;for(const purchase of purchases){const product=PLAN_PRODUCTS[purchase.productId];if(!product)continue;await signedAccountAction(authUser,"verifyPurchase",{productId:purchase.productId,purchaseToken:purchase.purchaseToken,orderId:purchase.orderId});if(product.consume)await CafeBilling.consumeProduct(purchase.purchaseToken);restored++;}await refreshAccess();Alert.alert("بازیابی خرید",restored?"خریدهای معتبر بررسی شدند.":"خرید تأییدنشده‌ای برای بازیابی پیدا نشد.");}catch(e){setAccessError(e?.message||"بازیابی خرید انجام نشد.");Alert.alert("بازیابی خرید",e?.message||"عملیات بازیابی ناموفق بود.");}finally{setBillingBusy(false);}};
 const logout=async()=>{try{await appwriteAccount.deleteSession({sessionId:"current"});}catch(e){if(Number(e?.code)!==401){Alert.alert("خروج انجام نشد","ارتباط با سرویس برقرار نیست؛ برای حفظ وضعیت حساب دوباره تلاش کنید.");return;}}setAuthUser(null);setEntitlement(null);setAccessError("");setBootstrapError("");setTab("خانه");};
 const recoverOwnDevice=()=>{
   Alert.alert("بازیابی مجوز دستگاه","اتصال دستگاه فعلی بازنشانی و دوباره ثبت می‌شود. دوره آزمایشی و سوابق اشتراک حفظ خواهد شد.",[
     {text:"انصراف",style:"cancel"},
     {text:"بازیابی دستگاه",onPress:async()=>{
       setEntitlementLoading(true);
       try{
         const currentUser=await appwriteAccount.get();
         if(!Array.isArray(currentUser.labels)||!currentUser.labels.includes("admin"))throw new Error("دسترسی مدیر برای این حساب تأیید نشد.");
         await callAccountControl({action:"adminResetDevice",targetUserId:currentUser.$id});
         const status=await initializeEntitlement(currentUser);
         setAuthUser(currentUser);setEntitlement(status);setAccessError("");
       }catch(e){console.warn("[VakilTime Device Recovery]",{code:e?.code??null,type:e?.type??null,message:e?.message||"unknown"});setEntitlement(null);setAccessError(e?.message||"بازیابی دستگاه انجام نشد.");}
       finally{setEntitlementLoading(false);}
     }}
   ]);
 };
 const persist=async next=>{try{await AsyncStorage.setItem(STORE,JSON.stringify(next));setCases(next);return true;}catch(e){console.warn("[VakilTime case persistence]",e);Alert.alert("خطا","ذخیره پرونده و پیوست‌ها انجام نشد. فضای ذخیره‌سازی دستگاه را بررسی کنید.");return false;}};
 const persistEvents=async next=>{try{await AsyncStorage.setItem(EVENTS_STORE,JSON.stringify(next));setEvents(next);return true;}catch(e){console.warn("[VakilTime event persistence]",e);Alert.alert("خطا","ذخیره رویدادها انجام نشد.");return false;}};
 const persistFinance=async next=>{try{await AsyncStorage.setItem(FINANCE_STORE,JSON.stringify(next));setFinance(next);return true;}catch(e){console.warn("[VakilTime finance persistence]",e);Alert.alert("خطا","ذخیره اطلاعات مالی انجام نشد.");return false;}};
 const persistSettings=async next=>{const clean=stripAIProviderSettings(next);try{await AsyncStorage.setItem(SETTINGS_STORE,JSON.stringify(clean));setSettings(clean);return true;}catch(e){console.warn("[VakilTime settings persistence]",e);Alert.alert("خطا","ذخیره تنظیمات انجام نشد.");return false;}};
 const persistAIHistory=async next=>{try{await AsyncStorage.setItem(AI_STORE,JSON.stringify(next));setAiHistory(next);return true;}catch(e){console.warn("[VakilTime history persistence]",e);Alert.alert("خطا","ذخیره تاریخچه انجام نشد.");return false;}};
 const persistTasks=async next=>{await AsyncStorage.setItem(TASKS_STORE,JSON.stringify(next));setTasks(next);};
 const restoreBackup=async payload=>{
  try{
   if(!Array.isArray(payload?.cases)||!Array.isArray(payload?.events)||!payload?.finance||typeof payload.finance!=="object")throw new Error("ساختار نسخه پشتیبان معتبر نیست.");
   const restoredSettings=stripAIProviderSettings(payload.settings||{currency:"ریال",profile:{}});
   const restoredFinance=payload.finance;
   const writes=[[STORE,JSON.stringify(payload.cases)],[EVENTS_STORE,JSON.stringify(payload.events)],[FINANCE_STORE,JSON.stringify(restoredFinance)],[SETTINGS_STORE,JSON.stringify(restoredSettings)]];
   if(Array.isArray(payload.aiHistory))writes.push([AI_STORE,JSON.stringify(payload.aiHistory)]);
   if(Array.isArray(payload.tasks))writes.push([TASKS_STORE,JSON.stringify(payload.tasks)]);
   await AsyncStorage.multiSet(writes);
   setCases(payload.cases);setEvents(payload.events);setFinance(restoredFinance);setSettings(restoredSettings);
   if(Array.isArray(payload.aiHistory))setAiHistory(payload.aiHistory);
   if(Array.isArray(payload.tasks))setTasks(payload.tasks);
   Alert.alert("بازیابی","اطلاعات و پیوست‌های نسخه پشتیبان ذخیره و بازیابی شدند.");
  }catch(e){console.warn("[VakilTime backup restore]",e);Alert.alert("خطا","بازیابی انجام نشد: "+(e?.message||"خطای ذخیره‌سازی"));}
 };
 const set=(key,value)=>setForm(old=>({...old,[key]:value}));
 const filtered=useMemo(()=>cases.filter(x=>(x.subject+x.client+x.branch+x.trackingCode+x.caseNumber).toLowerCase().includes(query.toLowerCase())),[cases,query]);
 const newCase=()=>{setForm(blank());setEditing(false);setTab("فرم پرونده");};
 const editCase=x=>{setForm({...blank(),...x});setEditing(true);setTab("فرم پرونده");};
 const pickFiles=async group=>{try{const picked=await pickAndCopyFiles();if(!picked)return;setForm(old=>({...old,files:{...old.files,[group]:[...(old.files?.[group]||[]),...picked]}}));Alert.alert("افزودن مستندات",picked.length+" فایل به این بخش افزوده شد. برای ثبت نهایی، دکمه «ذخیره پرونده» را بزنید.");}catch(e){console.warn("[VakilTime file picker]",e);Alert.alert("ذخیره مستندات",e?.message||"انتخاب یا ذخیره فایل انجام نشد.");}};
 const setupReminder=async()=>{
   if(!form.reminder||!form.hearingDate||!form.hearingTime)return;
   try{const p=await Notifications.requestPermissionsAsync();if(!p.granted)throw new Error("اجازه اعلان صادر نشد");
    const [y,m,d]=hearingDateParts(form.hearingDate),[hh,mm]=form.hearingTime.split(":").map(Number);
    const when=toLocalDateTime(form.hearingDate,form.hearingTime);const mins=Math.max(0,Number(form.reminderMinutes)||0);const trigger=new Date(when.getTime()-mins*60000);
    if(trigger.getTime()>Date.now()){await Notifications.scheduleNotificationAsync({content:{title:"یادآوری جلسه رسیدگی",body:(form.subject||"پرونده")+" — "+(form.branch||"شعبه تعیین نشده")},trigger:{type:Notifications.SchedulableTriggerInputTypes.DATE,date:trigger}});}
   }catch(e){Alert.alert("یادآوری",String(e.message||e));}
 };
 const syncCalendar=async()=>{
   if(!form.syncCalendar||!form.hearingDate||!form.hearingTime)return;
   try{const p=await Calendar.requestCalendarPermissionsAsync();if(p.status!=="granted")throw new Error("دسترسی تقویم داده نشد");
    const calendars=await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);const cal=calendars.find(c=>c.allowsModifications);
    if(!cal)throw new Error("تقویم قابل ویرایش در دستگاه پیدا نشد");
    const [y,m,d]=hearingDateParts(form.hearingDate),[hh,mm]=form.hearingTime.split(":").map(Number);
    const start=toLocalDateTime(form.hearingDate,form.hearingTime),end=new Date(start.getTime()+60*60000);
    await Calendar.createEventAsync(cal.id,{title:"جلسه رسیدگی: "+(form.subject||"پرونده"),startDate:start,endDate:end,notes:"موکل: "+form.client+" | شعبه: "+form.branch+" | شماره بایگانی: "+[form.archiveCouncil,form.archiveProsecutor,form.archiveTrial,form.archiveAppeal,form.archiveExecution,form.archiveOther].filter(Boolean).join(" / "),timeZone: "Asia/Tehran"});
   }catch(e){Alert.alert("همگام‌سازی تقویم",String(e.message||e));}
 };
 const save=async()=>{if(!form.subject.trim()||!form.client.trim()){Alert.alert("اطلاعات ضروری","تکمیل موضوع پرونده و موکل الزامی است.");return;}
  const next=editing?cases.map(x=>x.id===form.id?form:x):[form,...cases];const saved=await persist(next);if(!saved)return;
  await setupReminder();await syncCalendar();setTab("پرونده‌ها");Alert.alert("ثبت پرونده","اطلاعات پرونده و پیوست‌ها با موفقیت ذخیره شد.");
 };
 const dashboard=()=> <><View style={s.hero}><Text style={s.eyebrow}>سامانه مدیریت امور حقوقی و دفتر وکالت</Text><Text style={s.heroTitle}>وکیل‌تایم</Text><Text style={s.heroSub}>حساب: {authUser?.name||authUser?.email||"کاربر"} · {entitlement?.entitlement==="trial"?"دوره آزمایشی":entitlement?.active?"اشتراک فعال":"وضعیت اشتراک نامشخص"}</Text></View><View style={s.stats}><View style={s.stat}><Text style={s.statNum}>{cases.filter(x=>!["مختومه","بایگانی"].includes(x.status)).length}</Text><Text style={s.muted}>پرونده فعال</Text></View><View style={s.stat}><Text style={s.statNum}>{events.filter(e=>isUpcomingEvent({status:e.status,startAt:e.startAt})).length}</Text><Text style={s.muted}>جلسه پیش‌رو</Text></View><View style={s.stat}><Text style={s.statNum}>{tasks.filter(t=>t.status!=="انجام‌شده"&&Number.isFinite(new Date(t.dueAt).getTime())&&new Date(t.dueAt).getTime()<Date.now()).length}</Text><Text style={s.muted}>کار سررسیدشده</Text></View></View><Text style={s.sectionTitle}>دسترسی سریع</Text><View style={s.homeGrid}>{[["پرونده‌ها","▤"],["تقویم","▦"],["کارهای در حال انجام","✓"],["یادآوری‌ها","◷"],["مستندات","▧"],["مالی","◈"],["گزارش‌ها","▥"],["تنظیمات","⚙"],["اشتراک","◇"],["درباره ما","i"]].map(([label,mark])=><TouchableOpacity key={label} onPress={()=>setTab(label)} style={s.homeTile}><Text style={s.homeMark}>{mark}</Text><Text style={s.homeTileText}>{label}</Text></TouchableOpacity>)}</View><Btn primary onPress={newCase}>＋ ثبت پرونده جدید</Btn></>
 const formScreen=()=> <><Text style={s.pageTitle}>{editing?"ویرایش پرونده":"پرونده جدید"}</Text><Section title="اطلاعات اصلی"><Field label="موضوع پرونده *" value={form.subject} onChangeText={v=>set("subject",v)}/><Field label="موکل *" value={form.client} onChangeText={v=>set("client",v)}/><Field label="شماره بایگانی شورا" value={form.archiveCouncil} onChangeText={v=>set("archiveCouncil",v)}/><Field label="شماره بایگانی دادسرا" value={form.archiveProsecutor} onChangeText={v=>set("archiveProsecutor",v)}/><Field label="شماره بایگانی دادگاه بدوی" value={form.archiveTrial} onChangeText={v=>set("archiveTrial",v)}/><Field label="شماره بایگانی دادگاه تجدیدنظر" value={form.archiveAppeal} onChangeText={v=>set("archiveAppeal",v)}/><Field label="شماره بایگانی شعبه اجرای احکام" value={form.archiveExecution} onChangeText={v=>set("archiveExecution",v)}/><Field label="شماره بایگانی سایر مراجع" value={form.archiveOther} onChangeText={v=>set("archiveOther",v)}/><Field label="شعبه" value={form.branch} onChangeText={v=>set("branch",v)}/><Field label="کد رهگیری دادخواست" value={form.trackingCode} onChangeText={v=>set("trackingCode",v)}/></Section>
 <Section title="اسناد و فایل‌های پرونده">{FILE_GROUPS.map(g=><View key={g} style={s.fileRow}><View style={{flex:1}}><Text style={s.fileTitle}>{g}</Text><Text style={s.muted}>{(form.files?.[g]||[]).length} فایل ثبت‌شده</Text>{(form.files?.[g]||[]).map((f,i)=><FileAttachment key={f.id||f.uri||f.name+String(i)} file={f} onRemove={()=>setForm(old=>({...old,files:{...old.files,[g]:(old.files?.[g]||[]).filter((_,index)=>index!==i)}}))}/>)}</View><Btn onPress={()=>pickFiles(g)}>افزودن فایل</Btn></View>)}</Section>
 <Section title="نوبت رسیدگی و یادآوری"><JalaliDateTimeField label="تاریخ و ساعت جلسه رسیدگی" date={form.hearingDate} time={form.hearingTime} onDateChange={v=>set("hearingDate",v)} onTimeChange={v=>set("hearingTime",v)} withTime/><Field label="نوع جلسه رسیدگی" value={form.hearingType} onChangeText={v=>set("hearingType",v)}/><View style={s.switchRow}><Text style={s.label}>فعال‌سازی آلارم و یادآوری</Text><Switch value={form.reminder} onValueChange={v=>set("reminder",v)}/></View>{form.reminder&&<Field label="چند دقیقه قبل از جلسه یادآوری شود؟" value={form.reminderMinutes} onChangeText={v=>set("reminderMinutes",v)} keyboardType="numeric"/>}<View style={s.switchRow}><Text style={s.label}>افزودن جلسه به تقویم دستگاه</Text><Switch value={form.syncCalendar} onValueChange={v=>set("syncCalendar",v)}/></View><Text style={s.note}>رویداد در تقویم قابل ویرایش دستگاه ثبت می‌شود. نمایش تاریخ شمسی به تنظیمات تقویم گوشی بستگی دارد.</Text></Section>
 <Section title="اطلاعات تکمیلی پرونده">{EXTRA_FIELDS.map(([label,key])=>["createdDate","filingDate","legalDeadline","lastFollowUp"].includes(key)?<JalaliDateTimeField key={key} label={label} date={form[key]} onDateChange={v=>set(key,v)} withTime={false}/>:<Field key={key} label={label} value={form[key]} onChangeText={v=>set(key,v)} multiline={["internalNotes","description","keyEvidence","witnesses"].includes(key)}/> )}</Section>
 <Btn primary onPress={save}>ذخیره پرونده</Btn><Btn onPress={()=>setTab("پرونده‌ها")}>انصراف</Btn></>;
 const listScreen=()=> <><View style={s.pageHead}><Text style={s.pageTitle}>پرونده‌ها</Text><Btn primary onPress={newCase}>＋ پرونده جدید</Btn></View><TextInput value={query} onChangeText={setQuery} placeholder="جست‌وجوی موضوع، موکل، شعبه یا کد رهگیری" style={s.input}/>{filtered.map(x=><TouchableOpacity key={x.id} onPress={()=>editCase(x)} style={s.card}><Text style={s.cardTitle}>{x.subject}</Text><Text style={s.muted}>موکل: {x.client}</Text><Text style={s.muted}>شعبه: {x.branch||"ثبت نشده"}</Text><Text style={s.muted}>نوبت: {x.hearingDate||"تعیین نشده"} {x.hearingTime||""}</Text><Text style={s.link}>برای مشاهده و ویرایش لمس کنید</Text></TouchableOpacity>)}</>;
 const calendarScreen=()=> <CalendarScreen events={events} setEvents={persistEvents} cases={cases}/>;
 const financeScreen=()=> <FinanceScreen data={finance} setData={persistFinance} cases={cases} currency={settings.currency||"ریال"}/>;
 const settingsScreen=()=> <SettingsScreen settings={settings} setSettings={persistSettings} backupData={{cases,events,tasks,finance,aiHistory}} onRestore={restoreBackup}/>;
 const documentsScreen=()=> <DocumentsScreen cases={cases} setCases={persist} events={events} setEvents={persistEvents} tasks={tasks} setTasks={persistTasks} finance={finance} setFinance={persistFinance}/>;
 const taskScreen=()=> <TasksScreen tasks={tasks} setTasks={persistTasks} cases={cases} events={events} initialFilter={taskFilter}/>;
 const remindersScreen=()=> <TasksScreen tasks={tasks} setTasks={persistTasks} cases={cases} events={events} initialFilter="یادآوری‌دار"/>;
 const reportsScreen=()=>{const items=[["پرونده‌های فعال",cases.filter(x=>!["مختومه","بایگانی"].includes(x.status)).length,"پرونده‌ها",null],["جلسات پیش‌رو",events.filter(e=>isUpcomingEvent({status:e.status,startAt:e.startAt})).length,"تقویم",null],["کارهای در حال انجام",tasks.filter(t=>t.status!=="انجام‌شده").length,"کارهای در حال انجام","در حال انجام"],["کارهای سررسیدشده",tasks.filter(t=>t.status!=="انجام‌شده"&&Number.isFinite(new Date(t.dueAt).getTime())&&new Date(t.dueAt).getTime()<Date.now()).length,"کارهای در حال انجام","سررسیدگذشته"],["کارهای انجام‌شده",tasks.filter(t=>t.status==="انجام‌شده").length,"کارهای در حال انجام","انجام‌شده"],["مستندات پرونده‌ها",cases.reduce((n,c)=>n+Object.values(c.files||{}).reduce((m,v)=>m+(Array.isArray(v)?v.length:0),0),0),"مستندات",null]];return <><Text style={s.pageTitle}>گزارش‌ها</Text><Text style={s.reportHint}>برای دیدن فهرست هر گزارش، همان بخش را لمس کنید.</Text>{items.map(([label,value,target,filter])=><TouchableOpacity key={label} activeOpacity={0.78} onPress={()=>{if(filter)setTaskFilter(filter);setTab(target);}} style={s.reportCard}><View style={s.reportContent}><View style={s.reportValueWrap}><Text style={s.reportValue}>{value}</Text><Text style={s.reportLabel}>{label}</Text></View><Text style={s.reportArrow}>‹</Text></View></TouchableOpacity>)}</>;};
 const subscriptionScreen=()=> <SubscriptionScreen user={authUser} entitlement={entitlement} loading={entitlementLoading} busy={billingBusy} error={accessError} onRefresh={refreshAccess} onBuy={buyPlan} onRestore={restorePurchases} onLogout={logout}/>;
 const generic=(title,desc,rows)=><><Text style={s.pageTitle}>{title}</Text><View style={s.card}><Text style={s.cardTitle}>{desc}</Text></View>{rows.map(x=><View key={x} style={s.card}><Text style={s.cardTitle}>{x}</Text></View>)}</>;
 const aboutScreen=()=> <><Text style={s.pageTitle}>درباره ما</Text><View style={s.card}><Text style={s.aboutBrand}>وکیل‌تایم</Text><Text style={s.aboutText}>وکیل‌تایم، سامانه‌ای برای مدیریت و سامان‌دهی امور دفتر وکالت است که با هدف تسهیل ثبت و پیگیری پرونده‌ها، مدیریت جلسات، تنظیم برنامه‌های کاری، نگهداری مستندات و کنترل امور مالی طراحی شده است.</Text><Text style={s.aboutText}>این نرم‌افزار با تمرکز بر نیازهای عملی و حرفه‌ای دفاتر وکالت، تلاش می‌کند بخش‌های مختلف فعالیت‌های روزمره حقوقی را در محیطی یکپارچه، منظم و قابل دسترس گردآوری کند.</Text><View style={s.aboutDivider}/><Text style={s.aboutProducer}>تهیه‌کننده و طراح: محمدرضا رحیمی</Text></View></>
 const trialMode=entitlement?.entitlement==="trial"&&entitlement?.active===true;
 let content=tab==="خانه"?dashboard():tab==="پرونده‌ها"?listScreen():tab==="فرم پرونده"?formScreen():tab==="تقویم"?calendarScreen():tab==="مالی"?financeScreen():tab==="تنظیمات"?settingsScreen():tab==="اسناد"||tab==="مستندات"?documentsScreen():tab==="کارهای در حال انجام"?taskScreen():tab==="یادآوری‌ها"?remindersScreen():tab==="گزارش‌ها"?reportsScreen():tab==="اشتراک"?subscriptionScreen():tab==="درباره ما"?aboutScreen():generic(tab,"بخش در حال توسعه",["مدیریت و دسته‌بندی","جست‌وجو و گزارش‌گیری","تنظیمات دسترسی"]);
 if(bootstrapError)return <SafeAreaView style={s.safe}><StatusBar backgroundColor={C.navy} barStyle="light-content"/><View style={{flex:1,justifyContent:"center",padding:24}}><View style={s.card}><Text style={s.pageTitle}>عدم برقراری ارتباط</Text><Text style={s.note}>{bootstrapError}</Text><Btn primary onPress={()=>setAuthCheckKey(v=>v+1)}>تلاش مجدد</Btn></View></View></SafeAreaView>;
 if(loading||!authReady)return <SafeAreaView style={[s.safe,{backgroundColor:C.navy}]}><StatusBar backgroundColor={C.navy} barStyle="light-content"/><View style={{flex:1,alignItems:"center",justifyContent:"center",padding:28}}><Animated.View style={[s.splashMark,{opacity:splashAnim,transform:[{scale:splashAnim.interpolate({inputRange:[0,1],outputRange:[0.82,1]})}]}]}><Text style={s.splashMarkText}>◷</Text></Animated.View><Text style={s.splashTitle}>وکیل‌تایم</Text><Text style={s.splashSubtitle}>سامانه مدیریت امور حقوقی و دفتر وکالت</Text><ActivityIndicator size="large" color={C.gold} style={{marginTop:34}}/><Text style={s.splashStatus}>در حال بررسی حساب و برقراری ارتباط با سرویس…</Text><Text style={s.splashProducer}>تهیه‌کننده: محمدرضا رحیمی</Text></View></SafeAreaView>;
 if(!authUser)return <AuthScreen onAuthenticated={handleAuthenticated}/>;
 if(entitlementLoading&&!entitlement)return <SafeAreaView style={s.safe}><View style={{flex:1,alignItems:"center",justifyContent:"center"}}><ActivityIndicator size="large" color={C.navy}/><Text style={s.note}>در حال بررسی حساب کاربری…</Text></View></SafeAreaView>;
 if(!entitlement?.active&&accessError)return <SafeAreaView style={s.safe}><StatusBar backgroundColor={C.navy} barStyle="light-content"/><View style={{flex:1,justifyContent:"center",alignItems:"center",padding:24}}><Text style={s.pageTitle}>بررسی حساب انجام نشد</Text><Text style={[s.note,{textAlign:"center",marginVertical:16}]}>{accessError}</Text><TouchableOpacity onPress={refreshAccess} style={{backgroundColor:C.navy,padding:14,borderRadius:10,marginBottom:10}}><Text style={{color:"#fff",fontWeight:"800"}}>تلاش مجدد</Text></TouchableOpacity>{authUser?.labels?.includes("admin")&&(accessError.includes("تغییر یا ثبت مجدد دستگاه")||accessError.includes("دسترسی این دستگاه لغو شده"))&&<TouchableOpacity onPress={recoverOwnDevice} style={{backgroundColor:"#E8EEF5",padding:14,borderRadius:10,marginBottom:10}}><Text style={{color:C.navy,fontWeight:"800"}}>بازیابی مجوز دستگاه</Text></TouchableOpacity>}<TouchableOpacity onPress={logout} style={{padding:12}}><Text style={{color:C.red}}>خروج از حساب</Text></TouchableOpacity></View></SafeAreaView>;
 if(!entitlement?.active)return <SafeAreaView style={s.safe}><StatusBar backgroundColor={C.navy} barStyle="light-content"/><SubscriptionScreen user={authUser} entitlement={entitlement} loading={entitlementLoading} busy={billingBusy} error={accessError} onRefresh={refreshAccess} onBuy={buyPlan} onRestore={restorePurchases} onLogout={logout}/></SafeAreaView>;
 return <SafeAreaView style={s.safe}><StatusBar backgroundColor={C.navy} barStyle="light-content"/><View style={s.top}><Text style={s.brand}>وکیل‌تایم</Text><Text style={s.topSmall}>{authUser?.name||"حساب کاربری"}</Text></View><ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">{content}</ScrollView><ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.nav} contentContainerStyle={s.navInner}>{["خانه","پرونده‌ها","تقویم","مستندات","مالی","یادآوری‌ها","کارهای در حال انجام","گزارش‌ها","اشتراک","تنظیمات","درباره ما"].map(t=><TouchableOpacity key={t} onPress={()=>setTab(t)} style={[s.navItem,tab===t&&s.navActive]}><Text style={[s.navText,tab===t&&s.navTextActive]}>{t}</Text></TouchableOpacity>)}</ScrollView></SafeAreaView>;
}
const s=StyleSheet.create({safe:{flex:1,backgroundColor:C.bg},top:{backgroundColor:C.navy,padding:15,flexDirection:"row",justifyContent:"space-between"},brand:{color:"#fff",fontWeight:"800"},topSmall:{color:"#D8C7A5",fontSize:11},body:{padding:15,paddingBottom:30},splashMark:{width:94,height:94,borderRadius:26,backgroundColor:C.navy2,borderWidth:1,borderColor:C.gold,alignItems:"center",justifyContent:"center",marginBottom:20},splashMarkText:{color:C.gold,fontSize:58,fontWeight:"900"},splashTitle:{color:"#fff",fontSize:30,fontWeight:"900"},splashSubtitle:{color:"#D8C7A5",fontSize:13,marginTop:10,textAlign:"center",writingDirection:"rtl"},splashStatus:{color:"#DCE4ED",fontSize:12,marginTop:16,textAlign:"center"},splashProducer:{position:"absolute",bottom:28,color:"#D8C7A5",fontSize:12,textAlign:"center",writingDirection:"rtl"},aboutBrand:{color:C.navy,fontSize:22,fontWeight:"900",textAlign:"right",writingDirection:"rtl",marginBottom:8},aboutLead:{color:C.muted,fontSize:13,fontWeight:"700",textAlign:"right",writingDirection:"rtl",marginTop:6},aboutDivider:{height:1,backgroundColor:C.line,marginVertical:16},aboutText:{color:C.ink,fontSize:14,lineHeight:29,textAlign:"right",writingDirection:"rtl",marginTop:12},aboutProducerLabel:{color:C.muted,fontSize:11,textAlign:"right",writingDirection:"rtl"},aboutProducer:{color:C.navy,fontSize:14,fontWeight:"900",textAlign:"right",writingDirection:"rtl",marginTop:5},hero:{backgroundColor:C.navy2,borderRadius:20,padding:22,marginBottom:16,borderWidth:1,borderColor:"#345477",elevation:4},eyebrow:{color:"#D8C7A5",fontSize:12},heroTitle:{color:"#fff",fontSize:22,fontWeight:"800",marginTop:9},heroSub:{color:"#DCE4ED",marginTop:7,fontSize:12},stats:{flexDirection:"row",gap:10,marginBottom:15},stat:{flex:1,backgroundColor:"#fff",padding:16,borderRadius:13,alignItems:"center"},statNum:{fontSize:25,color:C.navy,fontWeight:"800"},homeGrid:{flexDirection:"row",flexWrap:"wrap",justifyContent:"space-between",marginBottom:12},homeTile:{width:"48.5%",minHeight:82,backgroundColor:"#fff",borderWidth:1,borderColor:C.line,borderRadius:16,marginBottom:10,paddingHorizontal:13,paddingVertical:12,flexDirection:"row",alignItems:"center",elevation:2},homeMark:{width:34,height:34,borderRadius:10,backgroundColor:"#EEF2F6",color:C.gold,fontSize:20,fontWeight:"900",textAlign:"center",textAlignVertical:"center",overflow:"hidden",marginLeft:10},homeTileText:{color:C.navy,fontSize:13,fontWeight:"800",textAlign:"right",writingDirection:"rtl",flexShrink:1},muted:{fontSize:12,color:C.muted,marginTop:4},pageTitle:{fontSize:21,color:C.navy,fontWeight:"800",marginBottom:14},section:{backgroundColor:"#fff",borderRadius:14,borderWidth:1,borderColor:C.line,padding:13,marginBottom:13},sectionTitle:{fontSize:15,color:C.navy,fontWeight:"800",marginBottom:8},field:{marginBottom:8},label:{fontSize:12,color:C.ink,fontWeight:"700",marginBottom:5},input:{backgroundColor:"#fff",borderWidth:1,borderColor:C.line,borderRadius:9,padding:11,color:C.ink,minHeight:44},multiline:{minHeight:82,textAlignVertical:"top"},btn:{borderWidth:1,borderColor:C.gold,borderRadius:9,paddingVertical:10,paddingHorizontal:12,alignItems:"center",justifyContent:"center",marginVertical:5},primary:{backgroundColor:C.navy,borderColor:C.navy},btnText:{fontSize:12,color:C.navy,fontWeight:"700"},fileRow:{flexDirection:"row",alignItems:"center",borderBottomWidth:1,borderColor:C.line,paddingVertical:8},fileTitle:{fontSize:13,color:C.ink,fontWeight:"700"},fileName:{fontSize:11,color:C.muted,marginTop:3},switchRow:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingVertical:8},note:{fontSize:11,color:C.muted,lineHeight:19,marginVertical:8},card:{backgroundColor:"#fff",borderRadius:13,borderWidth:1,borderColor:C.line,padding:14,marginBottom:10},cardTitle:{fontSize:14,color:C.ink,fontWeight:"800"},link:{fontSize:11,color:C.blue,marginTop:8},pageHead:{flexDirection:"row",alignItems:"center",justifyContent:"space-between"},nav:{height:82,maxHeight:82,backgroundColor:"#FFFFFF",borderTopWidth:1,borderTopColor:"#DCE5EF",marginBottom:Platform.OS==="android"?24:0,elevation:14},navInner:{alignItems:"center",paddingHorizontal:4,paddingVertical:5},navItem:{paddingHorizontal:13,paddingVertical:16,borderBottomWidth:4,borderBottomColor:"transparent",minWidth:72,alignItems:"center",justifyContent:"center"},navActive:{backgroundColor:"#EEF4FA",borderBottomColor:C.gold},navText:{color:"#14243A",fontSize:12,fontWeight:"800"},navTextActive:{color:"#10243A",fontSize:12,fontWeight:"900"},reportHint:{fontSize:12,color:C.muted,textAlign:"right",marginTop:-5,marginBottom:12},reportCard:{backgroundColor:"#FFFFFF",borderWidth:1,borderColor:C.line,borderRadius:16,padding:16,marginBottom:10,elevation:2},reportContent:{flexDirection:"row",alignItems:"center",justifyContent:"space-between"},reportValueWrap:{flex:1,alignItems:"flex-end"},reportValue:{fontSize:25,color:C.navy,fontWeight:"900"},reportLabel:{fontSize:13,color:C.ink,fontWeight:"800",marginTop:4},reportArrow:{fontSize:30,color:C.gold,fontWeight:"900",paddingHorizontal:6}});
