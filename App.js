import React, { useMemo, useState } from "react";
import {
  SafeAreaView, View, Text, ScrollView, TouchableOpacity, TextInput,
  StatusBar, StyleSheet, Alert, I18nManager
} from "react-native";

I18nManager.allowRTL(true);
I18nManager.forceRTL(true);

const C = { navy:"#14243A", navy2:"#203650", gold:"#B99A61", bg:"#F4F6F9",
  card:"#FFFFFF", ink:"#182536", muted:"#718096", line:"#E4E9EF",
  green:"#16845B", red:"#B54747", blue:"#356AA0" };

const initialCases = [
  {id:"1405/۱۲۳", title:"مطالبه وجه و خسارت", client:"موکل نمونه ۱", court:"شعبه ۲ دادگاه حقوقی", status:"در جریان"},
  {id:"1405/۰۸۷", title:"الزام به تنظیم سند رسمی", client:"موکل نمونه ۲", court:"شعبه ۵ حقوقی", status:"در انتظار رسیدگی"},
  {id:"1405/۰۵۱", title:"دفاع در پرونده کیفری", client:"موکل نمونه ۳", court:"شعبه ۱۰۱ کیفری", status:"نیازمند پیگیری"}
];
const clients = [
  {name:"موکل نمونه ۱", phone:"—", count:2},
  {name:"موکل نمونه ۲", phone:"—", count:1},
  {name:"موکل نمونه ۳", phone:"—", count:1}
];

function Btn({children,onPress,primary=false}) {
  return <TouchableOpacity onPress={onPress} style={[s.btn, primary && s.btnPrimary]}>
    <Text style={[s.btnText, primary && {color:"#fff"}]}>{children}</Text>
  </TouchableOpacity>
}
function Card({children,style}) { return <View style={[s.card,style]}>{children}</View> }
function Label({children}) { return <Text style={s.label}>{children}</Text> }

