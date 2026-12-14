import React, { useMemo, useState } from "react";
import { Alert, ScrollView, Switch, Text, TextInput, TouchableOpacity, View } from "react-native";
import * as Notifications from "expo-notifications";
import { toLocalDateTime } from "./calendarUtils";
import JalaliDateTimeField from "./JalaliDateTimeField";
import FileAttachment from "./FileAttachment";
import {pickAndCopyFiles} from "./fileUtils";

const C={navy:"#14243A",gold:"#B99A61",line:"#E4E9EF",muted:"#718096",red:"#B54747",green:"#16845B"};
const blank=()=>({id:"",title:"",description:"",dueDate:"",dueTime:"09:00",priority:"متوسط",status:"در حال انجام",caseId:"",reminder:true,reminderMinutes:"60",notificationId:null,files:[]});
const Btn=({label,onPress,primary=false,active=false})=><TouchableOpacity onPress={onPress} style={{padding:10,borderRadius:9,borderWidth:1,borderColor:primary||active?C.navy:C.gold,backgroundColor:primary?"#14243A":active?"#E8EEF5":"#fff",margin:3}}><Text style={{color:primary?"#fff":C.navy,fontWeight:"800",fontSize:12}}>{label}</Text></TouchableOpacity>;
const Field=({label,value,onChangeText,placeholder,multi=false,keyboardType})=><View style={{marginBottom:9}}><Text style={{color:C.navy,fontSize:12,fontWeight:"800",marginBottom:4}}>{label}</Text><TextInput value={value||""} onChangeText={onChangeText} placeholder={placeholder||label} multiline={multi} keyboardType={keyboardType} textAlign="right" style={{borderWidth:1,borderColor:C.line,borderRadius:9,padding:10,minHeight:42,color:C.navy,textAlignVertical:multi?"top":"center"}}/></View>;
const Card=({children})=><View style={{backgroundColor:"#fff",borderWidth:1,borderColor:C.line,borderRadius:12,padding:12,marginBottom:10}}>{children}</View>;

