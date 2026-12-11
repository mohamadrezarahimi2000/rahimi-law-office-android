import React, { useEffect, useMemo, useState } from "react";
import { SafeAreaView, View, Text, ScrollView, TouchableOpacity, TextInput, StatusBar, StyleSheet, Alert, Switch, Platform } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as Notifications from "expo-notifications";
import * as Calendar from "expo-calendar";
import AsyncStorage from "@react-native-async-storage/async-storage";

const C={navy:"#14243A",navy2:"#203650",gold:"#B99A61",bg:"#F4F6F9",card:"#FFFFFF",ink:"#182536",muted:"#718096",line:"#E4E9EF",green:"#16845B",red:"#B54747",blue:"#356AA0"};
const STORE="rahimi_cases_v2";
function jalaliToGregorian(jy,jm,jd){
 jy+=1595;
 let days=-355668+(365*jy)+Math.floor(jy/33)*8+Math.floor(((jy%33)+3)/4)+jd+(jm<7?(jm-1)*31:(jm-7)*30+186);
 let gy=400*Math.floor(days/146097);days%=146097;
 if(days>36524){gy+=100*Math.floor(--days/36524);days%=36524;if(days>=365)days++;}
 gy+=4*Math.floor(days/1461);days%=1461;
 if(days>365){gy+=Math.floor((days-1)/365);days=(days-1)%365;}
 let gd=days+1;const leap=(gy%4===0&&gy%100!==0)||gy%400===0;
 const months=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];let gm=0;
 while(gm<12&&gd>months[gm]){gd-=months[gm];gm++;}
 return [gy,gm+1,gd];
}
function toEnglishDigits(value){return String(value||"").replace(/[۰-۹]/g,d=>"۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/[٠-٩]/g,d=>"٠١٢٣٤٥٦٧٨٩".indexOf(d));}
function hearingDateParts(value){
 const p=toEnglishDigits(value).replace(/-/g,"/").split("/").map(Number);
 if(p.length!==3||p.some(n=>!Number.isFinite(n)))throw new Error("تاریخ شمسی را به صورت ۱۴۰۵/۰۹/۲۰ وارد کنید");
 const [gy,gm,gd]=jalaliToGregorian(p[0],p[1],p[2]);return [gy,gm,gd];
}
const FILE_GROUPS=["فایل‌های پرونده","لوایح","دادخواست","شکواییه","منضمات","سایر"];
const EXTRA_FIELDS=[
["شماره پرونده قضایی","caseNumber"],["طرف مقابل / خوانده / متهم","opponent"],["نوع دعوا یا اتهام","caseType"],["وضعیت پرونده","status"],["اولویت پیگیری","priority"],["تاریخ ثبت پرونده","createdDate"],["تاریخ تقدیم دادخواست یا شکواییه","filingDate"],["آخرین اقدام انجام‌شده","lastAction"],["اقدام بعدی","nextAction"],["مهلت قانونی بعدی","legalDeadline"],["مسئول پیگیری","assignee"],["شماره تماس موکل","clientPhone"],["نشانی موکل","clientAddress"],["وکیل طرف مقابل","opposingCounsel"],["مرجع ارجاع / نحوه ارجاع","referral"],["مبلغ خواسته / ارزش موضوع","claimValue"],["حق‌الوکاله توافقی","feeAgreed"],["مبلغ دریافتی","feePaid"],["مانده حق‌الوکاله","feeBalance"],["مبنای قراردادی / وکالت‌نامه","mandate"],["دلایل و مستندات اصلی","keyEvidence"],["شهود و مطلعان","witnesses"],["نوع جلسه رسیدگی","hearingType"],["نشانی محل رسیدگی","hearingAddress"],["یادداشت داخلی","internalNotes"],["برچسب‌ها","tags"],["شماره قرارداد وکالت","contractNumber"],["تاریخ آخرین پیگیری","lastFollowUp"],["نتیجه آخرین جلسه","lastHearingResult"],["توضیحات تکمیلی","description"]
];
const blank=()=>({id:String(Date.now()),subject:"",client:"",archiveCouncil:"",archiveProsecutor:"",archiveTrial:"",archiveAppeal:"",archiveOther:"",branch:"",trackingCode:"",hearingDate:"",hearingTime:"",reminder:true,reminderMinutes:"60",syncCalendar:true,files:{},...Object.fromEntries(EXTRA_FIELDS.map(([,k])=>[k,""]))});
function Btn({children,onPress,primary=false}){return <TouchableOpacity onPress={onPress} style={[s.btn,primary&&s.primary]}><Text style={[s.btnText,primary&&{color:"#fff"}]}>{children}</Text></TouchableOpacity>}
function Field({label,value,onChangeText,placeholder,multiline=false,keyboardType}){return <View style={s.field}><Text style={s.label}>{label}</Text><TextInput value={value||""} onChangeText={onChangeText} placeholder={placeholder||label} multiline={multiline} keyboardType={keyboardType} style={[s.input,multiline&&s.multiline]} textAlign="right"/></View>}
function Section({title,children}){return <View style={s.section}><Text style={s.sectionTitle}>{title}</Text>{children}</View>}
export default function App(){
 const [tab,setTab]=useState("خانه"),[cases,setCases]=useState([]),[query,setQuery]=useState(""),[form,setForm]=useState(blank()),[editing,setEditing]=useState(false),[loading,setLoading]=useState(true);
 useEffect(()=>{(async()=>{try{const raw=await AsyncStorage.getItem(STORE);if(raw)setCases(JSON.parse(raw));}catch(e){}setLoading(false);})();},[]);
 const persist=async next=>{setCases(next);try{await AsyncStorage.setItem(STORE,JSON.stringify(next));}catch(e){Alert.alert("خطا","ذخیره‌سازی محلی انجام نشد.");}};
 const set=(key,value)=>setForm(old=>({...old,[key]:value}));
 const filtered=useMemo(()=>cases.filter(x=>(x.subject+x.client+x.branch+x.trackingCode+x.caseNumber).toLowerCase().includes(query.toLowerCase())),[cases,query]);
 const newCase=()=>{setForm(blank());setEditing(false);setTab("فرم پرونده");};
 const editCase=x=>{setForm({...blank(),...x});setEditing(true);setTab("فرم پرونده");};
 const pickFiles=async group=>{try{const r=await DocumentPicker.getDocumentAsync({multiple:true,copyToCacheDirectory:true});if(!r.canceled){const picked=r.assets.map(a=>({name:a.name,uri:a.uri,size:a.size||0,mimeType:a.mimeType||""}));setForm(old=>({...old,files:{...old.files,[group]:[...(old.files?.[group]||[]),...picked]}}));}}catch(e){Alert.alert("خطا","انتخاب فایل انجام نشد.");}};
 const setupReminder=async()=>{
   if(!form.reminder||!form.hearingDate||!form.hearingTime)return;
   try{const p=await Notifications.requestPermissionsAsync();if(!p.granted)throw new Error("اجازه اعلان صادر نشد");
    const [y,m,d]=hearingDateParts(form.hearingDate),[hh,mm]=form.hearingTime.split(":").map(Number);
    const when=new Date(y,m-1,d,hh,mm);const mins=Math.max(0,Number(form.reminderMinutes)||0);const trigger=new Date(when.getTime()-mins*60000);
    if(trigger.getTime()>Date.now()){await Notifications.scheduleNotificationAsync({content:{title:"یادآوری جلسه رسیدگی",body:(form.subject||"پرونده")+" — "+(form.branch||"شعبه تعیین نشده")},trigger:{type:Notifications.SchedulableTriggerInputTypes.DATE,date:trigger}});}
   }catch(e){Alert.alert("یادآوری",String(e.message||e));}
 };
 const syncCalendar=async()=>{
   if(!form.syncCalendar||!form.hearingDate||!form.hearingTime)return;
   try{const p=await Calendar.requestCalendarPermissionsAsync();if(p.status!=="granted")throw new Error("دسترسی تقویم داده نشد");
    const calendars=await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);const cal=calendars.find(c=>c.allowsModifications);
    if(!cal)throw new Error("تقویم قابل ویرایش در دستگاه پیدا نشد");
    const [y,m,d]=hearingDateParts(form.hearingDate),[hh,mm]=form.hearingTime.split(":").map(Number);
    const start=new Date(y,m-1,d,hh,mm),end=new Date(start.getTime()+60*60000);
    await Calendar.createEventAsync(cal.id,{title:"جلسه رسیدگی: "+(form.subject||"پرونده"),startDate:start,endDate:end,notes:"موکل: "+form.client+" | شعبه: "+form.branch+" | شماره بایگانی: "+[form.archiveCouncil,form.archiveProsecutor,form.archiveTrial,form.archiveAppeal,form.archiveOther].filter(Boolean).join(" / "),timeZone: "Asia/Tehran"});
   }catch(e){Alert.alert("همگام‌سازی تقویم",String(e.message||e));}
 };
 const save=async()=>{if(!form.subject.trim()||!form.client.trim()){Alert.alert("اطلاعات ضروری","تکمیل موضوع پرونده و موکل الزامی است.");return;}
  const next=editing?cases.map(x=>x.id===form.id?form:x):[form,...cases];await persist(next);
  await setupReminder();await syncCalendar();setTab("پرونده‌ها");Alert.alert("ثبت پرونده","اطلاعات پرونده در حافظه محلی برنامه ذخیره شد.");
 };
 const dashboard=()=> <><View style={s.hero}><Text style={s.eyebrow}>سامانه مدیریت دفتر وکالت</Text><Text style={s.heroTitle}>دستیار هوشمند دفتر وکالت رحیمی</Text><Text style={s.heroSub}>مدیریت پرونده، اسناد، مواعد و جلسات</Text></View><View style={s.stats}><View style={s.stat}><Text style={s.statNum}>{cases.length}</Text><Text style={s.muted}>پرونده ثبت‌شده</Text></View><View style={s.stat}><Text style={s.statNum}>{cases.filter(x=>x.hearingDate).length}</Text><Text style={s.muted}>دارای نوبت رسیدگی</Text></View></View><Btn primary onPress={newCase}>＋ ثبت پرونده جدید</Btn><Btn onPress={()=>setTab("پرونده‌ها")}>مشاهده پرونده‌ها</Btn><Text style={s.note}>اطلاعات در این نسخه روی همین دستگاه ذخیره می‌شود؛ همگام‌سازی ابری و دسترسی چندکاربره هنوز فعال نیست.</Text></>;
 const formScreen=()=> <><Text style={s.pageTitle}>{editing?"ویرایش پرونده":"پرونده جدید"}</Text><Section title="اطلاعات اصلی"><Field label="موضوع پرونده *" value={form.subject} onChangeText={v=>set("subject",v)}/><Field label="موکل *" value={form.client} onChangeText={v=>set("client",v)}/><Field label="شماره بایگانی شورا" value={form.archiveCouncil} onChangeText={v=>set("archiveCouncil",v)}/><Field label="شماره بایگانی دادسرا" value={form.archiveProsecutor} onChangeText={v=>set("archiveProsecutor",v)}/><Field label="شماره بایگانی دادگاه بدوی" value={form.archiveTrial} onChangeText={v=>set("archiveTrial",v)}/><Field label="شماره بایگانی دادگاه تجدیدنظر" value={form.archiveAppeal} onChangeText={v=>set("archiveAppeal",v)}/><Field label="شماره بایگانی سایر مراجع" value={form.archiveOther} onChangeText={v=>set("archiveOther",v)}/><Field label="شعبه" value={form.branch} onChangeText={v=>set("branch",v)}/><Field label="کد رهگیری دادخواست" value={form.trackingCode} onChangeText={v=>set("trackingCode",v)}/></Section>
 <Section title="اسناد و فایل‌های پرونده">{FILE_GROUPS.map(g=><View key={g} style={s.fileRow}><View style={{flex:1}}><Text style={s.fileTitle}>{g}</Text><Text style={s.muted}>{(form.files?.[g]||[]).length} فایل انتخاب‌شده</Text>{(form.files?.[g]||[]).map((f,i)=><Text key={i} style={s.fileName}>• {f.name}</Text>)}</View><Btn onPress={()=>pickFiles(g)}>افزودن فایل</Btn></View>)}</Section>
 <Section title="نوبت رسیدگی و یادآوری"><Field label="تاریخ رسیدگی شمسی (YYYY/MM/DD)" value={form.hearingDate} onChangeText={v=>set("hearingDate",v)} placeholder="1405/09/20"/><Field label="ساعت رسیدگی (HH:MM)" value={form.hearingTime} onChangeText={v=>set("hearingTime",v)} placeholder="09:30"/><Field label="نوع جلسه رسیدگی" value={form.hearingType} onChangeText={v=>set("hearingType",v)}/><View style={s.switchRow}><Text style={s.label}>فعال‌سازی آلارم و یادآوری</Text><Switch value={form.reminder} onValueChange={v=>set("reminder",v)}/></View>{form.reminder&&<Field label="چند دقیقه قبل از جلسه یادآوری شود؟" value={form.reminderMinutes} onChangeText={v=>set("reminderMinutes",v)} keyboardType="numeric"/>}<View style={s.switchRow}><Text style={s.label}>افزودن جلسه به تقویم دستگاه</Text><Switch value={form.syncCalendar} onValueChange={v=>set("syncCalendar",v)}/></View><Text style={s.note}>رویداد در تقویم قابل ویرایش دستگاه ثبت می‌شود. نمایش تاریخ شمسی به تنظیمات تقویم گوشی بستگی دارد.</Text></Section>
 <Section title="اطلاعات تکمیلی پرونده">{EXTRA_FIELDS.map(([label,key])=><Field key={key} label={label} value={form[key]} onChangeText={v=>set(key,v)} multiline={["internalNotes","description","keyEvidence","witnesses"].includes(key)}/>)}</Section>
 <Btn primary onPress={save}>ذخیره پرونده</Btn><Btn onPress={()=>setTab("پرونده‌ها")}>انصراف</Btn></>;
 const listScreen=()=> <><View style={s.pageHead}><Text style={s.pageTitle}>پرونده‌ها</Text><Btn primary onPress={newCase}>＋ پرونده جدید</Btn></View><TextInput value={query} onChangeText={setQuery} placeholder="جست‌وجوی موضوع، موکل، شعبه یا کد رهگیری" style={s.input}/>{filtered.map(x=><TouchableOpacity key={x.id} onPress={()=>editCase(x)} style={s.card}><Text style={s.cardTitle}>{x.subject}</Text><Text style={s.muted}>موکل: {x.client}</Text><Text style={s.muted}>شعبه: {x.branch||"ثبت نشده"}</Text><Text style={s.muted}>نوبت: {x.hearingDate||"تعیین نشده"} {x.hearingTime||""}</Text><Text style={s.link}>برای مشاهده و ویرایش لمس کنید</Text></TouchableOpacity>)}</>;
 const calendarScreen=()=> <><Text style={s.pageTitle}>تقویم و جلسات</Text>{cases.filter(x=>x.hearingDate).map(x=><View key={x.id} style={s.card}><Text style={s.cardTitle}>{x.subject}</Text><Text style={s.muted}>{x.hearingDate} — {x.hearingTime}</Text><Text style={s.muted}>{x.branch}</Text></View>)}<Text style={s.note}>تاریخ شمسی به تاریخ میلادی تبدیل و با منطقه زمانی تهران در تقویم دستگاه ثبت می‌شود؛ نمایش شمسی به تنظیمات تقویم گوشی بستگی دارد.</Text></>;
 const generic=(title,desc,rows)=><><Text style={s.pageTitle}>{title}</Text><View style={s.card}><Text style={s.cardTitle}>{desc}</Text></View>{rows.map(x=><View key={x} style={s.card}><Text style={s.cardTitle}>{x}</Text></View>)}</>;
 let content=tab==="خانه"?dashboard():tab==="پرونده‌ها"?listScreen():tab==="فرم پرونده"?formScreen():tab==="تقویم"?calendarScreen():generic(tab,"بخش در حال توسعه",["مدیریت و دسته‌بندی","جست‌وجو و گزارش‌گیری","تنظیمات دسترسی"]);
 return <SafeAreaView style={s.safe}><StatusBar backgroundColor={C.navy} barStyle="light-content"/><View style={s.top}><Text style={s.brand}>RAHIMI | LAW OFFICE</Text><Text style={s.topSmall}>سامانه داخلی دفتر</Text></View><ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">{content}</ScrollView><ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.nav} contentContainerStyle={s.navInner}>{["خانه","پرونده‌ها","تقویم","اسناد","مالی","هوش مصنوعی","تنظیمات"].map(t=><TouchableOpacity key={t} onPress={()=>setTab(t)} style={[s.navItem,tab===t&&s.navActive]}><Text style={[s.navText,tab===t&&s.navTextActive]}>{t}</Text></TouchableOpacity>)}</ScrollView></SafeAreaView>;
}
const s=StyleSheet.create({safe:{flex:1,backgroundColor:C.bg},top:{backgroundColor:C.navy,padding:15,flexDirection:"row",justifyContent:"space-between"},brand:{color:"#fff",fontWeight:"800"},topSmall:{color:"#D8C7A5",fontSize:11},body:{padding:15,paddingBottom:30},hero:{backgroundColor:C.navy2,borderRadius:17,padding:20,marginBottom:15},eyebrow:{color:"#D8C7A5",fontSize:12},heroTitle:{color:"#fff",fontSize:22,fontWeight:"800",marginTop:9},heroSub:{color:"#DCE4ED",marginTop:7,fontSize:12},stats:{flexDirection:"row",gap:10,marginBottom:15},stat:{flex:1,backgroundColor:"#fff",padding:16,borderRadius:13,alignItems:"center"},statNum:{fontSize:25,color:C.navy,fontWeight:"800"},muted:{fontSize:12,color:C.muted,marginTop:4},pageTitle:{fontSize:21,color:C.navy,fontWeight:"800",marginBottom:14},section:{backgroundColor:"#fff",borderRadius:14,borderWidth:1,borderColor:C.line,padding:13,marginBottom:13},sectionTitle:{fontSize:15,color:C.navy,fontWeight:"800",marginBottom:8},field:{marginBottom:8},label:{fontSize:12,color:C.ink,fontWeight:"700",marginBottom:5},input:{backgroundColor:"#fff",borderWidth:1,borderColor:C.line,borderRadius:9,padding:11,color:C.ink,minHeight:44},multiline:{minHeight:82,textAlignVertical:"top"},btn:{borderWidth:1,borderColor:C.gold,borderRadius:9,paddingVertical:10,paddingHorizontal:12,alignItems:"center",justifyContent:"center",marginVertical:5},primary:{backgroundColor:C.navy,borderColor:C.navy},btnText:{fontSize:12,color:C.navy,fontWeight:"700"},fileRow:{flexDirection:"row",alignItems:"center",borderBottomWidth:1,borderColor:C.line,paddingVertical:8},fileTitle:{fontSize:13,color:C.ink,fontWeight:"700"},fileName:{fontSize:11,color:C.muted,marginTop:3},switchRow:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingVertical:8},note:{fontSize:11,color:C.muted,lineHeight:19,marginVertical:8},card:{backgroundColor:"#fff",borderRadius:13,borderWidth:1,borderColor:C.line,padding:14,marginBottom:10},cardTitle:{fontSize:14,color:C.ink,fontWeight:"800"},link:{fontSize:11,color:C.blue,marginTop:8},pageHead:{flexDirection:"row",alignItems:"center",justifyContent:"space-between"},nav:{maxHeight:60,backgroundColor:C.navy},navInner:{alignItems:"center"},navItem:{paddingHorizontal:13,paddingVertical:17,borderBottomWidth:3,borderBottomColor:"transparent"},navActive:{borderBottomColor:C.gold},navText:{color:"#D5DEE8",fontSize:11},navTextActive:{color:"#fff",fontWeight:"800"}});
