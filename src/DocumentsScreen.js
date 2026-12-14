import React,{useMemo,useState} from "react";
import {View,Text,TextInput,TouchableOpacity,ScrollView,Alert} from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import FileAttachment from "./FileAttachment";
import {copyAssetsToAppStorage,downloadAndCopyFile} from "./fileUtils";
const navy="#14243A",gold="#B99A61",line="#E4E9EF",muted="#718096";
const Button=({label,onPress,active=false})=><TouchableOpacity onPress={onPress} style={{padding:10,borderWidth:1,borderColor:active?navy:gold,backgroundColor:active?navy:"#fff",borderRadius:8,margin:3}}><Text style={{color:active?"#fff":navy,fontWeight:"700",fontSize:12}}>{label}</Text></TouchableOpacity>;
const caseGroups=["فایل‌های پرونده","لوایح","دادخواست","شکواییه","منضمات","سایر"];
const otherGroups=["تقویم","کارهای در حال انجام","قراردادهای مالی","دریافتی‌های مالی","هزینه‌های مالی","چک‌های مالی"];
export default function DocumentsScreen({cases=[],setCases,events=[],setEvents,tasks=[],setTasks,finance={},setFinance}){
 const [query,setQuery]=useState(""),[group,setGroup]=useState("همه"),[selectedCase,setSelectedCase]=useState(""),[remoteUrl,setRemoteUrl]=useState("");
 const groups=["همه",...caseGroups,...otherGroups];
 const docs=useMemo(()=>{
  const caseDocs=cases.flatMap(c=>caseGroups.flatMap(g=>(c.files?.[g]||[]).map((file,index)=>({...file,sourceType:"case",recordId:c.id,caseId:c.id,caseTitle:c.subject||"پرونده",client:c.client||"",recordTitle:c.subject||"پرونده",group:g,index}))));
  const eventDocs=events.flatMap(event=>(event.files||[]).map((file,index)=>({...file,sourceType:"event",recordId:event.id,caseId:event.caseId,caseTitle:event.title||"رویداد",client:event.jalaliDate||event.date||"",recordTitle:event.title||"رویداد",group:"تقویم",index})));
  const taskDocs=tasks.flatMap(task=>(task.files||[]).map((file,index)=>({...file,sourceType:"task",recordId:task.id,caseId:task.caseId,caseTitle:task.title||"کار",client:task.dueDate||"",recordTitle:task.title||"کار",group:"کارهای در حال انجام",index})));
  const financeLabels={contracts:"قراردادهای مالی",payments:"دریافتی‌های مالی",expenses:"هزینه‌های مالی",checks:"چک‌های مالی"};
  const financeDocs=Object.entries(finance||{}).flatMap(([key,records])=>(Array.isArray(records)?records:[]).flatMap(record=>(record.files||[]).map((file,index)=>({...file,sourceType:"finance",financeKey:key,recordId:record.id,caseId:record.caseId,caseTitle:record.client||"رکورد مالی",client:record.date||record.dueDate||"",recordTitle:record.client||"رکورد مالی",group:financeLabels[key]||"مالی",index}))));
  return [...caseDocs,...eventDocs,...taskDocs,...financeDocs];
 },[cases,events,tasks,finance]);
 const visible=docs.filter(d=>(group==="همه"||d.group===group)&&(d.name+" "+d.caseTitle+" "+d.client+" "+d.group).toLowerCase().includes(query.toLowerCase()));
 const attachAssets=async assets=>{if(!selectedCase)throw new Error("ابتدا پرونده مقصد را انتخاب کنید.");const picked=await copyAssetsToAppStorage(assets);const next=cases.map(c=>c.id!==selectedCase?c:{...c,files:{...c.files,"منضمات":[...(c.files?.["منضمات"]||[]),...picked]}});const persisted=await setCases(next);if(persisted===false)throw new Error("فایل‌ها کپی شدند، اما ثبت اطلاعات پرونده در حافظه انجام نشد.");Alert.alert("اسناد پرونده",picked.length+" فایل در پرونده ذخیره شد.");};
 const remove=d=>Alert.alert("حذف پیوست","فقط پیوند این فایل از محل ثبت آن حذف شود؟",[
  {text:"انصراف",style:"cancel"},
  {text:"حذف پیوند",style:"destructive",onPress:async()=>{
   try{
    if(d.sourceType==="case"){
     const next=cases.map(c=>c.id!==d.recordId?c:{...c,files:{...c.files,[d.group]:(c.files?.[d.group]||[]).filter((_,index)=>index!==d.index)}});
     await setCases(next);
    }else if(d.sourceType==="event"){
     await setEvents(events.map(x=>x.id!==d.recordId?x:{...x,files:(x.files||[]).filter((_,index)=>index!==d.index)}));
    }else if(d.sourceType==="task"){
     await setTasks(tasks.map(x=>x.id!==d.recordId?x:{...x,files:(x.files||[]).filter((_,index)=>index!==d.index)}));
    }else if(d.sourceType==="finance"){
     await setFinance({...finance,[d.financeKey]:(finance[d.financeKey]||[]).map(x=>x.id!==d.recordId?x:{...x,files:(x.files||[]).filter((_,index)=>index!==d.index)})});
    }
   }catch(error){Alert.alert("حذف پیوست",error?.message||"حذف پیوست انجام نشد.");}
  }}
 ]);
 const addFromInternet=async()=>{try{if(!selectedCase)throw new Error("ابتدا پرونده مقصد را انتخاب کنید.");if(!remoteUrl.trim())throw new Error("نشانی مستقیم فایل را وارد کنید.");const file=await downloadAndCopyFile(remoteUrl);const next=cases.map(c=>c.id!==selectedCase?c:{...c,files:{...c.files,"منضمات":[...(c.files?.["منضمات"]||[]),file]}});const persisted=await setCases(next);if(persisted===false)throw new Error("دریافت فایل انجام شد، اما ثبت آن در پرونده ناموفق بود.");setRemoteUrl("");Alert.alert("دریافت فایل","فایل اینترنتی دریافت و به پرونده افزوده شد.");}catch(e){Alert.alert("دریافت از اینترنت",e?.message||"دریافت فایل انجام نشد.");}};
 const addFromPhone=async()=>{try{const r=await DocumentPicker.getDocumentAsync({multiple:true,copyToCacheDirectory:true,type:"*/*"});if(r.canceled)return;const assets=Array.isArray(r.assets)?r.assets:[];if(!assets.length)throw new Error("فایلی انتخاب نشد.");await attachAssets(assets);}catch(e){console.warn("[VakilTime documents picker]",e);Alert.alert("انتخاب و ذخیره فایل",e?.message||"عملیات انجام نشد.");}};
 const addPhotos=async()=>{try{if(!selectedCase)throw new Error("ابتدا پرونده مقصد را انتخاب کنید.");const p=await ImagePicker.requestMediaLibraryPermissionsAsync();if(!p.granted)throw new Error("اجازه دسترسی به تصاویر صادر نشد.");const r=await ImagePicker.launchImageLibraryAsync({mediaTypes:["images","videos"],allowsMultipleSelection:true,quality:0.9});if(r.canceled)return;await attachAssets(r.assets||[]);}catch(e){console.warn("[VakilTime media picker]",e);Alert.alert("انتخاب عکس و ویدئو",e?.message||"عملیات انجام نشد.");}};
 const scan=async()=>{try{if(!selectedCase)throw new Error("ابتدا پرونده مقصد را انتخاب کنید.");const p=await ImagePicker.requestCameraPermissionsAsync();if(!p.granted)throw new Error("اجازه استفاده از دوربین صادر نشد.");const result=await ImagePicker.launchCameraAsync({mediaTypes:["images"],quality:0.85});if(result.canceled)return;const asset=result.assets?.[0];if(!asset)throw new Error("تصویری ثبت نشد.");await attachAssets([{...asset,name:asset.fileName||("scan-"+Date.now()+".jpg"),mimeType:"image/jpeg"}]);}catch(e){console.warn("[VakilTime document scan]",e);Alert.alert("اسکن سند",e?.message||"دوربین در دسترس نیست.");}};
 return <ScrollView contentContainerStyle={{paddingBottom:30}}><Text style={{fontSize:21,fontWeight:"800",color:navy,marginBottom:10}}>اسناد و پیوست‌ها</Text><TextInput value={query} onChangeText={setQuery} placeholder="جست‌وجوی نام سند، بخش، پرونده یا موکل" textAlign="right" style={{borderWidth:1,borderColor:line,borderRadius:8,padding:10,marginBottom:8,backgroundColor:"#fff"}}/><View style={{flexDirection:"row",flexWrap:"wrap"}}>{groups.map(g=><Button key={g} label={g} active={group===g} onPress={()=>setGroup(g)}/>)}</View><Text style={{color:navy,fontSize:12,fontWeight:"700",marginTop:8}}>پرونده مقصد برای افزودن سند جدید</Text><View style={{flexDirection:"row",flexWrap:"wrap"}}>{cases.map(x=><Button key={x.id} label={x.subject} active={selectedCase===x.id} onPress={()=>setSelectedCase(x.id)}/>)}</View><View style={{flexDirection:"row",flexWrap:"wrap"}}><Button label="انتخاب فایل از گوشی" active onPress={addFromPhone}/><Button label="انتخاب عکس و ویدئو" onPress={addPhotos}/><Button label="اسکن با دوربین" onPress={scan}/></View><Text style={{color:navy,fontSize:12,fontWeight:"700",marginTop:8}}>افزودن فایل از اینترنت</Text><TextInput value={remoteUrl} onChangeText={setRemoteUrl} placeholder="نشانی مستقیم فایل (https://...)" autoCapitalize="none" keyboardType="url" textAlign="left" style={{borderWidth:1,borderColor:line,borderRadius:8,padding:10,marginBottom:6,backgroundColor:"#fff"}}/><Button label="دریافت و افزودن به پرونده" active onPress={addFromInternet}/><Text style={{color:muted,fontSize:10,marginBottom:6}}>فقط نشانی مستقیم HTTP یا HTTPS؛ حداکثر حجم ۵۰ مگابایت.</Text>{visible.map((d,i)=><View key={d.id||d.sourceType+"_"+d.recordId+"_"+d.index} style={{backgroundColor:"#fff",borderWidth:1,borderColor:line,borderRadius:10,padding:9,marginVertical:5}}><Text style={{color:navy,fontWeight:"800",fontSize:11,textAlign:"right",marginBottom:5}}>{d.group} · {d.recordTitle} · {d.client||"—"}</Text><FileAttachment file={d} onRemove={()=>remove(d)}/></View>)}{visible.length===0&&<Text style={{color:muted,marginTop:14}}>سندی مطابق جست‌وجو پیدا نشد.</Text>}<Text style={{color:muted,fontSize:11,lineHeight:18,marginTop:8}}>تمام فایل‌های پیوست‌شده به پرونده‌ها، تقویم، کارها و امور مالی در این فهرست نمایش داده می‌شوند. لمس ردیف هر فایل، آن را باز می‌کند. حذف پیوند، فایل اصلی را از حافظه دستگاه پاک نمی‌کند.</Text></ScrollView>;
}
