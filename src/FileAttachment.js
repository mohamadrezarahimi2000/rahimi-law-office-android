import React,{useState} from "react";
import {View,Text,TouchableOpacity,Modal,ScrollView,Image,Alert,Platform,Linking,ActivityIndicator} from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as IntentLauncher from "expo-intent-launcher";
import * as Sharing from "expo-sharing";
import Pdf from "react-native-pdf";
import {getFileMetadata,formatFileSize} from "./fileUtils";

const COLORS={navy:"#14243A",blue:"#285FAD",line:"#E4E9EF",muted:"#718096",gold:"#B99A61",red:"#B54747"};
const MARKS={pdf:"PDF",word:"DOC",excel:"XLS",powerpoint:"PPT",image:"IMG",video:"VID",audio:"AUD",text:"TXT",archive:"ZIP",other:"FILE"};

export default function FileAttachment({file,onRemove,compact=false}) {
  const [preview,setPreview]=useState(null);
  const [busy,setBusy]=useState(false);
  const meta=getFileMetadata(file);
  const open=async()=>{
    if(busy)return;
    setBusy(true);
    try {
      if(!file?.uri)throw new Error("نشانی فایل ثبت نشده است.");
      const info=await FileSystem.getInfoAsync(file.uri);
      if(!info.exists)throw new Error("فایل در حافظه برنامه پیدا نشد.");
      if(meta.type==="image") {
        setPreview({kind:"image",uri:file.uri});
        return;
      }
      if(meta.type==="pdf") {
        setPreview({kind:"pdf",uri:file.uri});
        return;
      }
      if(meta.type==="text"&&Number(info.size||meta.size||0)<=2*1024*1024) {
        const content=await FileSystem.readAsStringAsync(file.uri);
        setPreview({kind:"text",content});
        return;
      }
      if(Platform.OS==="android") {
        const contentUri=await FileSystem.getContentUriAsync(file.uri);
        await IntentLauncher.startActivityAsync("android.intent.action.VIEW",{
          data:contentUri,flags:1,type:meta.mimeType,
        });
      } else {
        await Linking.openURL(file.uri);
      }
    } catch(error) {
      try {
        if(file?.uri&&await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(file.uri,{mimeType:meta.mimeType,dialogTitle:"بازکردن یا اشتراک "+meta.name});
        } else {
          throw error;
        }
      } catch(shareError) {
        Alert.alert("بازکردن فایل",shareError?.message||error?.message||"برنامه سازگار برای خواندن این فایل پیدا نشد.");
      }
    } finally {
      setBusy(false);
    }
  };
  const share=async()=>{
    try {
      if(!file?.uri)throw new Error("نشانی فایل ثبت نشده است.");
      const info=await FileSystem.getInfoAsync(file.uri);
      if(!info.exists)throw new Error("فایل در حافظه برنامه پیدا نشد.");
      if(!(await Sharing.isAvailableAsync()))throw new Error("اشتراک‌گذاری فایل در این دستگاه در دسترس نیست.");
      await Sharing.shareAsync(file.uri,{mimeType:meta.mimeType,dialogTitle:"اشتراک "+meta.name});
    } catch(error) {
      Alert.alert("اشتراک فایل",error?.message||"اشتراک‌گذاری انجام نشد.");
    }
  };
  return <>
    <View style={{flexDirection:"row",alignItems:"center",backgroundColor:"#fff",borderWidth:1,borderColor:COLORS.line,borderRadius:10,padding:compact?8:10,marginVertical:4}}>
      <TouchableOpacity onPress={open} activeOpacity={0.75} style={{flex:1,flexDirection:"row",alignItems:"center"}} accessibilityRole="button" accessibilityLabel={"بازکردن "+meta.name}>
        <View style={{width:42,height:42,borderRadius:9,backgroundColor:"#EEF3F8",alignItems:"center",justifyContent:"center",marginRight:9}}>
          <Text style={{fontSize:10,fontWeight:"900",color:COLORS.navy}}>{MARKS[meta.type]}</Text>
        </View>
        <View style={{flex:1}}>
          <Text numberOfLines={2} style={{fontSize:12,fontWeight:"800",color:COLORS.navy,textAlign:"right"}}>{meta.name}</Text>
          <Text style={{fontSize:10,color:COLORS.muted,textAlign:"right",marginTop:4}}>
            {meta.typeLabel} · {meta.extension} · {formatFileSize(meta.size)}
          </Text>
        </View>
        {busy?<ActivityIndicator size="small" color={COLORS.blue}/>:<Text style={{fontSize:18,color:COLORS.blue,marginLeft:8}}>↗</Text>}
      </TouchableOpacity>
      <View style={{marginLeft:7,alignItems:"center"}}>
        <TouchableOpacity onPress={share} style={{padding:5}}>
          <Text style={{fontSize:10,fontWeight:"700",color:COLORS.blue}}>اشتراک</Text>
        </TouchableOpacity>
        {onRemove&&<TouchableOpacity onPress={onRemove} style={{padding:5}}>
          <Text style={{fontSize:10,fontWeight:"700",color:COLORS.red}}>حذف</Text>
        </TouchableOpacity>}
      </View>
    </View>
    <Modal visible={!!preview} animationType="slide" onRequestClose={()=>setPreview(null)}>
      <View style={{flex:1,backgroundColor:"#101B2A",paddingTop:Platform.OS==="android"?28:48}}>
        <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",padding:14}}>
          <TouchableOpacity onPress={()=>setPreview(null)}><Text style={{color:"#fff",fontSize:14,fontWeight:"800"}}>بستن</Text></TouchableOpacity>
          <Text numberOfLines={1} style={{color:"#fff",fontWeight:"800",fontSize:13,flex:1,textAlign:"right",marginLeft:16}}>{meta.name}</Text>
          <TouchableOpacity onPress={share} style={{marginLeft:12}}><Text style={{color:"#F2D28C",fontSize:12,fontWeight:"800"}}>اشتراک</Text></TouchableOpacity>
        </View>
        {preview?.kind==="image"?
          <View style={{flex:1,justifyContent:"center",alignItems:"center",padding:10}}>
            <Image source={{uri:preview.uri}} resizeMode="contain" style={{width:"100%",height:"100%"}}/>
          </View>
          :preview?.kind==="pdf"?
            <View style={{flex:1,backgroundColor:"#fff",margin:10,borderRadius:8,overflow:"hidden"}}>
              <Pdf
                source={{uri:preview.uri,cache:true}}
                style={{flex:1,width:"100%"}}
                onError={error=>{
                  setPreview(null);
                  Alert.alert("نمایش PDF","خواندن این فایل در پیش‌نمایش داخلی انجام نشد. فایل را از همان ردیف با برنامه PDF دستگاه باز کنید.",[
                    {text:"بستن",style:"cancel"},
                    {text:"بازکردن با برنامه دیگر",onPress:async()=>{
                      try {
                        const contentUri=await FileSystem.getContentUriAsync(file.uri);
                        await IntentLauncher.startActivityAsync("android.intent.action.VIEW",{data:contentUri,flags:1,type:"application/pdf"});
                      } catch(openError) {
                        Alert.alert("بازکردن PDF",openError?.message||"برنامه سازگار PDF پیدا نشد.");
                      }
                    }}
                  ]);
                }}
              />
            </View>
          :<ScrollView style={{flex:1,backgroundColor:"#fff",margin:10,borderRadius:8}} contentContainerStyle={{padding:14}}>
            <Text selectable style={{fontSize:13,lineHeight:22,color:"#17283D",textAlign:"left"}}>{preview?.content||""}</Text>
          </ScrollView>}
      </View>
    </Modal>
  </>;
}