export default function App() {
  const [tab,setTab] = useState("خانه");
  const [cases,setCases] = useState(initialCases);
  const [query,setQuery] = useState("");
  const [newTitle,setNewTitle] = useState("");
  const [newClient,setNewClient] = useState("");
  const [showAdd,setShowAdd] = useState(false);
  const filtered = useMemo(()=>cases.filter(x=>(x.title+x.client+x.id).includes(query)),[cases,query]);

  const addCase = () => {
    if (!newTitle.trim() || !newClient.trim()) return Alert.alert("اطلاعات ناقص","عنوان پرونده و نام موکل را وارد کنید.");
    setCases([{id:`نمونه/${cases.length+1}`,title:newTitle,client:newClient,court:"تعیین نشده",status:"جدید"},...cases]);
    setNewTitle(""); setNewClient(""); setShowAdd(false); setTab("پرونده‌ها");
  };

  const dashboard = () => <>
    <View style={s.hero}>
      <Text style={s.eyebrow}>سامانه مدیریت دفتر وکالت</Text>
      <Text style={s.heroTitle}>دستیار هوشمند دفتر وکالت رحیمی</Text>
      <Text style={s.heroSub}>داشبورد مدیریتی • نسخه اولیه نمایشی</Text>
    </View>
    <View style={s.stats}>
      {[[ "پرونده‌ها",cases.length ],[ "موکلین",clients.length ],[ "پیگیری امروز","۳" ],[ "اسناد","۱۲" ]].map(([a,b])=><Card style={s.stat} key={a}><Text style={s.statNum}>{b}</Text><Text style={s.statLabel}>{a}</Text></Card>)}
    </View>
    <Label>دسترسی سریع</Label>
    <View style={s.quick}>
      {["ثبت پرونده","ثبت موکل","تقویم جلسات","اسناد و قراردادها"].map((x,i)=><TouchableOpacity key={x} style={s.quickItem} onPress={()=>setTab(["پرونده‌ها","موکلین","تقویم","اسناد"][i])}><Text style={s.quickIcon}>{["＋","♙","▦","▤"][i]}</Text><Text style={s.quickText}>{x}</Text></TouchableOpacity>)}
    </View>
    <Label>پیگیری‌های نزدیک</Label>
    <Card><Text style={s.rowTitle}>بررسی مهلت پاسخ به اخطار</Text><Text style={s.muted}>پرونده نمونه • امروز</Text><View style={s.separator}/><Text style={s.rowTitle}>آماده‌سازی مدارک جلسه</Text><Text style={s.muted}>پرونده نمونه • فردا</Text></Card>
    <Text style={s.note}>اطلاعات نمایش‌داده‌شده نمونه است و در این نسخه به سرور یا سامانه قضایی متصل نیست.</Text>
  </>;

  const caseScreen = () => <>
    <View style={s.pageHead}><Text style={s.pageTitle}>مدیریت پرونده‌ها</Text><Btn primary onPress={()=>setShowAdd(!showAdd)}>＋ پرونده جدید</Btn></View>
    {showAdd && <Card>
      <Label>عنوان پرونده</Label><TextInput value={newTitle} onChangeText={setNewTitle} placeholder="عنوان یا خواسته پرونده" style={s.input}/>
      <Label>نام موکل</Label><TextInput value={newClient} onChangeText={setNewClient} placeholder="نام موکل" style={s.input}/>
      <Btn primary onPress={addCase}>ثبت پرونده</Btn>
    </Card>}
    <TextInput value={query} onChangeText={setQuery} placeholder="جست‌وجوی عنوان، موکل یا شماره پرونده" style={s.search}/>
    {filtered.map((x,i)=><Card key={x.id+i}>
      <View style={s.between}><Text style={s.caseId}>{x.id}</Text><Text style={s.pill}>{x.status}</Text></View>
      <Text style={s.rowTitle}>{x.title}</Text><Text style={s.muted}>موکل: {x.client}</Text><Text style={s.muted}>مرجع: {x.court}</Text>
    </Card>)}
  </>;

  const clientScreen = () => <>
    <Text style={s.pageTitle}>مدیریت موکلین</Text>
    <TextInput placeholder="جست‌وجوی موکل" style={s.search}/>
    {clients.map((x,i)=><Card key={i}><Text style={s.rowTitle}>{x.name}</Text><Text style={s.muted}>شماره تماس: {x.phone}</Text><Text style={s.muted}>تعداد پرونده: {x.count}</Text></Card>)}
    <Btn onPress={()=>Alert.alert("نسخه نمایشی","فرم کامل ثبت موکل در نسخه بعدی تکمیل می‌شود.")}>＋ ثبت موکل جدید</Btn>
  </>;

  const generic = (title,desc,items) => <>
    <Text style={s.pageTitle}>{title}</Text><Card><Text style={s.rowTitle}>{desc}</Text></Card>
    {items.map((x,i)=><Card key={i}><Text style={s.rowTitle}>{x[0]}</Text><Text style={s.muted}>{x[1]}</Text></Card>)}
  </>;

  let content;
  if(tab==="خانه") content=dashboard();
  else if(tab==="پرونده‌ها") content=caseScreen();
  else if(tab==="موکلین") content=clientScreen();
  else if(tab==="تقویم") content=generic("تقویم و جلسات","مدیریت مواعد، جلسات و یادآورها",[["جلسه رسیدگی","امکان ثبت تاریخ، ساعت، شعبه و یادآور"],["مهلت‌های قانونی","ثبت مهلت و هشدار پیش از سررسید"],["وظایف دفتر","تخصیص پیگیری به مسئول مربوط"]]);
  else if(tab==="اسناد") content=generic("اسناد و قراردادها","بایگانی دیجیتال اسناد دفتر",[["اسناد پرونده","دسته‌بندی و جست‌وجوی فایل‌ها"],["قراردادها","ثبت نسخه‌ها و وضعیت امضا"],["الگوهای حقوقی","مدیریت نمونه‌متن‌ها و پیش‌نویس‌ها"]]);
  else if(tab==="مالی") content=generic("امور مالی","ثبت دریافتی‌ها، هزینه‌ها و مانده حساب",[["دریافت از موکل","ثبت مبلغ، تاریخ و بابت"],["هزینه‌های دفتر","ثبت هزینه و پیوست رسید"],["گزارش مالی","گزارش دوره‌ای درآمد و هزینه"]]);
  else if(tab==="هوش مصنوعی") content=generic("دستیار هوشمند حقوقی","محیط آماده اتصال به سرویس هوش مصنوعی",[["پژوهش حقوقی","جست‌وجو در منابع معتبر پس از اتصال سرویس"],["تنظیم پیش‌نویس","تهیه پیش‌نویس لایحه، دادخواست و قرارداد"],["کنترل استنادها","الزام به راستی‌آزمایی منابع پیش از استفاده"]]);
  else content=generic("تنظیمات و کاربران","مدیریت نقش‌ها، دسترسی‌ها و امنیت",[["مدیر دفتر","مدیریت کامل سامانه"],["وکیل و کارکنان","دسترسی بر اساس نقش"],["پنل موکل","مشاهده وضعیت پرونده و پیام‌ها"]]);

  const tabs=["خانه","پرونده‌ها","موکلین","تقویم","اسناد","مالی","هوش مصنوعی","تنظیمات"];
  return <SafeAreaView style={s.safe}>
    <StatusBar backgroundColor={C.navy} barStyle="light-content"/>
    <View style={s.top}><Text style={s.brand}>RAHIMI  |  LAW OFFICE</Text><Text style={s.topSmall}>سامانه داخلی دفتر</Text></View>
    <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">{content}</ScrollView>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.nav} contentContainerStyle={s.navInner}>
      {tabs.map(t=><TouchableOpacity key={t} onPress={()=>{setTab(t);setShowAdd(false)}} style={[s.navItem,tab===t&&s.navActive]}><Text style={[s.navText,tab===t&&s.navTextActive]}>{t}</Text></TouchableOpacity>)}
    </ScrollView>
  </SafeAreaView>;
}

