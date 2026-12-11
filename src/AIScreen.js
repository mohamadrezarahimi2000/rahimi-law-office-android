import React,{useState} from "react";
import {View,Text,TextInput,TouchableOpacity,ScrollView,Switch,Alert,ActivityIndicator} from "react-native";
import * as SecureStore from "expo-secure-store";
const navy="#14243A",gold="#B99A61",line="#E4E9EF",muted="#718096";
const PROVIDERS=[
 {id:"openai",name:"ChatGPT",endpoint:"https://api.openai.com/v1",model:"gpt-5.6",kind:"openai"},
 {id:"anthropic",name:"Claude",endpoint:"https://api.anthropic.com/v1",model:"claude-sonnet-4-5",kind:"anthropic"},
 {id:"gemini",name:"Gemini",endpoint:"https://generativelanguage.googleapis.com/v1beta",model:"gemini-2.5-flash",kind:"gemini"},
 {id:"qwen",name:"Qwen",endpoint:"https://dashscope-intl.aliyuncs.com/compatible-mode/v1",model:"qwen-plus",kind:"openai"},
 {id:"deepseek",name:"DeepSeek",endpoint:"https://api.deepseek.com/v1",model:"deepseek-chat",kind:"openai"},
 {id:"grok",name:"Grok",endpoint:"https://api.x.ai/v1",model:"grok-3",kind:"openai"},
 {id:"perplexity",name:"Perplexity",endpoint:"https://api.perplexity.ai",model:"sonar-pro",kind:"openai"},
 {id:"copilot",name:"Microsoft Copilot / Azure AI Foundry",endpoint:"",model:"",kind:"azure"}
];
const Field=({label,value,onChangeText,secure=false,multi=false,placeholder})=><View style={{marginBottom:9}}><Text style={{color:navy,fontSize:12,fontWeight:"700",marginBottom:4}}>{label}</Text><TextInput value={value||""} onChangeText={onChangeText} secureTextEntry={secure} multiline={multi} placeholder={placeholder||label} textAlign="right" autoCapitalize="none" style={{borderWidth:1,borderColor:line,borderRadius:8,padding:10,minHeight:multi?130:42,color:navy,textAlignVertical:multi?"top":"center"}}/></View>;
const Button=({label,onPress,active=false,disabled=false})=><TouchableOpacity disabled={disabled} onPress={onPress} style={{padding:11,borderWidth:1,borderColor:active?navy:gold,backgroundColor:active?navy:"#fff",borderRadius:9,marginVertical:4,alignItems:"center",opacity:disabled?0.5:1}}><Text style={{color:active?"#fff":navy,fontWeight:"700",fontSize:12}}>{label}</Text></TouchableOpacity>;
const anonymize=s=>String(s||"").replace(/\b\d{10,}\b/g,"[شناسه حذف شد]").replace(/09\d{9}/g,"[تلفن حذف شد]").replace(/کد ملی\s*[:：]?\s*\d+/g,"کد ملی: [حذف شد]");
const SYSTEM="تو دستیار نگارش و تحلیل حقوقی فارسی هستی. هیچ ماده قانونی، رأی وحدت رویه، نظریه مشورتی، تاریخ یا مشخصات پرونده را حدس نزن. هر استناد تأییدنشده را با عبارت «نیازمند راستی‌آزمایی از منبع رسمی» مشخص کن. میان واقعیت، ادعا و استنباط تفکیک کن. خروجی پیش‌نویس کمکی است و باید توسط وکیل بازبینی شود.";
export default function AIScreen({cases=[],history=[],setHistory,settings={},setSettings}){
 const configs=settings.aiProviders||{};
 const [provider,setProvider]=useState(settings.activeAIProvider||"openai");
 const preset=PROVIDERS.find(p=>p.id===provider)||PROVIDERS[0];
 const cfg=configs[provider]||{};
 const [endpoint,setEndpoint]=useState(cfg.endpoint??preset.endpoint);
 const [model,setModel]=useState(cfg.model??preset.model);
 const [apiKey,setApiKey]=useState("");
 const [selectedCase,setSelectedCase]=useState("");
 const [prompt,setPrompt]=useState("");
 const [anonym,setAnonym]=useState(true);
 const [busy,setBusy]=useState(false);
 const [messages,setMessages]=useState(history||[]);
 const changeProvider=id=>{setProvider(id);const p=PROVIDERS.find(x=>x.id===id);const c=configs[id]||{};setEndpoint(c.endpoint??p.endpoint);setModel(c.model??p.model);setApiKey("");};
 const saveConfig=async()=>{
  if(!apiKey.trim()){Alert.alert("کلید API","کلید اختصاصی این ارائه‌دهنده را وارد کنید.");return;}
  if(!/^https:\/\//i.test(endpoint.trim())){Alert.alert("نشانی سرویس","نشانی HTTPS معتبر وارد کنید.");return;}
  if(!model.trim()){Alert.alert("مدل","شناسه مدل یا نام Deployment را وارد کنید.");return;}
  try{
   await SecureStore.setItemAsync("rahimi_ai_key_"+provider,apiKey.trim());
   const next={...settings,activeAIProvider:provider,aiProviders:{...configs,[provider]:{endpoint:endpoint.trim().replace(/\/$/,""),model:model.trim()}}};
   setSettings(next);setApiKey("");
   Alert.alert("ذخیره شد","تنظیمات "+preset.name+" ذخیره و کلید در فضای امن دستگاه نگهداری شد.");
  }catch(e){Alert.alert("خطا","ذخیره امن کلید انجام نشد.");}
 };
 const send=async()=>{
  if(!prompt.trim()){Alert.alert("متن درخواست","متن درخواست را وارد کنید.");return;}
  if(!/^https:\/\//i.test(endpoint.trim())){Alert.alert("نشانی سرویس","نشانی HTTPS سرویس را کامل وارد کنید.");return;}
  if(!model.trim()){Alert.alert("مدل","نام مدل یا Deployment را وارد کنید.");return;}
  try{
   const key=apiKey.trim()||await SecureStore.getItemAsync("rahimi_ai_key_"+provider);
   if(!key)throw new Error("کلید API برای "+preset.name+" ثبت نشده است.");
   const linked=cases.find(x=>x.id===selectedCase);
   let userText=prompt;
   if(linked)userText+="\n\nاطلاعات پرونده انتخاب‌شده:\nموضوع: "+linked.subject+"\nموکل: "+(anonym?"[موکل]":linked.client)+"\nشعبه: "+(linked.branch||"")+"\nشماره پرونده: "+(linked.caseNumber||"");
   if(anonym)userText=anonymize(userText);
   Alert.alert("تأیید ارسال به سرویس بیرونی","درخواست و اطلاعات انتخابی به "+preset.name+" ارسال می‌شود. ارائه‌دهنده ممکن است داده را طبق سیاست خود پردازش کند. با ارسال موافق هستید؟",[{text:"انصراف",style:"cancel"},{text:"تأیید و ارسال",onPress:()=>performRequest(userText,key)}]);
  }catch(e){Alert.alert("تنظیمات هوش مصنوعی",e.message||"کلید API در دسترس نیست.");}
 };
 const performRequest=async(userText,key)=>{
  setBusy(true);
  try{
   const base=endpoint.trim().replace(/\/$/,"");
   let url="",headers={"Content-Type":"application/json"},body={};
   if(preset.kind==="anthropic"){
    url=base+"/messages";headers["x-api-key"]=key;headers["anthropic-version"]="2023-06-01";headers["anthropic-dangerous-direct-browser-access"]="true";
    body={model,max_tokens:4096,system:SYSTEM,messages:[{role:"user",content:userText}]};
   }else if(preset.kind==="gemini"){
    url=base+"/models/"+encodeURIComponent(model)+":generateContent?key="+encodeURIComponent(key);
    body={systemInstruction:{parts:[{text:SYSTEM}]},contents:[{role:"user",parts:[{text:userText}]}],generationConfig:{temperature:0.2,maxOutputTokens:4096}};
   }else{
    url=base+"/chat/completions";
    if(preset.kind==="azure")headers["api-key"]=key;else headers.Authorization="Bearer "+key;
    body={model,temperature:0.2,messages:[{role:"system",content:SYSTEM},{role:"user",content:userText}]};
   }
   const response=await fetch(url,{method:"POST",headers,body:JSON.stringify(body)});
   const data=await response.json();
   if(!response.ok)throw new Error(data.error?.message||data.message||data.detail||"خطای سرویس: "+response.status);
   let answer="";
   if(preset.kind==="anthropic")answer=(data.content||[]).filter(x=>x.type==="text").map(x=>x.text).join("\n");
   else if(preset.kind==="gemini")answer=(data.candidates?.[0]?.content?.parts||[]).map(x=>x.text||"").join("\n");
   else answer=data.choices?.[0]?.message?.content;
   if(typeof answer!=="string"||!answer.trim())throw new Error("پاسخ متنی قابل‌خواندن از سرویس دریافت نشد.");
   const next=[...messages,{role:"user",content:prompt,createdAt:new Date().toISOString(),provider},{role:"assistant",content:answer,createdAt:new Date().toISOString(),caseId:selectedCase,provider}];
   setMessages(next);setHistory(next);setPrompt("");
  }catch(e){Alert.alert("خطای اتصال "+preset.name,String(e.message||"ارتباط با سرویس برقرار نشد."));}finally{setBusy(false);}
 };
 return <ScrollView contentContainerStyle={{paddingBottom:30}}><Text style={{fontSize:21,fontWeight:"800",color:navy,marginBottom:8}}>اتاق فکر حقوقی با هوش مصنوعی</Text>
 <View style={{backgroundColor:"#FFF8E8",borderWidth:1,borderColor:"#E7D7B5",padding:11,borderRadius:10,marginBottom:10}}><Text style={{color:navy,fontWeight:"800",fontSize:12}}>پیش‌نویس کمکی است؛ بازبینی وکیل ضروری است.</Text><Text style={{color:muted,fontSize:11,marginTop:4}}>خروجی مدل منبع حقوقی محسوب نمی‌شود. استنادات باید از منبع رسمی بررسی شوند. ارسال اطلاعات به سرویس بیرونی فقط پس از تأیید شما انجام می‌شود.</Text></View>
 <View style={{backgroundColor:"#fff",borderWidth:1,borderColor:line,borderRadius:12,padding:12,marginBottom:10}}><Text style={{color:navy,fontWeight:"800",fontSize:15,marginBottom:8}}>انتخاب ارائه‌دهنده</Text><View style={{flexDirection:"row",flexWrap:"wrap"}}>{PROVIDERS.map(p=><View key={p.id} style={{width:"50%",padding:3}}><Button label={p.name} active={provider===p.id} onPress={()=>changeProvider(p.id)}/></View>)}</View>
 <Text style={{color:navy,fontWeight:"800",fontSize:13,marginVertical:8}}>تنظیمات {preset.name}</Text>
 <Field label="نشانی پایه API (HTTPS)" value={endpoint} onChangeText={setEndpoint} placeholder={preset.id==="copilot"?"https://<resource>.services.ai.azure.com/openai/v1": "نشانی پایه API"}/>
 <Field label={preset.id==="copilot"?"نام مدل یا Deployment در Azure AI Foundry":"شناسه مدل"} value={model} onChangeText={setModel} placeholder="شناسه مدل ارائه‌دهنده"/>
 <Field label="کلید API (برای هر سرویس جداگانه)" value={apiKey} onChangeText={setApiKey} secure placeholder="کلید اختصاصی را وارد کنید"/>
 <Button label="ذخیره امن تنظیمات این سرویس" active onPress={saveConfig}/>
 <Text style={{color:muted,fontSize:11,lineHeight:18}}>کلیدها جداگانه در SecureStore دستگاه ذخیره می‌شوند و در مخزن کد قرار نمی‌گیرند. برای Microsoft Copilot، اتصال مستقیم به اپ مصرف‌کننده Copilot نیست؛ از endpoint و کلید مدل مستقرشده در Azure AI Foundry با قالب Chat Completions استفاده کنید. برای Perplexity، کلید API و نه اشتراک وب لازم است.</Text></View>
 <View style={{backgroundColor:"#fff",borderWidth:1,borderColor:line,borderRadius:12,padding:12,marginBottom:10}}><Text style={{color:navy,fontWeight:"800",fontSize:15,marginBottom:8}}>درخواست حقوقی</Text><Text style={{color:navy,fontSize:12,fontWeight:"700"}}>پرونده مرتبط (اختیاری)</Text><View style={{flexDirection:"row",flexWrap:"wrap"}}><Button label="بدون پرونده" active={!selectedCase} onPress={()=>setSelectedCase("")}/>{cases.map(x=><Button key={x.id} label={x.subject} active={selectedCase===x.id} onPress={()=>setSelectedCase(x.id)}/>)}</View>
 <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingVertical:7}}><Text style={{color:navy,fontSize:12}}>پنهان‌سازی خودکار شناسه‌ها و تلفن‌ها</Text><Switch value={anonym} onValueChange={setAnonym}/></View>
 <Field label="متن درخواست / شرح موضوع" value={prompt} onChangeText={setPrompt} multi placeholder="برای مثال: نقاط قوت و ضعف این استدلال را بررسی کن..."/>
 <Button label={busy?"در حال دریافت پاسخ...":"ارسال با تأیید صریح"} active disabled={busy} onPress={send}/>{busy&&<ActivityIndicator color={gold}/>}</View>
 <Text style={{color:navy,fontWeight:"800",fontSize:15,marginBottom:7}}>تاریخچه این دستگاه</Text>{messages.slice(-20).map((m,i)=><View key={i} style={{backgroundColor:m.role==="assistant"?"#EAF0F6":"#fff",borderRadius:10,padding:11,marginBottom:7}}><Text style={{color:navy,fontWeight:"800",fontSize:11}}>{m.role==="assistant"?"پاسخ "+(PROVIDERS.find(p=>p.id===m.provider)?.name||"دستیار"):"درخواست شما"}</Text><Text style={{color:navy,fontSize:12,lineHeight:20,marginTop:4}}>{m.content}</Text></View>)}</ScrollView>;
}