export default function TasksScreen({tasks=[],setTasks,cases=[],events=[],initialFilter="همه"}){
 const [form,setForm]=useState(blank());
 const [editing,setEditing]=useState(false);
 const [showForm,setShowForm]=useState(false);
 const [filter,setFilter]=useState(initialFilter);
 const [busy,setBusy]=useState(false);
 const patch=(key,value)=>setForm(old=>({...old,[key]:value}));
 const addFiles=async()=>{try{const picked=await pickAndCopyFiles();if(picked)setForm(old=>({...old,files:[...(old.files||[]),...picked]}));}catch(e){Alert.alert("افزودن فایل",e?.message||"افزودن فایل انجام نشد.");}};
 const visible=useMemo(()=>{
   const now=Date.now();
   return [...tasks].filter(task=>{
     const done=task.status==="انجام‌شده";
     const overdue=!done&&Number.isFinite(new Date(task.dueAt).getTime())&&new Date(task.dueAt).getTime()<now;
     if(filter==="در حال انجام")return !done;
     if(filter==="انجام‌شده")return done;
     if(filter==="سررسیدگذشته")return overdue;
     if(filter==="یادآوری‌دار")return !done&&task.reminder===true;
     return true;
   }).sort((a,b)=>(new Date(a.dueAt||0).getTime())-(new Date(b.dueAt||0).getTime()));
 },[tasks,filter]);
 const reset=()=>{setForm(blank());setEditing(false);setShowForm(false);};
 const save=async()=>{
   if(busy)return;
   setBusy(true);
   let notificationId=null;
   try{
     if(!form.title.trim())throw new Error("عنوان کار را وارد کنید.");
     const due=toLocalDateTime(form.dueDate,form.dueTime);
     if(!Number.isFinite(due.getTime()))throw new Error("تاریخ و ساعت معتبر نیست.");
     if(form.reminder){
       const permission=await Notifications.requestPermissionsAsync();
       if(permission.granted){
         const lead=Math.max(0,Number(form.reminderMinutes)||0);
         const trigger=new Date(due.getTime()-lead*60000);
         if(trigger.getTime()>Date.now()){
           notificationId=await Notifications.scheduleNotificationAsync({
             content:{title:"یادآوری کار در حال انجام",body:form.title.trim()},
             trigger:{type:Notifications.SchedulableTriggerInputTypes.DATE,date:trigger}
           });
         }
       }
     }
     const previousNotificationId=editing?form.notificationId:null;
     const row={...form,id:form.id||String(Date.now()),title:form.title.trim(),dueAt:due.toISOString(),notificationId};
     const next=editing?tasks.map(x=>x.id===row.id?row:x):[...tasks,row];
     await setTasks(next);
     if(previousNotificationId){try{await Notifications.cancelScheduledNotificationAsync(previousNotificationId);}catch(e){}}
     reset();
   }catch(e){
     if(notificationId){try{await Notifications.cancelScheduledNotificationAsync(notificationId);}catch(cancelError){}}
     Alert.alert("ذخیره کار",e?.message||"ذخیره اطلاعات انجام نشد.");
   }finally{setBusy(false);}
 };
 const edit=task=>{setForm({...blank(),...task});setEditing(true);setShowForm(true);};
 const complete=async task=>{
   try{
     await setTasks(tasks.map(x=>x.id===task.id?{...x,status:"انجام‌شده",notificationId:null,completedAt:new Date().toISOString()}:x));
     if(task.notificationId){try{await Notifications.cancelScheduledNotificationAsync(task.notificationId);}catch(e){}}
   }catch(e){Alert.alert("به‌روزرسانی کار",e?.message||"ذخیره وضعیت انجام کار ناموفق بود.");}
 };
 const remove=task=>Alert.alert("حذف کار","این کار حذف شود؟",[
   {text:"انصراف",style:"cancel"},
   {text:"حذف",style:"destructive",onPress:async()=>{try{await setTasks(tasks.filter(x=>x.id!==task.id));if(task.notificationId){try{await Notifications.cancelScheduledNotificationAsync(task.notificationId);}catch(e){}}}catch(e){Alert.alert("حذف کار",e?.message||"حذف کار انجام نشد.");}}}
 ]);
 const reminderEvents=filter==="یادآوری‌دار"?events.filter(e=>Array.isArray(e.reminders)&&e.reminders.length>0&&e.status!=="لغوشده").sort((a,b)=>String(a.startAt||"").localeCompare(String(b.startAt||""))):[];
 const filters=["همه","در حال انجام","انجام‌شده","سررسیدگذشته","یادآوری‌دار"];
 return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingBottom:26}}>
   <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",marginBottom:12}}>
     <Text style={{fontSize:21,color:C.navy,fontWeight:"900"}}>{initialFilter==="یادآوری‌دار"?"یادآوری‌ها":"کارهای در حال انجام"}</Text>
     <Btn label="＋ کار جدید" primary onPress={()=>{setForm(blank());setEditing(false);setShowForm(true);}}/>
   </View>
   {showForm&&<Card>
     <Text style={{fontSize:16,color:C.navy,fontWeight:"900",marginBottom:12}}>{editing?"ویرایش کار":"ثبت کار جدید"}</Text>
     <Field label="عنوان کار *" value={form.title} onChangeText={v=>patch("title",v)}/>
     <Field label="توضیحات" value={form.description} onChangeText={v=>patch("description",v)} multi/>
     <JalaliDateTimeField key={form.id||"new-task"} label="مهلت انجام" date={form.dueDate} time={form.dueTime} onDateChange={v=>patch("dueDate",v)} onTimeChange={v=>patch("dueTime",v)} withTime/>
     <Text style={{color:C.navy,fontSize:12,fontWeight:"800",marginBottom:5}}>اولویت</Text>
     <View style={{flexDirection:"row",flexWrap:"wrap",marginBottom:10}}>{["کم","متوسط","زیاد","فوری"].map(v=><Btn key={v} label={v} active={form.priority===v} onPress={()=>patch("priority",v)}/>)}</View>
     <Text style={{color:C.navy,fontSize:12,fontWeight:"800",marginBottom:5}}>پرونده مرتبط</Text>
     <View style={{flexDirection:"row",flexWrap:"wrap",marginBottom:10}}>{cases.slice(0,30).map(c=><Btn key={c.id} label={c.subject||"پرونده"} active={form.caseId===c.id} onPress={()=>patch("caseId",form.caseId===c.id?"":c.id)}/>)}</View>
     <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",marginVertical:8}}><Text style={{color:C.navy,fontSize:12,fontWeight:"800"}}>فعال‌سازی یادآوری</Text><Switch value={form.reminder} onValueChange={v=>patch("reminder",v)}/></View>
     {form.reminder&&<Field label="یادآوری چند دقیقه قبل از موعد" value={form.reminderMinutes} onChangeText={v=>patch("reminderMinutes",v)} keyboardType="numeric"/>}
     <Text style={{color:C.navy,fontSize:12,fontWeight:"800",marginTop:8}}>فایل‌ها و مستندات کار</Text><Btn label="＋ افزودن فایل" active onPress={addFiles}/>{(form.files||[]).map((file,i)=><FileAttachment key={file.id||file.uri||String(i)} file={file} onRemove={()=>patch("files",(form.files||[]).filter((_,j)=>j!==i))}/>)}
     <View style={{flexDirection:"row",justifyContent:"flex-end",flexWrap:"wrap"}}><Btn label="انصراف" onPress={reset}/><Btn label={busy?"در حال ذخیره…":"ذخیره کار"} primary onPress={save}/></View>
   </Card>}
   {filter==="یادآوری‌دار"&&<><Text style={{fontSize:15,color:C.navy,fontWeight:"900",marginVertical:8}}>یادآوری جلسات و مهلت‌ها</Text>{reminderEvents.map(event=><Card key={event.id}><Text style={{fontSize:14,color:C.navy,fontWeight:"900",textAlign:"right"}}>{event.title}</Text><Text style={{fontSize:12,color:C.muted,textAlign:"right",marginTop:5}}>{event.jalaliDate||event.date||"—"} · {event.start||"—"} · {event.type||"رویداد"}</Text><Text style={{fontSize:11,color:C.muted,textAlign:"right",marginTop:4}}>تعداد یادآوری: {event.reminders.length}</Text></Card>)}</>}
   <View style={{flexDirection:"row",flexWrap:"wrap",marginBottom:10}}>{filters.map(v=><Btn key={v} label={v} active={filter===v} onPress={()=>setFilter(v)}/>)}</View>
   {visible.length===0?<Card><Text style={{color:C.muted,textAlign:"center"}}>کاری برای نمایش وجود ندارد.</Text></Card>:visible.map(task=>{
     const done=task.status==="انجام‌شده";
     const overdue=!done&&Number.isFinite(new Date(task.dueAt).getTime())&&new Date(task.dueAt).getTime()<Date.now();
     const linked=cases.find(c=>c.id===task.caseId);
     return <Card key={task.id}>
       <Text style={{fontSize:15,color:C.navy,fontWeight:"900",textAlign:"right"}}>{task.title}</Text>
       {!!task.description&&<Text style={{fontSize:12,color:C.muted,textAlign:"right",marginTop:5,lineHeight:20}}>{task.description}</Text>}
       {(task.files||[]).map((file,i)=><FileAttachment key={file.id||file.uri||String(i)} file={file} onRemove={()=>setTasks(tasks.map(x=>x.id===task.id?{...x,files:(x.files||[]).filter((_,j)=>j!==i)}:x))}/>)}
       <Text style={{fontSize:12,color:overdue?C.red:C.muted,textAlign:"right",marginTop:8}}>مهلت: {task.dueDate||"—"} · {task.dueTime||"—"}{overdue?" · سررسید گذشته":""}</Text>
       <Text style={{fontSize:11,color:C.muted,textAlign:"right",marginTop:4}}>اولویت: {task.priority||"متوسط"}{linked?" · پرونده: "+linked.subject:""}</Text>
       <View style={{flexDirection:"row",justifyContent:"flex-end",flexWrap:"wrap",marginTop:8}}>
         {!done&&<Btn label="انجام شد" onPress={()=>complete(task)}/>}
         <Btn label="ویرایش" onPress={()=>edit(task)}/>
         <Btn label="حذف" onPress={()=>remove(task)}/>
       </View>
     </Card>;
   })}
 </ScrollView>;
}