const s=StyleSheet.create({
 safe:{flex:1,backgroundColor:C.bg},top:{backgroundColor:C.navy,paddingHorizontal:18,paddingVertical:13,flexDirection:"row",justifyContent:"space-between",alignItems:"center"},
 brand:{color:"#fff",fontWeight:"800",letterSpacing:1,fontSize:13},topSmall:{color:"#D8C7A5",fontSize:11},
 body:{padding:16,paddingBottom:28},hero:{backgroundColor:C.navy2,borderRadius:18,padding:20,marginBottom:16},
 eyebrow:{color:"#D8C7A5",fontSize:12,marginBottom:10},heroTitle:{color:"#fff",fontSize:22,fontWeight:"800",lineHeight:34},heroSub:{color:"#DCE4ED",fontSize:12,marginTop:8},
 stats:{flexDirection:"row",flexWrap:"wrap",gap:10,marginBottom:18},stat:{width:"48%",alignItems:"center",paddingVertical:16},statNum:{fontSize:25,color:C.navy,fontWeight:"800"},statLabel:{fontSize:12,color:C.muted,marginTop:5},
 card:{backgroundColor:C.card,borderRadius:14,padding:15,marginBottom:11,borderWidth:1,borderColor:C.line},
 label:{fontSize:13,color:C.navy,fontWeight:"700",marginBottom:8,marginTop:7},quick:{flexDirection:"row",flexWrap:"wrap",gap:10,marginBottom:17},
 quickItem:{width:"48%",backgroundColor:C.card,borderColor:C.line,borderWidth:1,borderRadius:14,padding:14,minHeight:88,justifyContent:"center"},
 quickIcon:{fontSize:22,color:C.gold,marginBottom:5},quickText:{fontSize:12,color:C.ink,fontWeight:"700"},
 rowTitle:{fontSize:14,color:C.ink,fontWeight:"700",marginBottom:6},muted:{fontSize:12,color:C.muted,marginTop:3},separator:{height:1,backgroundColor:C.line,marginVertical:12},
 note:{fontSize:11,color:C.muted,lineHeight:19,marginTop:4},pageHead:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",marginBottom:12},
 pageTitle:{fontSize:20,fontWeight:"800",color:C.navy,marginBottom:14},btn:{borderWidth:1,borderColor:C.gold,borderRadius:10,paddingVertical:10,paddingHorizontal:13,alignItems:"center",marginVertical:5},
 btnPrimary:{backgroundColor:C.navy,borderColor:C.navy},btnText:{fontSize:12,fontWeight:"700",color:C.navy},
 input:{borderWidth:1,borderColor:C.line,borderRadius:10,padding:11,marginBottom:10,textAlign:"right",backgroundColor:"#fff"},
 search:{borderWidth:1,borderColor:C.line,borderRadius:12,padding:12,marginBottom:13,textAlign:"right",backgroundColor:"#fff"},
 between:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",marginBottom:8},caseId:{fontSize:11,color:C.muted},pill:{backgroundColor:"#EEF3F8",color:C.blue,paddingHorizontal:9,paddingVertical:5,borderRadius:20,fontSize:10},
 nav:{maxHeight:62,backgroundColor:C.navy,borderTopWidth:1,borderColor:"#34485F"},navInner:{alignItems:"center",paddingHorizontal:5},
 navItem:{paddingHorizontal:13,paddingVertical:17,borderBottomWidth:3,borderBottomColor:"transparent"},navActive:{borderBottomColor:C.gold},navText:{color:"#D5DEE8",fontSize:11},navTextActive:{color:"#fff",fontWeight:"800"}
});
