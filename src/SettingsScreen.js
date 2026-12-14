import React,{useState} from "react";
import {View,Text,TextInput,TouchableOpacity,ScrollView,Switch,Alert} from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import {embedCaseAttachments,restoreCaseAttachments,embedRecordAttachments,restoreRecordAttachments,embedFinanceAttachments,restoreFinanceAttachments} from "./fileUtils";
import * as Sharing from "expo-sharing";
import CryptoJS from "crypto-js";
const navy="#14243A",gold="#B99A61",line="#E4E9EF",muted="#718096";
const Field=({label,value,onChangeText,secure=false})=><View style={{marginBottom:9}}><Text style={{color:navy,fontWeight:"700",fontSize:12,marginBottom:4}}>{label}</Text><TextInput value={value||""} onChangeText={onChangeText} secureTextEntry={secure} textAlign="right" style={{borderWidth:1,borderColor:line,borderRadius:8,padding:10,minHeight:42,color:navy}}/></View>;
const Button=({label,onPress,active=false})=><TouchableOpacity onPress={onPress} style={{padding:11,borderWidth:1,borderColor:active?navy:gold,backgroundColor:active?navy:"#fff",borderRadius:9,marginVertical:4,alignItems:"center"}}><Text style={{color:active?"#fff":navy,fontWeight:"700",fontSize:12}}>{label}</Text></TouchableOpacity>;
const Card=({children})=><View style={{backgroundColor:"#fff",borderWidth:1,borderColor:line,borderRadius:12,padding:13,marginBottom:10}}>{children}</View>;
export default function SettingsScreen({settings,setSettings,backupData,onRestore}){
 const [password,setPassword]=useState(""),[profile,setProfile]=useState({...settings.profile}),[cats,setCats]=useState((settings.expenseCategories||["دادرسی","کارشناسی","ابلاغ","تمبر","ایاب‌وذهاب","سایر"]).join("، "));
 const patch=(k,v)=>setProfile(x=>({...x,[k]:v}));
 const save=async()=>{try{const saved=await setSettings({...settings,profile,currency:settings.currency||"ریال",expenseCategories:cats.split(/[،,]/).map(x=>x.trim()).filter(Boolean)});if(saved===false)return;Alert.alert("تنظیمات","اطلاعات با موفقیت ذخیره شد.");}catch(e){Alert.alert("تنظیمات","ذخیره انجام نشد: "+(e?.message||"خطای نامشخص"));}};
 const backup=async()=>{
  if(password.length<10){Alert.alert("رمز پشتیبان","برای رمزگذاری فایل، گذرواژه‌ای حداقل ۱۰ نویسه‌ای وارد کنید.");return;}
  try{
   const [casesWithFiles,eventsWithFiles,tasksWithFiles,financeWithFiles]=await Promise.all([
    embedCaseAttachments(backupData.cases||[]),
    embedRecordAttachments(backupData.events||[]),
    embedRecordAttachments(backupData.tasks||[]),
    embedFinanceAttachments(backupData.finance||{})
   ]);
   const payload={schemaVersion:2,createdAt:new Date().toISOString(),...backupData,cases:casesWithFiles,events:eventsWithFiles,tasks:tasksWithFiles,finance:financeWithFiles,settings};
   const encrypted=CryptoJS.AES.encrypt(JSON.stringify(payload),password).toString();
   const uri=FileSystem.cacheDirectory+"rahimi-office-backup-"+Date.now()+".rahimi";
   await FileSystem.writeAsStringAsync(uri,encrypted,{encoding:FileSystem.EncodingType.UTF8});
   if(await Sharing.isAvailableAsync())await Sharing.shareAsync(uri,{mimeType:"application/octet-stream",dialogTitle:"پشتیبان رمزگذاری‌شده دفتر"});
   else Alert.alert("پشتیبان","اشتراک‌گذاری فایل در این دستگاه در دسترس نیست.");
  }catch(e){Alert.alert("خطا","ساخت نسخه پشتیبان انجام نشد: "+(e?.message||"خطای نامشخص"));}
 };
 const restore=async()=>{
  if(password.length<10){Alert.alert("رمز پشتیبان","گذرواژه فایل پشتیبان را وارد کنید.");return;}
  try{
   const picked=await DocumentPicker.getDocumentAsync({type:"*/*",copyToCacheDirectory:true});
   if(picked.canceled)return;
   const encrypted=await FileSystem.readAsStringAsync(picked.assets[0].uri,{encoding:FileSystem.EncodingType.UTF8});
   const bytes=CryptoJS.AES.decrypt(encrypted,password);
   const plain=bytes.toString(CryptoJS.enc.Utf8);
   if(!plain)throw new Error("رمز نادرست یا فایل آسیب‌دیده است.");
   const payload=JSON.parse(plain);
   if(![1,2].includes(payload.schemaVersion)||!Array.isArray(payload.cases)||!Array.isArray(payload.events)||!payload.finance)throw new Error("ساختار فایل پشتیبان معتبر نیست.");
   const [restoredCases,restoredEvents,restoredTasks,restoredFinance]=await Promise.all([
    restoreCaseAttachments(payload.cases),
    restoreRecordAttachments(payload.events||[]),
    restoreRecordAttachments(payload.tasks||[]),
    restoreFinanceAttachments(payload.finance||{})
   ]);
   payload.cases=restoredCases;
   payload.events=restoredEvents;
   payload.tasks=restoredTasks;
   payload.finance=restoredFinance;
   Alert.alert("بازیابی اطلاعات","بازیابی، اطلاعات فعلی پرونده‌ها، مستندات، تقویم و امور مالی را با نسخه پشتیبان جایگزین می‌کند. ادامه می‌دهید؟",[
    {text:"انصراف",style:"cancel"},
    {text:"بازیابی",style:"destructive",onPress:()=>onRestore(payload)}
   ]);
  }catch(e){Alert.alert("بازیابی ناموفق",e?.message||"فایل پشتیبان قابل بازیابی نیست.");}
 };
 return <ScrollView contentContainerStyle={{paddingBottom:30}}><Text style={{fontSize:21,fontWeight:"800",color:navy,marginBottom:10}}>تنظیمات</Text><Card><Text style={{color:navy,fontWeight:"800",fontSize:15,marginBottom:10}}>پروفایل دفتر</Text><Field label="نام وکیل" value={profile.lawyerName} onChangeText={v=>patch("lawyerName",v)}/><Field label="شماره پروانه" value={profile.licenseNumber} onChangeText={v=>patch("licenseNumber",v)}/><Field label="تلفن دفتر" value={profile.phone} onChangeText={v=>patch("phone",v)}/><Field label="نشانی دفتر" value={profile.address} onChangeText={v=>patch("address",v)}/></Card><Card><Text style={{color:navy,fontWeight:"800",fontSize:15,marginBottom:8}}>تنظیمات عمومی</Text><Text style={{color:navy,fontSize:12,fontWeight:"700"}}>واحد پول</Text><View style={{flexDirection:"row"}}>{["ریال","تومان"].map(v=><Button key={v} label={v} active={settings.currency===v} onPress={()=>setSettings({...settings,currency:v})}/>)}</View><Field label="دسته‌بندی هزینه‌ها (با ویرگول جدا کنید)" value={cats} onChangeText={setCats}/><Text style={{color:muted,fontSize:11}}>شروع هفته: شنبه · تعطیل هفتگی: جمعه · تاریخ: شمسی</Text><Button label="ذخیره تنظیمات" active onPress={save}/></Card><Card><Text style={{color:navy,fontWeight:"800",fontSize:15,marginBottom:8}}>پشتیبان‌گیری رمزگذاری‌شده</Text><Field label="گذرواژه رمزگذاری / بازیابی" value={password} onChangeText={setPassword} secure/><Button label="ساخت و اشتراک فایل پشتیبان رمزگذاری‌شده" active onPress={backup}/><Button label="انتخاب و بازیابی فایل پشتیبان" onPress={restore}/><Text style={{color:muted,fontSize:11,lineHeight:18}}>گذرواژه را جداگانه و در محل امن نگهداری کنید. بدون آن بازیابی فایل ممکن نیست. بازیابی، داده‌های فعلی را جایگزین می‌کند.</Text></Card><Card><Text style={{color:navy,fontWeight:"800",fontSize:15,marginBottom:8}}>امنیت و نقش‌ها</Text><Text style={{color:muted,fontSize:12,lineHeight:20}}>قفل PIN، اثر انگشت و کنترل دسترسی چندنقشی هنوز پیاده‌سازی و آزمون نشده‌اند. تا تکمیل این قابلیت‌ها، اطلاعات محرمانه موکلان را در دستگاه فاقد قفل و حفاظت مناسب نگهداری نکنید.</Text><Text style={{color:navy,fontWeight:"700",marginTop:10}}>وضعیت: در حال توسعه</Text></Card><Card><Text style={{color:navy,fontWeight:"800",fontSize:15}}>درباره برنامه</Text><Text style={{color:muted,fontSize:12,marginTop:6}}>RAHIMI | LAW OFFICE</Text><Text style={{color:muted,fontSize:11}}>نسخه ۱٫۲٫۶</Text></Card></ScrollView>;
}
