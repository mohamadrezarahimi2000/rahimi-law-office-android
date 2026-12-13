import React,{useMemo,useState} from "react";
import {View,Text,TouchableOpacity,TextInput} from "react-native";
import {gregorianToJalali,jalaliToGregorian,jalaliMonthLength,parseJalaliDate,toEnglishDigits} from "./calendarUtils";
const navy="#14243A",gold="#B99A61",line="#E4E9EF",muted="#718096";
const fa=n=>String(n).replace(/\d/g,d=>"۰۱۲۳۴۵۶۷۸۹"[+d]);
const months=["فروردین","اردیبهشت","خرداد","تیر","مرداد","شهریور","مهر","آبان","آذر","دی","بهمن","اسفند"];
export default function JalaliDateTimeField({label,date="",time="",onDateChange,onTimeChange,withTime=true}){
 const today=gregorianToJalali(new Date().getFullYear(),new Date().getMonth()+1,new Date().getDate());
 let initial=today;try{if(date){const p=parseJalaliDate(date);initial=[p.jy,p.jm,p.jd];}}catch(_){}
 const [open,setOpen]=useState(false),[year,setYear]=useState(initial[0]),[month,setMonth]=useState(initial[1]);
 const [hour,setHour]=useState(Number((time||"09:00").split(":")[0])||0),[minute,setMinute]=useState(Number((time||"09:00").split(":")[1])||0);
 const cells=useMemo(()=>{const g=jalaliToGregorian(year,month,1),offset=(new Date(Date.UTC(g[0],g[1]-1,g[2])).getUTCDay()+1)%7;return [...Array(offset).fill(null),...Array.from({length:jalaliMonthLength(year,month)},(_,i)=>i+1)];},[year,month]);
 const shift=d=>{let m=month+d,y=year;if(m<1){m=12;y--;}if(m>12){m=1;y++;}setMonth(m);setYear(y);};
 const chosen=()=>{try{return parseJalaliDate(date).jd;}catch(_){return 0;}};
 const setHM=(h,m)=>{const hh=(h+24)%24,mm=(m+60)%60;setHour(hh);setMinute(mm);onTimeChange?.(String(hh).padStart(2,"0")+":"+String(mm).padStart(2,"0"));};
 return <View style={{marginBottom:10}}>
  <Text style={{color:navy,fontSize:12,fontWeight:"700",marginBottom:5}}>{label}</Text>
  <TouchableOpacity onPress={()=>setOpen(!open)} style={{borderWidth:1,borderColor:line,borderRadius:9,padding:12,backgroundColor:"#fff"}}><Text style={{color:navy,textAlign:"right"}}>{date?fa(date.replaceAll("/","/")):"انتخاب تاریخ شمسی"}{withTime&&time?"   ·   "+fa(time):""}</Text></TouchableOpacity>
  {open&&<View style={{borderWidth:1,borderColor:line,borderRadius:10,padding:10,marginTop:6,backgroundColor:"#fff"}}>
   <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}><TouchableOpacity onPress={()=>shift(-1)}><Text style={{color:navy,padding:8}}>ماه قبل ‹</Text></TouchableOpacity><Text style={{color:navy,fontWeight:"800"}}>{months[month-1]} {fa(year)}</Text><TouchableOpacity onPress={()=>shift(1)}><Text style={{color:navy,padding:8}}>› ماه بعد</Text></TouchableOpacity></View>
   <View style={{flexDirection:"row",justifyContent:"space-around"}}>{["ش","ی","د","س","چ","پ","ج"].map(x=><Text key={x} style={{width:"13%",textAlign:"center",color:muted}}>{x}</Text>)}</View>
   <View style={{flexDirection:"row",flexWrap:"wrap"}}>{cells.map((d,i)=><TouchableOpacity key={i} disabled={!d} onPress={()=>{onDateChange?.(year+"/"+String(month).padStart(2,"0")+"/"+String(d).padStart(2,"0"));setOpen(false);}} style={{width:"14.28%",height:38,alignItems:"center",justifyContent:"center",borderRadius:7,backgroundColor:d&&chosen()===d&&date.startsWith(year+"/"+String(month).padStart(2,"0"))?navy:"transparent"}}><Text style={{color:d&&chosen()===d&&date.startsWith(year+"/"+String(month).padStart(2,"0"))?"#fff":navy}}>{d?fa(d):""}</Text></TouchableOpacity>)}</View>
   {withTime&&<View style={{borderTopWidth:1,borderColor:line,paddingTop:10,marginTop:8}}><Text style={{color:navy,fontWeight:"700",textAlign:"right",marginBottom:6}}>انتخاب ساعت و دقیقه</Text><View style={{flexDirection:"row",justifyContent:"center",alignItems:"center",gap:14}}><View style={{alignItems:"center"}}><TouchableOpacity onPress={()=>setHM(hour+1,minute)}><Text style={{color:gold,fontSize:22}}>＋</Text></TouchableOpacity><Text style={{fontSize:20,color:navy,fontWeight:"800"}}>{fa(String(hour).padStart(2,"0"))}</Text><TouchableOpacity onPress={()=>setHM(hour-1,minute)}><Text style={{color:gold,fontSize:22}}>−</Text></TouchableOpacity></View><Text style={{fontSize:22,color:navy}}>:</Text><View style={{alignItems:"center"}}><TouchableOpacity onPress={()=>setHM(hour,minute+5)}><Text style={{color:gold,fontSize:22}}>＋</Text></TouchableOpacity><Text style={{fontSize:20,color:navy,fontWeight:"800"}}>{fa(String(minute).padStart(2,"0"))}</Text><TouchableOpacity onPress={()=>setHM(hour,minute-5)}><Text style={{color:gold,fontSize:22}}>−</Text></TouchableOpacity></View></View></View>}
   <TouchableOpacity onPress={()=>setOpen(false)} style={{alignSelf:"flex-end",padding:8}}><Text style={{color:navy,fontWeight:"700"}}>بستن</Text></TouchableOpacity>
  </View>}
 </View>;
}
