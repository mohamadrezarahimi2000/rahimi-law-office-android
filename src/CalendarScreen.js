import React,{useMemo,useState} from "react";
import {View,Text,TextInput,TouchableOpacity,ScrollView,Switch,Alert,Share,Platform} from "react-native";
import * as Notifications from "expo-notifications";
import * as Calendar from "expo-calendar";
import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";
import {parseJalaliDate,parseTime,formatJalaliDate,gregorianToJalali,jalaliToGregorian,jalaliMonthLength,eventIntervalsConflict,toLocalDateTime} from "./calendarUtils";\nimport JalaliDateTimeField from "./JalaliDateTimeField";
const navy="#14243A",gold="#B99A61",line="#E4E9EF",muted="#718096";
const TYPES=["جلسه دادگاه","مشاوره","مهلت قانونی","ملاقات موکل","کار اداری","سایر"];
const STATUSES=["برنامه‌ریزی‌شده","برگزارشده","تعویق‌شده","لغوشده"];
const blank=()=>({id:"",title:"",type:"جلسه دادگاه",caseId:"",date:"",start:"09:00",end:"10:00",place:"",court:"",address:"",branch:"",notes:"",status:"برنامه‌ریزی‌شده",repeat:"بدون تکرار",reminders:[1440,120,30],syncDevice:false});
const fa=n=>String(n).replace(/\d/g,d=>"۰۱۲۳۴۵۶۷۸۹"[+d]);
const Card=({children,style})=><View style={[{backgroundColor:"#fff",borderWidth:1,borderColor:line,borderRadius:12,padding:12,marginBottom:9},style]}>{children}</View>;
const Btn=({label,onPress,active=false})=><TouchableOpacity onPress={onPress} style={{padding:10,borderRadius:9,borderWidth:1,borderColor:active?navy:gold,backgroundColor:active?navy:"#fff",margin:3}}><Text style={{color:active?"#fff":navy,fontWeight:"700",fontSize:12}}>{label}</Text></TouchableOpacity>;
const Input=({label,value,onChangeText,placeholder,multi=false})=><View style={{marginBottom:8}}><Text style={{color:navy,fontSize:12,fontWeight:"700",marginBottom:4}}>{label}</Text><TextInput value={value||""} onChangeText={onChangeText} placeholder={placeholder||label} multiline={multi} textAlign="right" style={{borderWidth:1,borderColor:line,borderRadius:8,padding:10,minHeight:42,color:navy,textAlignVertical:multi?"top":"center"}}/></View>;
export default function CalendarScreen({events=[],setEvents,cases=[]}){
 const now=new Date(),jyNow=gregorianToJalali(now.getFullYear(),now.getMonth()+1,now.getDate());
 const [view,setView]=useState("ماه"),[year,setYear]=useState(jyNow[0]),[month,setMonth]=useState(jyNow[1]),[selected,setSelected]=useState(`${jyNow[0]}/${String(jyNow[1]).padStart(2,"0")}/${String(jyNow[2]).padStart(2,"0")}`);
 const [form,setForm]=useState(blank()),[editing,setEditing]=useState(false),[showForm,setShowForm]=useState(false),[filter,setFilter]=useState("همه"),[caseFilter,setCaseFilter]=useState("همه");
 const patch=(k,v)=>setForm(x=>({...x,[k]:v}));
 const monthNames=["فروردین","اردیبهشت","خرداد","تیر","مرداد","شهریور","مهر","آبان","آذر","دی","بهمن","اسفند"];
 const dateEvents=useMemo(()=>events.filter(e=>(filter==="همه"||e.type===filter)&&(caseFilter==="همه"||e.caseId===caseFilter)).sort((a,b)=>a.startAt.localeCompare(b.startAt)),[events,filter,caseFilter]);
 const byDate=useMemo(()=>{const o={};dateEvents.forEach(e=>{const key=e.jalaliDate||"";(o[key]||(o[key]=[])).push(e);});return o;},[dateEvents]);
 const dayCells=useMemo(()=>{const first=jalaliToGregorian(year,month,1);const offset=(new Date(Date.UTC(first[0],first[1]-1,first[2])).getUTCDay()+1)%7;return [...Array(offset).fill(null),...Array.from({length:jalaliMonthLength(year,month)},(_,i)=>i+1)];},[year,month]);
 const selectedEvents=byDate[selected]||[];
 const changeMonth=delta=>{let m=month+delta,y=year;if(m<1){m=12;y--;}if(m>12){m=1;y++;}setMonth(m);setYear(y);setSelected(`${y}/${String(m).padStart(2,"0")}/01`);};
 const toEventDate=(date,time)=>{const d=toLocalDateTime(date,time);return d;};
 const saveEvent=async()=>{
  try{
   if(!form.title.trim())throw new Error("عنوان رویداد الزامی است.");
   const start=toEventDate(form.date,form.start),end=toEventDate(form.date,form.end);
   if(end<=start)throw new Error("ساعت پایان باید بعد از ساعت شروع باشد.");
   const candidate={...form,startAt:start.toISOString(),endAt:end.toISOString()};
   const conflicts=eventIntervalsConflict(candidate,events,editing?form.id:undefined);
   if(conflicts.length){Alert.alert("تداخل زمانی",`این رویداد با «${conflicts[0].title}» هم‌زمان است. با وجود تداخل ذخیره شود؟`,[{text:"انصراف",style:"cancel"},{text:"ذخیره با تداخل",onPress:()=>commit(candidate)}]);return;}
   await commit(candidate);
  }catch(e){Alert.alert("بررسی اطلاعات",e.message||"اطلاعات رویداد معتبر نیست.");}
 };
 const commit=async candidate=>{
  let rows=[];
  const base={...candidate,id:candidate.id||String(Date.now()),jalaliDate:candidate.date};
  if(!editing&&candidate.repeat!=="بدون تکرار"){
   for(let i=0;i<12;i++){
    const baseDate=parseJalaliDate(candidate.date);let ny=baseDate.jy,nm=baseDate.jm,nd=baseDate.jd;
    if(candidate.repeat==="هفتگی"){const g=jalaliToGregorian(ny,nm,nd);const d=new Date(Date.UTC(g[0],g[1]-1,g[2]+7*i));[ny,nm,nd]=gregorianToJalali(d.getUTCFullYear(),d.getUTCMonth()+1,d.getUTCDate());}
    else{nm+=i;ny+=Math.floor((nm-1)/12);nm=((nm-1)%12)+1;nd=Math.min(nd,jalaliMonthLength(ny,nm));}
    const jal=[ny,nm,nd];
    const date=`${jal[0]}/${String(jal[1]).padStart(2,"0")}/${String(jal[2]).padStart(2,"0")}`;
    const st=toEventDate(date,candidate.start),en=toEventDate(date,candidate.end);
    rows.push({...base,id:base.id+"_"+i,date,jalaliDate:date,startAt:st.toISOString(),endAt:en.toISOString(),repeatIndex:i});
   }
  }else rows=[base];
  const next=editing?events.map(e=>e.id===base.id?base:e):[...events,...rows];
  setEvents(next);setShowForm(false);setForm(blank());
  for(const e of rows) await scheduleReminders(e);
  for(const e of rows) if(e.syncDevice) await syncDevice(e);
 };
 const scheduleReminders=async e=>{
  if(!e.reminders?.length)return;
  try{const p=await Notifications.requestPermissionsAsync();if(!p.granted)return;
   for(const mins of e.reminders){const trigger=new Date(new Date(e.startAt).getTime()-mins*60000);if(trigger>new Date())await Notifications.scheduleNotificationAsync({content:{title:e.title,body:`${e.jalaliDate} ساعت ${e.start}`},trigger:{type:Notifications.SchedulableTriggerInputTypes.DATE,date:trigger}});}
  }catch(_){}
 };
 const syncDevice=async e=>{
  try{const p=await Calendar.requestCalendarPermissionsAsync();if(p.status!=="granted")return;
   const cs=await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT),cal=cs.find(x=>x.allowsModifications);if(!cal)return;
   await Calendar.createEventAsync(cal.id,{title:e.title,startDate:new Date(e.startAt),endDate:new Date(e.endAt),location:e.address||e.place,notes:e.notes,timeZone:"Asia/Tehran"});
  }catch(_){}
 };
 const edit=e=>{setForm({...blank(),...e,date:e.jalaliDate||e.date,repeat:"بدون تکرار"});setEditing(true);setShowForm(true);};
 const remove=e=>Alert.alert("حذف رویداد",`رویداد «${e.title}» حذف شود؟`,[{text:"انصراف",style:"cancel"},{text:"حذف",style:"destructive",onPress:()=>setEvents(events.filter(x=>x.id!==e.id))}]);
 const status=e=>Alert.alert("وضعیت رویداد", "وضعیت جدید را انتخاب کنید.",STATUSES.map(v=>({text:v,onPress:()=>setEvents(events.map(x=>x.id===e.id?{...x,status:v}:x))})).concat([{text:"انصراف",style:"cancel"}]));
 const exportICS=async()=>{
  const stamp=d=>new Date(d).toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");
  const esc=s=>String(s||"").replaceAll("\\","\\\\").replaceAll("\r\n","\\n").replaceAll("\n","\\n").replaceAll(",","\\,").replaceAll(";","\\;");
  const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//RAHIMI LAW OFFICE//FA","CALSCALE:GREGORIAN"];
  dateEvents.forEach(e=>lines.push("BEGIN:VEVENT","UID:"+e.id+"@rahimivakil1.ir","DTSTART:"+stamp(e.startAt),"DTEND:"+stamp(e.endAt),"SUMMARY:"+esc(e.title),"DESCRIPTION:"+esc(e.notes),"LOCATION:"+esc(e.address||e.place),"END:VEVENT"));
  lines.push("END:VCALENDAR");
  try{
   if(!FileSystem.cacheDirectory||!(await Sharing.isAvailableAsync()))throw new Error("اشتراک‌گذاری فایل در این دستگاه در دسترس نیست.");
   const uri=FileSystem.cacheDirectory+"rahimi-calendar.ics";
   await FileSystem.writeAsStringAsync(uri,lines.join("\r\n"),{encoding:FileSystem.EncodingType.UTF8});
   await Sharing.shareAsync(uri,{mimeType:"text/calendar",dialogTitle:"خروجی تقویم"});
  }catch(e){Alert.alert("خروجی تقویم",e.message||"ساخت فایل ICS انجام نشد.");}
 };
 const openNew=()=>{setForm({...blank(),date:selected});setEditing(false);setShowForm(true);};
 const eventCard=e=><Card key={e.id}><Text style={{color:navy,fontWeight:"800",fontSize:14}}>{e.title}</Text><Text style={{color:muted,fontSize:12,marginTop:4}}>{e.type} · {e.start} تا {e.end} · {e.jalaliDate}</Text><Text style={{color:muted,fontSize:12}}>{e.branch||e.court||e.place||""}</Text><Text style={{color:muted,fontSize:12}}>پرونده مرتبط: {cases.find(c=>c.id===e.caseId)?.subject||"بدون پرونده مرتبط"}</Text><Text style={{color:muted,fontSize:12}}>وضعیت: {e.status}</Text><View style={{flexDirection:"row",flexWrap:"wrap",marginTop:7}}><Btn label="ویرایش" onPress={()=>edit(e)}/><Btn label="تغییر وضعیت" onPress={()=>status(e)}/><Btn label="حذف" onPress={()=>remove(e)}/></View></Card>;
 const eventForm=()=> <Card><Text style={{fontSize:17,fontWeight:"800",color:navy,marginBottom:10}}>{editing?"ویرایش رویداد":"ثبت رویداد جدید"}</Text><Input label="عنوان رویداد *" value={form.title} onChangeText={v=>patch("title",v)}/><Text style={{color:navy,fontWeight:"700",fontSize:12}}>نوع رویداد</Text><View style={{flexDirection:"row",flexWrap:"wrap"}}>{TYPES.map(t=><Btn key={t} label={t} active={form.type===t} onPress={()=>patch("type",t)}/>)}</View><JalaliDateTimeField label="تاریخ شمسی" date={form.date} onDateChange={v=>patch("date",v)} withTime={false}/><View style={{flexDirection:"row",gap:8}}><View style={{flex:1}}><Input label="شروع" value={form.start} onChangeText={v=>patch("start",v)}/></View><View style={{flex:1}}><Input label="پایان" value={form.end} onChangeText={v=>patch("end",v)}/></View></View><Text style={{color:navy,fontSize:12,fontWeight:"700"}}>پرونده مرتبط (اختیاری)</Text><View style={{flexDirection:"row",flexWrap:"wrap"}}><Btn label="بدون پرونده" active={!form.caseId} onPress={()=>patch("caseId","")}/>{cases.map(c=><Btn key={c.id} label={c.subject} active={form.caseId===c.id} onPress={()=>patch("caseId",c.id)}/>)}</View><Input label="مرجع / دادگاه" value={form.court} onChangeText={v=>patch("court",v)}/><Input label="شماره شعبه" value={form.branch} onChangeText={v=>patch("branch",v)}/><Input label="محل / نشانی" value={form.address} onChangeText={v=>patch("address",v)}/><Input label="یادداشت" value={form.notes} onChangeText={v=>patch("notes",v)} multi/><Text style={{color:navy,fontSize:12,fontWeight:"700"}}>تکرار رویداد</Text><View style={{flexDirection:"row",flexWrap:"wrap"}}>{["بدون تکرار","هفتگی","ماهانه"].map(v=><Btn key={v} label={v} active={form.repeat===v} onPress={()=>patch("repeat",v)}/>)}</View><Text style={{color:navy,fontSize:12,fontWeight:"700",marginTop:8}}>یادآورهای مستقل</Text>{[{v:1440,t:"یک روز قبل"},{v:120,t:"دو ساعت قبل"},{v:30,t:"سی دقیقه قبل"}].map(x=><View key={x.v} style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingVertical:5}}><Text style={{color:navy}}>{x.t}</Text><Switch value={form.reminders.includes(x.v)} onValueChange={on=>patch("reminders",on?[...form.reminders,x.v]:form.reminders.filter(n=>n!==x.v))}/></View>)}<View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingVertical:5}}><Text style={{color:navy,fontSize:12}}>ثبت در تقویم دستگاه</Text><Switch value={form.syncDevice} onValueChange={v=>patch("syncDevice",v)}/></View><Text style={{color:muted,fontSize:11}}>رویداد تکرارشونده در این نسخه برای ۱۲ نوبت آینده ایجاد می‌شود. مهلت قانونی: تاریخ و تعداد روز را خودتان تعیین کنید؛ برنامه قاعده قانونی را مفروض نمی‌گیرد.</Text><View style={{flexDirection:"row",justifyContent:"space-between",marginTop:10}}><Btn label="ذخیره رویداد" active onPress={saveEvent}/><Btn label="انصراف" onPress={()=>setShowForm(false)}/></View></Card>;
 return <ScrollView contentContainerStyle={{paddingBottom:30}}><Text style={{fontSize:21,fontWeight:"800",color:navy,marginBottom:10}}>تقویم و جلسات</Text>{showForm?eventForm():<><View style={{flexDirection:"row",justifyContent:"space-between",alignItems:"center",marginBottom:8}}><Btn label="‹ ماه قبل" onPress={()=>changeMonth(-1)}/><Text style={{fontSize:16,fontWeight:"800",color:navy}}>{monthNames[month-1]} {fa(year)}</Text><Btn label="ماه بعد ›" onPress={()=>changeMonth(1)}/></View><View style={{flexDirection:"row",justifyContent:"space-around",marginBottom:5}}>{["ش","ی","د","س","چ","پ","ج"].map(d=><Text key={d} style={{width:"13%",textAlign:"center",color:muted,fontWeight:"700"}}>{d}</Text>)}</View><View style={{flexDirection:"row",flexWrap:"wrap"}}>{dayCells.map((d,i)=>{const key=d?`${year}/${String(month).padStart(2,"0")}/${String(d).padStart(2,"0")}`:"";const has=!!byDate[key]?.length;return <TouchableOpacity key={i} onPress={()=>d&&setSelected(key)} style={{width:"14.28%",height:48,alignItems:"center",justifyContent:"center",backgroundColor:key===selected?"#E8EEF5":"transparent",borderRadius:8}}><Text style={{color:d?navy:"#fff",fontWeight:key===selected?"900":"500"}}>{d?fa(d):""}</Text>{has&&<View style={{width:5,height:5,borderRadius:3,backgroundColor:gold,marginTop:2}}/>}</TouchableOpacity>;})}</View><View style={{flexDirection:"row",flexWrap:"wrap",marginVertical:8}}>{["ماه","هفته","روز"].map(v=><Btn key={v} label={v} active={view===v} onPress={()=>setView(v)}/>) }<Btn label="＋ رویداد" active onPress={openNew}/><Btn label="خروجی ICS" onPress={exportICS}/></View><View style={{flexDirection:"row",flexWrap:"wrap"}}><Btn label="همه انواع" active={filter==="همه"} onPress={()=>setFilter("همه")}/>{TYPES.map(t=><Btn key={t} label={t} active={filter===t} onPress={()=>setFilter(t)}/>)}</View><View style={{flexDirection:"row",flexWrap:"wrap",marginBottom:8}}><Btn label="همه پرونده‌ها" active={caseFilter==="همه"} onPress={()=>setCaseFilter("همه")}/>{cases.map(c=><Btn key={c.id} label={c.subject} active={caseFilter===c.id} onPress={()=>setCaseFilter(c.id)}/>)}</View><Text style={{color:navy,fontWeight:"800",marginVertical:8}}>{view==="روز"?"دستور کار روزانه":view==="هفته"?"رویدادهای هفته انتخابی":"رویدادهای "+selected}</Text>{(view==="روز"?selectedEvents:view==="هفته"?dateEvents.filter(e=>{try{const d=parseJalaliDate(e.jalaliDate).date,base=parseJalaliDate(selected).date;const start=new Date(base);start.setUTCDate(start.getUTCDate()-((start.getUTCDay()+1)%7));const end=new Date(start);end.setUTCDate(end.getUTCDate()+7);return d>=start&&d<end;}catch(_){return false;}}):selectedEvents).map(eventCard)}{(view==="روز"?selectedEvents:dateEvents).length===0&&<Text style={{color:muted,marginVertical:12}}>برای این بازه رویدادی ثبت نشده است.</Text>}<Card><Text style={{fontSize:12,color:navy,fontWeight:"800"}}>راهنمای مهلت قانونی</Text><Text style={{fontSize:11,color:muted,marginTop:5,lineHeight:19}}>مدت مهلت را از متن قانون و ابلاغیه راستی‌آزمایی کنید. مبنای آغاز، روزهای قابل احتساب و تعطیلات را خودتان تعیین کنید؛ این تقویم محاسبه حقوقی خودکار و قطعی انجام نمی‌دهد.</Text></Card></>}</ScrollView>;
}
