import React,{useState} from "react";
import {View,Text,TextInput,TouchableOpacity,ScrollView,Switch,Alert,ActivityIndicator} from "react-native";
import * as SecureStore from "expo-secure-store";
const navy="#14243A",gold="#B99A61",line="#E4E9EF",muted="#718096";
const Field=({label,value,onChangeText,secure=false,multi=false,placeholder})=><View style={{marginBottom:9}}><Text style={{color:navy,fontSize:12,fontWeight:"700",marginBottom:4}}>{label}</Text><TextInput value={value||""} onChangeText={onChangeText} secureTextEntry={secure} multiline={multi} placeholder={placeholder||label} textAlign="right" style={{borderWidth:1,borderColor:line,borderRadius:8,padding:10,minHeight:multi?130:42,color:navy,textAlignVertical:multi?"top":"center"}}/></View>;
const Button=({label,onPress,active=false,disabled=false})=><TouchableOpacity disabled={disabled} onPress={onPress} style={{padding:11,borderWidth:1,borderColor:active?navy:gold,backgroundColor:active?navy:"#fff",borderRadius:9,marginVertical:4,alignItems:"center",opacity:disabled ? 0.5 : 1}}><Text style={{color:active?"#fff":navy,fontWeight:"700",fontSize:12}}>{label}</Text></TouchableOpacity>;
const anonymize=s=>String(s||"").replace(/\b\d{10,}\b/g,"[شناسه حذف شد]").replace(/09\d{9}/g,"[تلفن حذف شد]").replace(/کد ملی\s*[:：]?\s*\d+/g,"کد ملی: [حذف شد]");
export default function AIScreen({cases=[],history=[],setHistory,settings,setSettings}){
 const [endpoint,setEndpoint]=useState(settings.endpoint||"https://api.openai.com/v1"),[model,setModel]=useState(settings.model||""),[apiKey,setApiKey]=useState(""),[loadedKey,setLoadedKey]=useState(false),[selectedCase,setSelectedCase]=useState(""),[prompt,setPrompt]=useState(""),[anonym,setAnonym]=useState(true),[busy,setBusy]=useState(false);
 const [messages,setMessages]=useState(history||[]);
 const saveConfig=async()=>{try{await SecureStore.setItemAsync("rahimi_ai_api_key",apiKey);setSettings({...settings,endpoint:endpoint.trim().replace(/\/$/,""),model:model.trim()});setApiKey("");setLoadedKey(true);Alert.alert("تنظیمات هوش مصنوعی","نشانی سرویس و مدل ذخیره شد؛ کلید API در فضای امن دستگاه نگهداری شد.");}catch(e){Alert.alert("خطا","ذخیره تنظیمات امن انجام نشد.");}};
 const send=async()=>{
  if(!prompt.trim()){Alert.alert("متن درخواست","متن درخواست را وارد کنید.");return;}
  if(!/^https:\/\//i.test(endpoint.trim())){Alert.alert("نشانی سرویس","فقط نشانی HTTPS مجاز است.");return;}
  if(!model.trim()){Alert.alert("مدل","نام مدل را وارد کنید.");return;}
  try{
   let key=apiKey;if(!key)key=await SecureStore.getItemAsync("rahimi_ai_api_key");
   if(!key)throw new Error("کلید API ثبت نشده است.");
   const linked=cases.find(x=>x.id===selectedCase);
   let userText=prompt;
   if(linked)userText+="\n\nاطلاعات پرونده انتخاب‌شده:\nموضوع: "+linked.subject+"\nموکل: "+(anonym?"[موکل]":linked.client)+"\nشعبه: "+(linked.branch||"")+"\nشماره پرونده: "+(linked.caseNumber||"");
   if(anonym)userText=anonymize(userText);
   Alert.alert("تأیید ارسال به سرویس بیرونی","متن درخواست"+(selectedCase?" و اطلاعات پرونده انتخاب‌شده":"")+" به نشانی زیر ارسال می‌شود:\n"+endpoint+"\nبا ارسال داده موافق هستید؟",[{text:"انصراف",style:"cancel"},{text:"تأیید و ارسال",onPress:()=>performRequest(userText,key)}]);
  }catch(e){Alert.alert("تنظیمات هوش مصنوعی",e.message||"کلید API در دسترس نیست.");}
 };
 const performRequest=async(userText,key)=>{
  setBusy(true);
  try{
   const response=await fetch(endpoint.replace(/\/$/,"")+"/chat/completions",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+key},body:JSON.stringify({model,temperature:0.2,messages:[{role:"system",content:"تو دستیار نگارش و تحلیل حقوقی فارسی هستی. هیچ ماده قانونی، رأی وحدت رویه، نظریه مشورتی، تاریخ یا مشخصات پرونده را حدس نزن. هر استناد تأییدنشده را با عبارت «نیازمند راستی‌آزمایی از منبع رسمی» مشخص کن. میان واقعیت، ادعا و استنباط تفکیک کن. خروجی پیش‌نویس کمکی است و باید توسط وکیل بازبینی شود."},{role:"user",content:userText}]})});
   const data=await response.json();if(!response.ok)throw new Error(data.error?.message||"خطای سرویس: "+response.status);
   const answer=data.choices?.[0]?.message?.content;if(!answer)throw new Error("پاسخ قابل‌خواندن از سرویس دریافت نشد.");
   const next=[...messages,{role:"user",content:prompt,createdAt:new Date().toISOString()},{role:"assistant",content:answer,createdAt:new Date().toISOString(),caseId:selectedCase}];
   setMessages(next);setHistory(next);setPrompt("");
  }catch(e){Alert.alert("خطای اتصال هوش مصنوعی",e.message||"ارتباط با سرویس برقرار نشد.");}finally{setBusy(false);}
 };
 return <ScrollView contentContainerStyle={{paddingBottom:30}}><Text style={{fontSize:21,fontWeight:"800",color:navy,marginBottom:8}}>اتاق فکر حقوقی با هوش مصنوعی</Text><View style={{backgroundColor:"#FFF8E8",borderWidth:1,borderColor:"#E7D7B5",padding:11,borderRadius:10,marginBottom:10}}><Text style={{color:navy,fontWeight:"800",fontSize:12}}>پیش‌نویس کمکی است؛ بازبینی وکیل ضروری است.</Text><Text style={{color:muted,fontSize:11,marginTop:4}}>خروجی مدل منبع حقوقی محسوب نمی‌شود. استنادات باید از منبع رسمی بررسی شوند.</Text></View><View style={{backgroundColor:"#fff",borderWidth:1,borderColor:line,borderRadius:12,padding:12,marginBottom:10}}><Text style={{color:navy,fontWeight:"800",fontSize:15,marginBottom:8}}>اتصال سرویس</Text><Field label="نشانی پایه API (HTTPS)" value={endpoint} onChangeText={setEndpoint}/><Field label="نام مدل" value={model} onChangeText={setModel}/><Field label="کلید API (در دستگاه امن ذخیره می‌شود)" value={apiKey} onChangeText={setApiKey} secure/><Button label="ذخیره تنظیمات اتصال" active onPress={saveConfig}/><Text style={{color:muted,fontSize:11}}>کلید در SecureStore دستگاه ذخیره می‌شود و در مخزن کد قرار نمی‌گیرد. سرویس باید با مسیر استاندارد /chat/completions سازگار باشد.</Text></View><View style={{backgroundColor:"#fff",borderWidth:1,borderColor:line,borderRadius:12,padding:12,marginBottom:10}}><Text style={{color:navy,fontWeight:"800",fontSize:15,marginBottom:8}}>درخواست حقوقی</Text><Text style={{color:navy,fontSize:12,fontWeight:"700"}}>پرونده مرتبط (اختیاری)</Text><View style={{flexDirection:"row",flexWrap:"wrap"}}><Button label="بدون پرونده" active={!selectedCase} onPress={()=>setSelectedCase("")}/>{cases.map(x=><Button key={x.id} label={x.subject} active={selectedCase===x.id} onPress={()=>setSelectedCase(x.id)}/>)}</View><View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingVertical:7}}><Text style={{color:navy,fontSize:12}}>پنهان‌سازی خودکار شناسه‌ها و تلفن‌ها</Text><Switch value={anonym} onValueChange={setAnonym}/></View><Field label="متن درخواست / شرح موضوع" value={prompt} onChangeText={setPrompt} multi placeholder="برای مثال: نقاط قوت و ضعف این استدلال را بررسی کن..."/><Button label={busy?"در حال دریافت پاسخ...":"ارسال با تأیید صریح"} active disabled={busy} onPress={send}/>{busy&&<ActivityIndicator color={gold}/>}</View><Text style={{color:navy,fontWeight:"800",fontSize:15,marginBottom:7}}>تاریخچه این دستگاه</Text>{messages.slice(-20).map((m,i)=><View key={i} style={{backgroundColor:m.role==="assistant"?"#EAF0F6":"#fff",borderRadius:10,padding:11,marginBottom:7}}><Text style={{color:navy,fontWeight:"800",fontSize:11}}>{m.role==="assistant"?"پاسخ دستیار":"درخواست شما"}</Text><Text style={{color:navy,fontSize:12,lineHeight:20,marginTop:4}}>{m.content}</Text></View>)}</ScrollView>;
}
